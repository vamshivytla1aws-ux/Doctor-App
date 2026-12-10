import assert from "node:assert/strict";
import { after, test } from "node:test";
import Excel from "exceljs";
import { districts } from "../src/lib/catalog";
import { closeDatabase, database, masterData } from "../src/lib/db";
import { createMasterIndex, normalizeRow, suggestMapping } from "../src/lib/doctor-import-fields";
import { allows, hashPassword, login, lookupViewer, matchingTotpStep, type Viewer } from "../src/lib/identity";
import { createBatch, decideRow, getImport, prepareImport, setBatchState, workOneBatch } from "../src/lib/imports";
import { csvRow, readWorkbook, workbookTemplate } from "../src/lib/workbook";

process.env.MEDFOLIO_LOCAL_DATA="memory://";
delete process.env.DATABASE_URL;
delete process.env.MEDFOLIO_REQUIRE_DATABASE;

after(closeDatabase);

test("maps workbook synonyms without treating unrelated fields as matches",()=>{
  assert.deepEqual(suggestMapping(["Doctor Name","Contact No","Spec","Hospital Working","Exp","Ignore","Name"]),{fullName:0,mobile:1,specialty:2,hospital:3,experience:4});
});

test("normalizes contact, aliases, salary and consent without changing registration zeros",async()=>{
  const index=createMasterIndex(await masterData());
  const row=["Dr. Synthetic Example","0091 98765 43210","ORTHOPEDICS","Ranga Reddy","000081","Test Council","2,00,000","per month","Maybe"].map(text=>({text}));
  const result=normalizeRow(row,{fullName:0,mobile:1,specialty:2,district:3,registration:4,council:5,currentSalary:6,salaryFrequency:7,consent:8},index,"Synthetic workbook");
  assert.equal(result.data.mobile,"+919876543210");
  assert.equal(result.data.registration,"000081");
  assert.equal(result.data.currentSalary,"200000");
  assert.equal(result.data.salaryFrequency,"monthly");
  assert.equal(result.data.consent,"unknown");
  assert.ok(result.data.specialtyId&&result.data.districtId);
  assert.equal(districts.length,33);
});

test("uses genuine XLSX files, retains row numbers and refuses formulas",async()=>{
  const book=new Excel.Workbook();
  const sheet=book.addWorksheet("First");
  sheet.getRow(1).values=["Import export"];
  sheet.getRow(3).values=["Doctor Name","Reg No"];
  sheet.getRow(5).values=["Dr. Synthetic Parser",811];
  sheet.getCell("B5").numFmt="000000";
  sheet.getRow(7).values=["Dr. Synthetic Formula",{formula:"1+1",result:2}];
  book.addWorksheet("Second").addRows([["Doctor Name","Spec"],["Dr. Synthetic Other","Pediatrics"]]);
  const bytes=Buffer.from(await book.xlsx.writeBuffer());
  const sheets=await readWorkbook(new File([Uint8Array.from(bytes)],"synthetic.xlsx"));
  assert.equal(sheets.length,2);
  assert.equal(sheets[0].header,3);
  assert.deepEqual(sheets[0].rows.map(r=>r.number),[5,7]);
  assert.equal(sheets[0].rows[0].values[1].text,"000811");
  assert.match(sheets[0].rows[1].values[1].unusable??"",/formula/i);
  const template=await workbookTemplate(["Doctor_Name"]);
  assert.equal(Buffer.from(template).subarray(0,2).toString(),"PK");
  assert.equal(csvRow(["=1+1","Dr. Example",'+910000000000']),`"'=1+1","Dr. Example","'+910000000000"`);
  await assert.rejects(readWorkbook(new File(["not an xlsx"],"synthetic.xlsx")),/xlsx workbook/i);
});

test("verifies TOTP and prevents role elevation through permissions",()=>{
  const code=matchingTotpStep("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ","287082",59000);
  assert.equal(code,1);
  assert.equal(allows({id:"local-test",email:"data@example.test",role:"data_entry"},"approveImport"),false);
  assert.equal(allows({id:"local-test",email:"data@example.test",role:"data_entry"},"export"),false);
});

test("persists private doctors, reviews possible matches, skips exact duplicates and rolls back unchanged records",async()=>{
  const db=await database();
  const password="a synthetic unit-test-only value";
  const admin=(await db.query<Viewer>("INSERT INTO users(email,password_hash,role) VALUES ('pipeline@example.test',$1,'super_admin') RETURNING id,email,role",[await hashPassword(password)])).rows[0];
  const staff=(await db.query<Viewer>("INSERT INTO users(email,password_hash,role) VALUES ('unrelated@example.test','unused','data_entry') RETURNING id,email,role")).rows[0];
  const session=await login(admin.email,password,"");
  assert.ok(session);
  assert.equal((await lookupViewer(session))?.id,admin.id);
  const input=["Doctor Name,Contact No,Spec,Reg No,Council,District",
    "Dr. Synthetic First,9000000001,Cardiology,0001,Example Council,Hyderabad",
    "Dr. Synthetic Duplicate,9000000002,Cardiology,0001,Example Council,Hyderabad",
    "Dr. Synthetic Shared,9000000001,Spec not listed,0002,Example Council,Sangareddy",
    "Dr. Synthetic Invalid,123,Paediatrics,0003,Example Council,Sangareddy",
  ].join("\n");
  const sheets=await readWorkbook(new File([input],"synthetic.csv"));
  const id=await createBatch(admin,"synthetic.csv","Unit test","Exercise the import",sheets);
  await assert.rejects(getImport(staff,id,0,1,"all"),/could not be found/);
  await prepareImport(admin,id,0,suggestMapping(sheets[0].headers));
  const review=await getImport(admin,id,0,1,"all");
  assert.deepEqual(review.rows.map(row=>row.status),["ready","duplicate","possible","invalid"]);
  await decideRow(admin,id,4,"keep");
  await setBatchState(admin,id,"queue");
  while(await workOneBatch(id)){ /* drain the worker */ }
  const results=await getImport(admin,id,0,1,"all");
  assert.equal(results.batch.status,"completed");
  assert.deepEqual(results.rows.map(row=>row.status),["imported","skipped","imported","invalid"]);
  const doctors=(await db.query<{id:string;registration:string;consent:string;profile_status:string}>("SELECT id,registration,consent,profile_status FROM doctors ORDER BY registration")).rows;
  assert.deepEqual(doctors.map(x=>x.registration),["0001","0002"]);
  assert.ok(doctors.every(x=>x.consent==="unknown"&&x.profile_status==="unclaimed"));
  assert.equal(await workOneBatch(id),false);
  await db.query("UPDATE doctors SET updated_at=created_at+interval '1 second' WHERE id=$1",[doctors[0].id]);
  await setBatchState(admin,id,"rollback");
  assert.deepEqual((await db.query<{id:string}>("SELECT id FROM doctors")).rows,[{id:doctors[0].id}]);
});
