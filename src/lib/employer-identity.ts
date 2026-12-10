import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { database, type Sql } from "./db";
import { consumeLimit, hashPassword, passwordMatches } from "./identity";

const tokenPattern = /^[a-f0-9]{64}$/;
export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");
export const workEmail = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const recruiterPassword = z.string().min(14).max(256);
export const employerKinds = ["Hospital", "Clinic", "Recruitment agency"] as const;
export const employerCookie = "medfolio_employer_session";

export interface Recruiter {
  id: string;
  organization_id: string;
  company: string;
  status: "pending" | "approved" | "suspended";
  email: string;
  name: string;
  search_limit: number | null;
}
export async function recruiterForSession(token?: string) {
  if (!token || !tokenPattern.test(token)) return null;
  const db = await database();
  return (await db.query<Recruiter>(`SELECT r.id,r.organization_id,o.name AS company,
    o.status,r.email,r.name,r.search_limit FROM employer_sessions s
    JOIN employer_recruiters r ON r.id=s.recruiter_id
    JOIN employer_organizations o ON o.id=r.organization_id
    WHERE s.token_hash=$1 AND s.expires_at>now() AND r.active
      AND r.verified_at IS NOT NULL AND o.status<>'suspended'`, [hashToken(token)])).rows[0] ?? null;
}

export async function signInRecruiter(email: string, password: string) {
  const address = workEmail.safeParse(email);
  if (!address.success || !password || password.length > 256) return null;
  const bucket = "employer-login:" + hashToken(address.data);
  if (!await consumeLimit("employer-login-global", 600) || !await consumeLimit(bucket, 10)) return null;
  const db = await database();
  const { rows: [recruiter] } = await db.query<{id:string;organization_id:string;password_hash:string}>(`
    SELECT r.id,r.organization_id,r.password_hash FROM employer_recruiters r JOIN employer_organizations o ON o.id=r.organization_id
    WHERE r.email=$1 AND r.active AND r.verified_at IS NOT NULL AND o.status<>'suspended'`, [address.data]);
  if (!await passwordMatches(password, recruiter?.password_hash ?? undefined) || !recruiter) return null;
  const token = randomBytes(32).toString("hex");
  return db.transaction(async sql => {
    const {rows:[org]} = await sql.query("SELECT id FROM employer_organizations WHERE id=$1 AND status<>'suspended' FOR UPDATE",[recruiter.organization_id]);
    if (!org) return null;
    const {rows:[current]} = await sql.query(`SELECT id FROM employer_recruiters WHERE id=$1
      AND active AND verified_at IS NOT NULL AND password_hash=$2 FOR UPDATE`,[recruiter.id,recruiter.password_hash]);
    if (!current) return null;
    await sql.query("DELETE FROM employer_sessions WHERE expires_at<now()");
    await sql.query("INSERT INTO employer_sessions VALUES ($1,$2,now()+interval '8 hours')", [hashToken(token), recruiter.id]);
    await sql.query("DELETE FROM login_limits WHERE bucket=$1", [bucket]);
    return token;
  });
}

export async function signOutRecruiter(token?: string) {
  if (token && tokenPattern.test(token)) await (await database()).query("DELETE FROM employer_sessions WHERE token_hash=$1", [hashToken(token)]);
}

async function verificationLink(sql: Sql, recruiterId: string, token: string) {
  await sql.query(`INSERT INTO employer_tokens VALUES ($1,$2,now()+interval '24 hours')
    ON CONFLICT(recruiter_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at`,
    [recruiterId, hashToken(token)]);
}

async function sendVerification(email: string, token: string) {
  const production = process.env.MEDFOLIO_REQUIRE_DATABASE === "true" || process.env.COOKIE_SECURE === "true";
  const localOutbox = process.env.MEDFOLIO_MAIL_OUTBOX;
  const origin = new URL(process.env.MEDFOLIO_APP_URL ?? "http://localhost:3000");
  if (production && origin.protocol !== "https:") throw new Error("Set the public HTTPS Medfolio URL.");
  const url = new URL("/employer/verify", origin);
  url.searchParams.set("token", token);
  if (!production && localOutbox) {
    await mkdir(localOutbox, {recursive:true,mode:0o700});
    await writeFile(resolve(localOutbox, randomBytes(16).toString("hex") + ".json"),
      JSON.stringify({to:email,url:url.href}), {mode:0o600});
    return;
  }
  const key = process.env.MEDFOLIO_RESEND_API_KEY;
  const from = process.env.MEDFOLIO_MAIL_FROM;
  if (!key || !from || !process.env.MEDFOLIO_APP_URL) throw new Error("Email delivery is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method:"POST",
    headers:{Authorization:"Bearer " + key,"Content-Type":"application/json"},
    body:JSON.stringify({from,to:[email],subject:"Verify your Medfolio employer account",
      text:"Open this link within 24 hours to verify your employer email and activate your sign-in.\n\n" + url.href}),
    signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Email delivery failed.");
}

const registration = z.object({
  organization:z.string().trim().min(2).max(160), kind:z.enum(employerKinds),
  name:z.string().trim().min(2).max(120), email:workEmail,
  phone:z.string().trim().regex(/^\+?[\d ()-]{10,20}$/), location:z.string().trim().min(2).max(120),
});
export async function registerEmployer(form: FormData) {
  const parsed = registration.safeParse(Object.fromEntries(form));
  if (!parsed.success) return false;
  const fields = parsed.data;
  if (!await consumeLimit("employer-registration-global", 250)
    || !await consumeLimit("employer-registration:" + hashToken(fields.email), 4)) return true;
  const token = randomBytes(32).toString("hex");
  const db = await database();
  const created = await db.transaction(async sql => {
    const { rows:[org] } = await sql.query<{id:string}>(
      "INSERT INTO employer_organizations(name,kind,phone,location) VALUES ($1,$2,$3,$4) RETURNING id",
      [fields.organization,fields.kind,fields.phone,fields.location]);
    const { rows:[recruiter] } = await sql.query<{id:string}>(`INSERT INTO employer_recruiters(organization_id,name,email)
      VALUES ($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING id`, [org.id,fields.name,fields.email]);
    if (!recruiter) {
      await sql.query("DELETE FROM employer_organizations WHERE id=$1", [org.id]);
      return false;
    }
    await verificationLink(sql,recruiter.id,token);
    return true;
  });
  if (created) await sendVerification(fields.email,token);
  return true;
}

export async function issueRecruiterVerification(email: string) {
  const address = workEmail.safeParse(email);
  if (!address.success) return;
  if (!await consumeLimit("employer-email-global", 250)
    || !await consumeLimit("employer-email:" + hashToken(address.data), 4)) return;
  const token = randomBytes(32).toString("hex");
  const recruiter = await (await database()).transaction(async sql => {
    const {rows:[row]} = await sql.query<{id:string}>(`SELECT r.id FROM employer_recruiters r
      JOIN employer_organizations o ON r.organization_id=o.id WHERE r.email=$1 AND r.active
      AND r.verified_at IS NULL AND o.status<>'suspended' FOR UPDATE OF r`, [address.data]);
    if (row) await verificationLink(sql,row.id,token);
    return row;
  });
  if (recruiter) await sendVerification(address.data,token);
}

export async function verifyRecruiter(token: string, password: string) {
  if (!tokenPattern.test(token) || !recruiterPassword.safeParse(password).success) return false;
  const db = await database();
  const digest = hashToken(token);
  const {rows:[candidate]} = await db.query<{recruiter_id:string}>(`SELECT recruiter_id FROM employer_tokens
    WHERE token_hash=$1 AND expires_at>now()`, [digest]);
  if (!candidate) return false;
  const hash = await hashPassword(password);
  return db.transaction(async sql => {
    const {rows:[recruiter]} = await sql.query(`SELECT id FROM employer_recruiters
      WHERE id=$1 AND active AND verified_at IS NULL FOR UPDATE`, [candidate.recruiter_id]);
    if (!recruiter) return false;
    const {rows:[used]} = await sql.query(`DELETE FROM employer_tokens WHERE recruiter_id=$1 AND token_hash=$2
      AND expires_at>now() RETURNING recruiter_id`, [candidate.recruiter_id,digest]);
    if (!used) return false;
    await sql.query("UPDATE employer_recruiters SET verified_at=now(),password_hash=$2 WHERE id=$1", [candidate.recruiter_id,hash]);
    return true;
  });
}
