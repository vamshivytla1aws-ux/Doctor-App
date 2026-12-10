import { EmployerVisibility } from "@/components/employer-visibility";
import { visibleCandidateIds } from "@/lib/employer-admin";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminTitle, Status } from "@/components/admin";
import { ActionForm } from "@/components/action-form";
import { updateProfessionalRecord } from "./actions";
import { requireViewer } from "@/lib/auth";
import { displayDate, doctorDetails } from "@/lib/directory";
import { allows } from "@/lib/identity";

export default async function Doctor({params}: {params:Promise<{id:string}>}) {
  const viewer=await requireViewer("viewDoctors");
  const showPrivate=allows(viewer,"privateDoctors");
  const profile=await doctorDetails((await params).id,showPrivate);
  if(!profile) notFound();
  const canShare=allows(viewer,"manageEmployers");
  const shared=canShare ? (await visibleCandidateIds("doctor",[profile.id])).has(profile.id) : false;
  const details=(entries: [string,unknown][])=> <dl className="kv">{entries.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value==null||value===""?"—":String(value)}</dd></div>)}</dl>;
  return <div className="stack"><Link className="inline-link" href="/admin/doctors"><ArrowLeft size={16}/> Doctor directory</Link>
    <AdminTitle title={profile.full_name} text={profile.designation||"Professional record"}><div className="actions"><Status value={profile.profile_status}/><Status value={profile.verification_status}/></div></AdminTitle>
    <section className="panel stack"><h2>Professional information</h2>{details([
      ["Qualification",profile.qualification],["Specialization",profile.specialty],["Experience",profile.experience==null?null:profile.experience+" years"],
      ["Current hospital",profile.hospital_name],["Location",[profile.locality,profile.city,profile.district,profile.state].filter(Boolean).join(", ")],
      ["Updated",displayDate(profile.updated_at)],
    ])}</section>
    {allows(viewer,"manageDoctors")&&profile.profile_status==="unclaimed"&&<details className="panel"><summary className="text-link">Edit professional details</summary><ActionForm action={updateProfessionalRecord} className="form-grid detail-section" label="Save changes">
      <input type="hidden" name="id" value={profile.id}/>
      <label className="field">Full name<input name="name" required maxLength={180} defaultValue={profile.full_name}/></label>
      <label className="field">Experience (years)<input name="experience" type="number" max={80} min={0} step="0.1" defaultValue={profile.experience??""}/></label>
      <label className="field">Designation<input name="designation" maxLength={180} defaultValue={profile.designation??""}/></label>
      <label className="field">Current hospital<input name="hospital" maxLength={180} defaultValue={profile.hospital_name??""}/></label>
      <label className="field">City<input name="city" maxLength={120} defaultValue={profile.city??""}/></label>
      <label className="field">Locality<input name="locality" maxLength={120} defaultValue={profile.locality??""}/></label>
    </ActionForm></details>}
    {canShare && <section className="panel stack">
      {details([
        ["Recruiter contact permission",profile.recruiter_contact_consent_at ? "Given at self-enrollment" : "Not captured on the form"],
        ["Available from",profile.available_from ? new Date(profile.available_from).toISOString().slice(0,10) : null],
      ])}
      <EmployerVisibility id={profile.id} kind="doctor" visible={shared}/>
    </section>}
    {showPrivate&&<section className="panel stack"><h2>Restricted information</h2>{details([
      ["Mobile",profile.mobile],["Alternate mobile",profile.alternate_mobile],["Email",profile.email],["Medical council",profile.council],["Registration",profile.registration],
      ["Consent",profile.consent],["Source",profile.source],["Preferred location",profile.preferred_location],["Current salary",profile.current_salary],["Expected salary",profile.expected_salary],["Salary frequency",profile.salary_frequency],["Remarks",profile.remarks],
    ])}</section>}
  </div>;
}
