import { getViewer } from "@/lib/auth";
import { allows } from "@/lib/identity";
import { audit, database } from "@/lib/db";
import { doctorList, displayDate } from "@/lib/directory";
import { csvRow } from "@/lib/workbook";

export async function GET(request:Request) {
  const viewer=await getViewer();
  if (!viewer || !allows(viewer,"export")) return new Response("Restricted",{status:403});
  const select=Object.fromEntries(new URL(request.url).searchParams);
  const results=await doctorList({...select,page:"1"},5000);
  if (results.total>5000) return new Response("Filter the directory to 5,000 records or fewer before exporting.",{status:422});
  await audit(await database(),viewer.id,"doctors.exported",undefined,{count:results.records.length});
  const data=[csvRow(["Doctor ID","Name","Qualification","Specialization","Experience","Hospital","City","District","Updated"]),
    ...results.records.map(x=>csvRow([x.id,x.full_name,x.qualification,x.specialty,x.experience,x.hospital_name,x.city,x.district,displayDate(x.updated_at)]))].join("\r\n");
  return new Response("\uFEFF"+data,{headers:{"Content-Type":"text/csv;charset=utf-8","Content-Disposition":"attachment; filename=medfolio-doctors.csv","Cache-Control":"private, no-store"}});
}
