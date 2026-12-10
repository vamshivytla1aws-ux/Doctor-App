"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieName } from "@/lib/auth";
import { closeSession, login } from "@/lib/identity";

export async function signIn(_state: string, form: FormData) {
  const token = await login(String(form.get("email") ?? ""), String(form.get("password") ?? ""), String(form.get("otp") ?? ""));
  if (!token) return "Sign-in could not be completed. Check your credentials or try again in 15 minutes.";
  (await cookies()).set(cookieName, token, {
    httpOnly: true, secure: process.env.COOKIE_SECURE === "true" || process.env.MEDFOLIO_REQUIRE_DATABASE === "true",
    sameSite: "lax", path: "/", maxAge: 8 * 60 * 60,
  });
  redirect("/admin/dashboard");
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await closeSession(token);
  jar.delete(cookieName);
  redirect("/login");
}
