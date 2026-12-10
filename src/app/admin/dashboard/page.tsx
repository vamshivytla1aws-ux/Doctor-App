import Link from "next/link";
import { ArrowRight, Upload } from "lucide-react";
import { AdminTitle, Stats, Status } from "@/components/admin";
import { requireViewer } from "@/lib/auth";
import { allows } from "@/lib/identity";
import { database } from "@/lib/db";
import { listBatches } from "@/lib/imports";
import { displayDate } from "@/lib/directory";
import { Empty } from "@/components/public";

export default async function Dashboard() {
  const viewer=await requireViewer("dashboard");
  const db=await database();
  const stats: [string,number][]=[];
  if (allows(viewer,"viewDoctors")) {
    const result=(await db.query<{doctors:number;verified:number}>(`SELECT count(*)::int doctors,count(*) FILTER(WHERE verification_status='verified')::int verified FROM doctors WHERE profile_status<>'archived'`)).rows[0];
    stats.push(["Doctor records",result.doctors],["Verified doctors",result.verified]);
  }
  if (allows(viewer,"catalog")) {
    const result=(await db.query<{branches:number;jobs:number}>(`SELECT (SELECT count(*) FROM hospital_branches WHERE status='published')::int branches,(SELECT count(*) FROM jobs WHERE status='published' AND (deadline IS NULL OR deadline>=CURRENT_DATE))::int jobs`)).rows[0];
    stats.push(["Published branches",result.branches],["Published jobs",result.jobs]);
  }
  const imports=allows(viewer,"import")?(await listBatches(viewer)).slice(0,6):[];
  return <><AdminTitle title="Overview" text="The Medfolio recruitment workspace.">{allows(viewer,"import") && <Link href="/admin/doctors/import" className="button primary"><Upload size={17}/> Import doctors</Link>}</AdminTitle>
    <div className="stack">{stats.length>0 && <Stats values={stats}/>}
      {allows(viewer,"import") && <section className="stack"><div className="section-head"><h2>Recent imports</h2><Link className="inline-link" href="/admin/doctors/import-history">Import history <ArrowRight size={16}/></Link></div>
        {imports.length ? <div className="table-scroll"><table><thead><tr><th>File</th><th>Status</th><th>Records</th><th>Uploaded</th></tr></thead>
          <tbody>{imports.map(x=><tr key={x.id}><td><Link className="text-link" href={"/admin/doctors/import/"+x.id}>{x.filename}</Link></td><td><Status value={x.status}/></td><td>{x.total_rows}</td><td>{displayDate(x.created_at)}</td></tr>)}</tbody>
        </table></div> : <Empty title="No imports yet" text="Upload a doctor workbook to begin building your directory." href="/admin/doctors/import" action="Upload workbook"/>}</section>}
    </div></>;
}
