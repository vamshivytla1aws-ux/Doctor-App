import Link from "next/link";
import { Intro } from "@/components/public";
import { ActionForm } from "@/components/action-form";
import { employerKinds } from "@/lib/employer-identity";
import { register } from "../actions";

export default function EmployerRegistration() {
  return <div className="wrap inner-page employer-account">
    <Intro title="Register as an employer">Create an account for your hospital, clinic or recruitment agency. Verify your work email and set a password using the link we send you.</Intro>
    <ActionForm action={register} label="Send verification email" className="panel form-grid">
      <label className="field">Organization name<input suppressHydrationWarning name="organization" autoComplete="organization" minLength={2} maxLength={160} required/></label>
      <label className="field">Organization type<select suppressHydrationWarning name="kind">{employerKinds.map(kind=><option key={kind}>{kind}</option>)}</select></label>
      <label className="field">Contact person<input suppressHydrationWarning name="name" autoComplete="name" minLength={2} maxLength={120} required/></label>
      <label className="field">Work email<input suppressHydrationWarning name="email" type="email" autoComplete="email" maxLength={254} required/></label>
      <label className="field">Phone number<input suppressHydrationWarning name="phone" type="tel" autoComplete="tel" minLength={10} maxLength={20} required/></label>
      <label className="field">Location<input suppressHydrationWarning name="location" minLength={2} maxLength={120} required/></label>
    </ActionForm>
    <p className="detail-section"><Link className="text-link" href="/employer">Return to employer sign-in</Link></p>
  </div>;
}
