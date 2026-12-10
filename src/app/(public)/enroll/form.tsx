"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { careerStages, districts, qualifications, specialties } from "@/lib/catalog";
import { enroll } from "./actions";

const year = new Date().getUTCFullYear();

export default function EnrollmentForm() {
  const [state, submit, pending] = useActionState(enroll, { submitted: false, error: "" });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => submit(data));
  }

  if (state.submitted) return <section className="listing-card stack" role="status">
    <h2>Thank you for enrolling</h2>
    <p>Your profile is private. The Medfolio team can review it and reach out about suitable opportunities.</p>
    <Link href="/jobs" className="button primary">Browse medical jobs <ArrowRight size={16}/></Link>
  </section>;

  return <form action={submit} onSubmit={handleSubmit} className="listing-card form-grid">
    {state.error && <p className="error full" role="alert">{state.error}</p>}
    <label className="field">Full name<input suppressHydrationWarning name="fullName" autoComplete="name" minLength={2} maxLength={180} required/></label>
    <label className="field">Email address<input suppressHydrationWarning type="email" name="email" autoComplete="email" maxLength={254} required/></label>
    <label className="field">Mobile number<input suppressHydrationWarning name="mobile" type="tel" autoComplete="tel" placeholder="9876543210" maxLength={14} required/></label>
    <label className="field">Career stage<select suppressHydrationWarning name="careerStage" defaultValue="" required>
      <option value="" disabled>Select career stage</option>
      {Object.entries(careerStages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label className="field">Qualification<select suppressHydrationWarning name="qualification" defaultValue="" required>
      <option value="" disabled>Select qualification</option>
      {qualifications.map(value => <option key={value}>{value}</option>)}
    </select></label>
    <label className="field">Medical college or institution<input suppressHydrationWarning name="institution" minLength={2} maxLength={180} required/></label>
    <label className="field">Graduation year<input suppressHydrationWarning name="graduationYear" type="number" min={1950} max={year + 5} placeholder={String(year)} required/><small>Use your expected year if you are still studying.</small></label>
    <label className="field">Preferred district<select suppressHydrationWarning name="district" defaultValue="" required>
      <option value="" disabled>Select a Telangana district</option>
      {districts.map(value => <option key={value}>{value}</option>)}
    </select></label>
    <label className="field">Specialty of interest<select suppressHydrationWarning name="specialty">
      <option value="">Undecided or open to options</option>
      {specialties.map(value => <option key={value}>{value}</option>)}
    </select></label>
    <label className="field">Medical registration number (optional)<input suppressHydrationWarning name="registration" maxLength={80}/></label>
    <label className="field full">Career interests (optional)<textarea suppressHydrationWarning name="summary" maxLength={1000} placeholder="Tell us what roles you are looking for and when you can start."/></label>
    <label className="field">Available from (optional)<input suppressHydrationWarning type="date" name="availableFrom"/></label>
    <label className="check full"><input suppressHydrationWarning type="checkbox" name="recruiterConsent"/>I agree that approved employers may see my profile and contact details for recruitment after Medfolio review.</label>
    <label className="check full"><input suppressHydrationWarning type="checkbox" name="consent" required/>I agree that Medfolio may review my details and contact me about medical career opportunities.</label>
    <div className="actions full"><button suppressHydrationWarning className="button primary" disabled={pending}>{pending ? "Submitting…" : "Submit career profile"} <ArrowRight size={16}/></button></div>
  </form>;
}
