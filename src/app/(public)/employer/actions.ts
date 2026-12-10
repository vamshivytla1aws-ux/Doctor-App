"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  employerCookie, issueRecruiterVerification, registerEmployer, signInRecruiter, signOutRecruiter, verifyRecruiter,
} from "@/lib/employer-identity";
import { requireRecruiter } from "@/lib/employer-auth";
import { candidateAction, runCandidateSearch } from "@/lib/employer-sourcing";

export async function register(_state:string,form:FormData) {
  try {
    if (!await registerEmployer(form)) return "Check the organization, contact details and work email.";
  } catch {
    return "We could not send the verification email. Use Resend verification email to try again.";
  }
  redirect("/employer?sent=1");
}

export async function resend(_state:string,form:FormData) {
  try { await issueRecruiterVerification(String(form.get("email") ?? "")); }
  catch { return "Email delivery is unavailable. Please try again later."; }
  redirect("/employer?sent=1");
}

export async function verify(_state:string,form:FormData) {
  if (!await verifyRecruiter(String(form.get("token") ?? ""),String(form.get("password") ?? ""))) {
    return "The verification link is invalid or expired, or the password is shorter than 14 characters.";
  }
  redirect("/employer?verified=1");
}

const cookieOptions = {httpOnly:true,sameSite:"lax" as const,path:"/employer",
  secure:process.env.COOKIE_SECURE==="true" || process.env.MEDFOLIO_REQUIRE_DATABASE==="true"};

export async function signIn(_state:string,form:FormData) {
  const token = await signInRecruiter(String(form.get("email") ?? ""),String(form.get("password") ?? ""));
  if (!token) return "Sign-in failed. Check your credentials, email verification, or account status.";
  (await cookies()).set(employerCookie,token,{...cookieOptions,maxAge:28800});
  redirect("/employer/dashboard");
}

export async function signOut() {
  const jar = await cookies();
  await signOutRecruiter(jar.get(employerCookie)?.value);
  jar.set(employerCookie,"",{...cookieOptions,maxAge:0});
  redirect("/employer");
}

export async function search(_state:string,form:FormData) {
  const result = await runCandidateSearch(await requireRecruiter(),form);
  if ("error" in result) return result.error ?? "Search unavailable.";
  redirect("/employer/dashboard?search=" + result.id);
}

export async function unlock(_state:string,form:FormData) {
  const error = await candidateAction(await requireRecruiter(),form,"unlock");
  if (error) return error;
  redirect("/employer/profile/" + form.get("kind") + "/" + form.get("id"));
}

export async function shortlist(_state:string,form:FormData) {
  const error = await candidateAction(await requireRecruiter(),form,form.get("remove")==="yes" ? "remove" : "save");
  if (!error) revalidatePath("/employer/dashboard");
  return error;
}
