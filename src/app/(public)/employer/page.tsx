import Link from "next/link";
import { Intro } from "@/components/public";
import { ActionForm } from "@/components/action-form";
import { signIn } from "./actions";

export default async function EmployerLogin({searchParams}:{searchParams:Promise<{sent?:string;verified?:string}>}) {
  const params = await searchParams;
  return <div className="wrap inner-page employer-account">
    <Intro title="Employer sign-in">Find medical talent and manage your shortlist.</Intro>
    <div className="panel stack">
      {params.sent==="1" && <p className="notice" role="status">Check your work email for a verification link if the address is eligible.</p>}
      {params.verified==="1" && <p className="notice" role="status">Email verified. Sign in to check your organization’s approval status.</p>}
      <ActionForm action={signIn} label="Sign in">
        <label className="field">Work email<input suppressHydrationWarning name="email" type="email" autoComplete="username" maxLength={254} required/></label>
        <label className="field">Password<input suppressHydrationWarning name="password" type="password" autoComplete="current-password" maxLength={256} required/></label>
      </ActionForm>
      <div className="actions">
        <Link className="button outline" href="/employer/register">Register as an employer</Link>
        <Link className="text-link" href="/employer/resend">Resend verification email</Link>
      </div>
    </div>
  </div>;
}
