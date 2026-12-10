import { getViewer } from "@/lib/auth";
import { validId } from "@/lib/db";
import { allows } from "@/lib/identity";
import { importReport } from "@/lib/imports";
import { csvRow, ImportError } from "@/lib/workbook";

export async function GET(_request:Request,{params}: {params:Promise<{id:string}>}) {
  const viewer=await getViewer(), id=(await params).id;
  if(!viewer||!allows(viewer,"import")) return new Response("Restricted",{status:403});
  if(!validId(id)) return new Response("Not found",{status:404});
  try {
    const rows=await importReport(viewer,id);
    const data=[csvRow(["Row","Status","Field","Details","Source value"]),...rows.flatMap(row=>row.issues.length?row.issues.map(issue=>
      csvRow([row.row_number,row.status,issue.field,issue.message,issue.value])):[csvRow([row.row_number,row.status])])].join("\r\n");
    return new Response("\uFEFF"+data,{headers:{"Content-Type":"text/csv;charset=utf-8","Content-Disposition":"attachment; filename=medfolio-import-issues.csv","Cache-Control":"private, no-store"}});
  } catch(error) {
    if(error instanceof ImportError) return new Response("Not found",{status:404});
    throw error;
  }
}
