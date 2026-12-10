import Link from "next/link";
import { Upload } from "lucide-react";
import { AdminTitle, Status } from "@/components/admin";
import { Empty } from "@/components/public";
import { requireViewer } from "@/lib/auth";
import { displayDate } from "@/lib/directory";
import { listBatches } from "@/lib/imports";

export default async function History() {
  const viewer=await requireViewer("import");
  const records=await listBatches(viewer);
  return <><AdminTitle title="Import history" text="Review recent batches, outcomes and error reports."><Link className="button primary" href="/admin/doctors/import"><Upload size={16}/> New import</Link></AdminTitle>
    {records.length?<div className="table-scroll"><table><thead><tr><th>File</th><th>Source</th><th>Records</th><th>Status</th><th>Uploaded</th><th>Finished</th></tr></thead>
      <tbody>{records.map(x=><tr key={x.id}><td><Link className="text-link" href={"/admin/doctors/import/"+x.id}>{x.filename}</Link></td><td>{x.source}</td><td>{x.total_rows}</td><td><Status value={x.status}/></td><td>{displayDate(x.created_at)}</td><td>{displayDate(x.finished_at)}</td></tr>)}</tbody></table></div>:
      <Empty title="No imports yet" text="Uploaded workbooks and validation results will appear here." href="/admin/doctors/import" action="Upload workbook"/>}
  </>;
}
