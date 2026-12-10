import { EmployerVisibility } from "@/components/employer-visibility";
import { visibleCandidateIds } from "@/lib/employer-admin";
import { allows } from "@/lib/identity";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { careerStages } from "@/lib/catalog";
import { listEnrollments } from "@/lib/enrollment";
import { ActionForm } from "@/components/action-form";
import { routeEnrollment } from "@/app/admin/enrollments/actions";

const pageSize = 25;
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export default async function EnrollmentDirectory({
  searchParams, directory,
}: {
  searchParams: Promise<{ page?: string }>;
  directory: "inbox" | "students";
}) {
  const viewer = await requireViewer("reviewEnrollments");
  const requested = Number((await searchParams).page);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 1000000) : 1;
  const records = await listEnrollments(directory, (page - 1) * pageSize, pageSize + 1);
  const inbox = directory === "inbox";
  const canShare = !inbox && allows(viewer,"manageEmployers");
  const shared = canShare ? await visibleCandidateIds("student",records.map(record=>record.id)) : new Set<string>();
  const path = inbox ? "/admin/enrollments" : "/admin/students";
  return <div className="stack">
    <header className="admin-heading"><div className="flow"><h1>{inbox ? "Self-enrollments" : "Student directory"}</h1><p className="muted">{inbox ? "Review and move incoming profiles to a directory." : "Private profiles for students, interns and recent graduates."}</p></div></header>
    {records.length === 0 && <p className="muted">{inbox ? "No pending self-enrollments." : "No student or graduate profiles on this page."}</p>}
    {records.slice(0, pageSize).map(record => <article key={record.id} className="listing-card stack">
      <div className="flow">
        <span className="tag">{inbox ? record.reviewed_at ? "Awaiting move" : "New" : "Reviewed"}</span>
        <h2>{record.full_name}</h2>
        <p className="muted">{careerStages[record.career_stage]} · Submitted {dateFormat.format(new Date(record.created_at))}</p>
      </div>
      <dl className="form-grid enrollment-details">
        <div><dt>Contact</dt><dd>{record.email}<br/>{record.mobile}</dd></div>
        <div><dt>Education</dt><dd>{record.qualification} · {record.institution} · {record.graduation_year}</dd></div>
        <div><dt>Preferred district</dt><dd>{record.preferred_district}</dd></div>
        <div><dt>Specialty of interest</dt><dd>{record.specialty ?? "Undecided or open to options"}</dd></div>
        <div><dt>Recruiter contact permission</dt><dd>{record.recruiter_contact_consent_at ? "Given at self-enrollment" : "Not captured on the form"}</dd></div>
        {record.available_from && <div><dt>Available from</dt><dd>{new Date(record.available_from).toISOString().slice(0,10)}</dd></div>}
        {record.registration_number && <div><dt>Registration number</dt><dd>{record.registration_number}</dd></div>}
        {record.career_summary && <div className="full"><dt>Career interests</dt><dd className="detail-prose">{record.career_summary}</dd></div>}
      </dl>
      {canShare && <EmployerVisibility id={record.id} kind="student" visible={shared.has(record.id)}/>}
      {inbox && <ActionForm action={routeEnrollment} label={record.career_stage === "doctor" ? "Approve and move to Doctor directory" : "Approve and move to Student directory"}>
        <input type="hidden" name="id" value={record.id}/>
      </ActionForm>}
    </article>)}
    {(page > 1 || records.length > pageSize) && <nav className="actions" aria-label="Enrollment pages">
      {page > 1 && <Link className="button outline" href={path + "?page=" + (page - 1)}>Previous page</Link>}
      {records.length > pageSize && <Link className="button outline" href={path + "?page=" + (page + 1)}>Next page</Link>}
    </nav>}
  </div>;
}
