"use client";
import { useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { signIn } from "./actions";

export default function LoginForm() {
  const [error,action,pending]=useActionState(signIn,"");
  return <form action={action} className="login-form stack">
    <div className="flow"><h1>Admin sign-in</h1><p className="muted">Manage doctors, hospital listings and imports.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    {/* Password managers may add attributes to credential inputs before hydration. */}
    <label className="field">Email address<input suppressHydrationWarning name="email" type="email" autoComplete="username" maxLength={254} required/></label>
    <label className="field">Password<input suppressHydrationWarning name="password" type="password" autoComplete="current-password" maxLength={256} required/></label>
    <label className="field">Authenticator code <small>Enter the six-digit code if MFA is enabled.</small><input suppressHydrationWarning name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}"/></label>
    <button className="button primary" type="submit" disabled={pending}>{pending?"Signing in…":"Sign in"} <ArrowRight size={16}/></button>
  </form>;
}
