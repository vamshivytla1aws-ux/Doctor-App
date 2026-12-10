import Link from "next/link";
import { AdminTitle } from "@/components/admin";
import { requireViewer } from "@/lib/auth";
import { organizations } from "@/lib/employer-admin";

export default async function EmployersPage() {
  await requireViewer("manageEmployers");
  const employers = await organizations();
  return <div className="stack">
    <AdminTitle title="Employers" text="Review registrations, assign plans and manage recruiter access."/>
    {employers.length ? <div className="table-scroll"><table>
      <thead><tr><th>Organization</th><th>Type</th><th>Location</th><th>Status</th><th>Verification</th></tr></thead>
      <tbody>{employers.map(org=><tr key={org.id}>
        <td><Link className="text-link" href={"/admin/employers/"+org.id}>{org.name}</Link></td>
        <td>{org.kind}</td><td>{org.location}</td><td>{org.status}</td><td>{org.verified?"Email verified":"Awaiting email verification"}</td>
      </tr>)}</tbody>
    </table></div> : <p className="muted">No employer registrations yet.</p>}
  </div>;
}
