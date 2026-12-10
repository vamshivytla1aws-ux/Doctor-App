import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { closeDatabase, database } from "../src/lib/db";
import { addEmployerCredits, organizationDetails, updateEmployerPlan } from "../src/lib/employer-admin";
import type { Recruiter } from "../src/lib/employer-identity";
import { candidateAction, loadSourcing, runCandidateSearch, unlockedContact } from "../src/lib/employer-sourcing";

process.env.MEDFOLIO_LOCAL_DATA = "memory://";
delete process.env.DATABASE_URL;
delete process.env.MEDFOLIO_REQUIRE_DATABASE;
after(closeDatabase);

function form(values:Record<string,string>) {
  const data = new FormData();
  for (const [key,value] of Object.entries(values)) data.set(key,value);
  return data;
}

function searchForm() {
  return form({kind:"doctor",district:"",specialty:"",qualification:"",requestId:randomUUID()});
}

test("organization and recruiter caps survive concurrent requests and a top-up retry",async()=>{
  const db = await database();
  const {rows:[admin]} = await db.query<{id:string}>("INSERT INTO users(email,password_hash,role) VALUES ('qa@example.test','fixture','super_admin') RETURNING id");
  const {rows:[organization]} = await db.query<{id:string}>(`INSERT INTO employer_organizations(name,kind,phone,location,status)
    VALUES ('Sample Hospital','Hospital','9000000001','Hyderabad','approved') RETURNING id`);
  const {rows:recruiters} = await db.query<Recruiter>(`INSERT INTO employer_recruiters(organization_id,name,email,verified_at,search_limit)
    VALUES ($1,'Recruiter A','a@example.test',now(),1),($1,'Recruiter B','b@example.test',now(),1)
    RETURNING id,organization_id,name,email,search_limit,'approved' AS status,'Sample Hospital' AS company`,[organization.id]);
  const [first,second] = recruiters;
  const expiry = new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const setup = {name:"Sample Plan",expiry,searches:"1",unlocks:"1"};
  assert.equal(await updateEmployerPlan(organization.id,form(setup),admin.id),"");
  const initial = await organizationDetails(organization.id);
  assert.ok(initial?.plan);
  const firstRequest = searchForm();
  const secondRequest = searchForm();
  const initialResults = await Promise.all([runCandidateSearch(first,firstRequest),runCandidateSearch(second,secondRequest)]);
  assert.equal(initialResults.filter(result=>result.id).length,1);
  const winner = initialResults[0].id ? first : second;
  const loser = winner===first ? second : first;
  const chargedRequest = winner===first ? firstRequest : secondRequest;
  assert.equal((await runCandidateSearch(winner,chargedRequest)).id,initialResults.find(r=>r.id)?.id);
  const topup = form({planId:initial.plan.id,requestId:randomUUID(),addSearches:"4",addUnlocks:"0",reason:"Approved test credit"});
  assert.deepEqual(await Promise.all([
    addEmployerCredits(organization.id,topup,admin.id),addEmployerCredits(organization.id,topup,admin.id),
  ]),["",""]);
  assert.match(await updateEmployerPlan(organization.id,form({...setup,planId:initial.plan.id,revision:"0"}),admin.id),/plan changed/);
  assert.match((await runCandidateSearch(winner,searchForm())).error ?? "",/individual search limit/);
  const nextSearch = await runCandidateSearch(loser,searchForm());
  assert.ok(nextSearch.id);
  assert.equal((await loadSourcing(loser,nextSearch.id,1,false,"experience")).total,0);
  assert.equal((await loadSourcing(loser,nextSearch.id,2,false,"availability")).total,0);
  const {rows:[doctor]} = await db.query<{id:string}>(`INSERT INTO doctors(full_name,name_key,email,source)
    VALUES ('Sample Doctor','sampledoctor','doctor@example.test','Synthetic test') RETURNING id`);
  await db.query("INSERT INTO employer_candidate_visibility(kind,candidate_id,approved_by) VALUES ('doctor',$1,$2)",[doctor.id,admin.id]);
  assert.equal(await unlockedContact(winner,"doctor",doctor.id),null);
  const unlock = form({kind:"doctor",id:doctor.id});
  assert.deepEqual(await Promise.all([candidateAction(first,unlock,"unlock"),candidateAction(second,unlock,"unlock")]),["",""]);
  assert.equal((await unlockedContact(loser,"doctor",doctor.id))?.email,"doctor@example.test");
  const after = await organizationDetails(organization.id);
  assert.equal(after?.plan.search_limit,5);
  assert.equal(after?.plan.searches,2);
  assert.equal(after?.plan.unlocks,1);
  assert.equal(after?.history.filter(entry=>entry.event==="employer.credits_added").length,1);
});
