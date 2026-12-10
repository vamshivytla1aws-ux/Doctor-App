import { ActionForm } from "./action-form";
import { shareCandidate } from "@/app/admin/employers/actions";

export function EmployerVisibility({id,kind,visible}:{id:string;kind:"doctor" | "student";visible:boolean}) {
  return <div className="stack">
    <h3>Employer visibility</h3>
    <p className="muted">{visible ? "Sharing is enabled for this profile." : "This profile is private to Medfolio administrators."}</p>
    <ActionForm action={shareCandidate} label={visible ? "Hide from employers" : "Make visible to employers"} style="outline">
      <input type="hidden" name="candidateId" value={id}/>
      <input type="hidden" name="kind" value={kind}/>
      <input type="hidden" name="enable" value={visible?"no":"yes"}/>
      {!visible && <label className="check"><input suppressHydrationWarning type="checkbox" name="permission" required/>I confirmed this candidate has agreed to share their profile and contact details with employers.</label>}
    </ActionForm>
  </div>;
}
