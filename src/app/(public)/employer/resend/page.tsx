import { Intro } from "@/components/public";
import { ActionForm } from "@/components/action-form";
import { resend } from "../actions";

export default function ResendVerification() {
  return <div className="wrap inner-page employer-account">
    <Intro title="Resend verification email">Enter the work email used at registration or for your recruiter invitation.</Intro>
    <ActionForm action={resend} label="Resend link" className="panel stack">
      <label className="field">Work email<input suppressHydrationWarning name="email" type="email" autoComplete="email" maxLength={254} required/></label>
    </ActionForm>
  </div>;
}
