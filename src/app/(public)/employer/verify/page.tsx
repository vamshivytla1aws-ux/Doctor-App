import Link from "next/link";
import { Intro } from "@/components/public";
import { ActionForm } from "@/components/action-form";
import { verify } from "../actions";

export default async function VerifyEmployer({searchParams}:{searchParams:Promise<{token?:string}>}) {
  const params = await searchParams;
  const token = typeof params.token === "string" && /^[a-f0-9]{64}$/.test(params.token) ? params.token : "";
  return <div className="wrap inner-page employer-account">
    <Intro title="Verify your work email">Set a password to finish setting up your recruiter login.</Intro>
    {token ? <ActionForm action={verify} label="Verify and set password" className="panel stack">
      <input type="hidden" name="token" value={token}/>
      <label className="field">New password<input suppressHydrationWarning type="password" name="password" autoComplete="new-password" minLength={14} maxLength={256} required/><small>Use at least 14 characters.</small></label>
    </ActionForm> : <p className="notice">This link is incomplete. <Link className="text-link" href="/employer/resend">Request a new verification link</Link>.</p>}
  </div>;
}
