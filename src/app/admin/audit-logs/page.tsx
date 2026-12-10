import { AdminTitle } from "@/components/admin";
import { Empty } from "@/components/public";
import { requireViewer } from "@/lib/auth";
import { database } from "@/lib/db";
import { displayDate } from "@/lib/directory";

export default async function AuditLogs() {
  await requireViewer("audit");
  const db=await database();
  const {rows}=await db.query<{id:string; email:string|null; event:string; subject_id:string|null; created_at:Date}>(
    "SELECT l.id,u.email,l.event,l.subject_id,l.created_at FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_id ORDER BY l.created_at DESC LIMIT 100");
  return <><AdminTitle title="Audit log" text="The most recent 100 administrative events."/>
    {rows.length?<div className="table-scroll"><table><thead><tr><th>Event</th><th>Actor</th><th>Record</th><th>Date</th></tr></thead><tbody>{rows.map(x=><tr key={x.id}><td>{x.event}</td><td>{x.email??"System"}</td><td>{x.subject_id??"—"}</td><td>{displayDate(x.created_at)}</td></tr>)}</tbody></table></div>:<Empty title="No audit entries" text="Administrative events will appear here."/>}</>;
}
