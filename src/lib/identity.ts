import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { audit, database } from "./db";

const derive = promisify(scrypt);
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const roles = {
  super_admin: ["dashboard", "viewDoctors", "privateDoctors", "manageDoctors", "import", "approveImport", "export", "catalog", "publish", "audit", "reviewEnrollments", "manageEmployers"],
  admin: ["dashboard", "viewDoctors", "privateDoctors", "manageDoctors", "import", "approveImport", "export", "catalog", "publish", "audit", "reviewEnrollments", "manageEmployers"],
  data_entry: ["dashboard", "viewDoctors", "import"],
  verification: ["dashboard", "viewDoctors", "privateDoctors"],
  internal_recruiter: ["dashboard"],
  finance: ["dashboard"],
} as const;

export type Role = keyof typeof roles;
export type Permission = (typeof roles.super_admin)[number];
export interface Viewer { id: string; email: string; role: Role }

export function allows(viewer: Viewer, permission: Permission) {
  return (roles[viewer.role] as readonly Permission[] | undefined)?.includes(permission) === true;
}

export async function hashPassword(password: string) {
  const salt = randomBytes(24).toString("hex");
  return salt + ":" + (await derive(password, salt, 64) as Buffer).toString("hex");
}

export async function resetAdminPassword(email: string, password: string) {
  const db = await database();
  const passwordHash = await hashPassword(password);
  await db.transaction(async (sql) => {
    const { rows } = await sql.query<{ id: string }>(
      "UPDATE users SET password_hash=$2 WHERE email=$1 AND active AND role IN ('super_admin','admin') RETURNING id",
      [email, passwordHash],
    );
    const admin = rows[0];
    if (!admin) throw new Error("No active administrator was found for that email.");
    await sql.query("DELETE FROM sessions WHERE user_id=$1", [admin.id]);
    await sql.query("DELETE FROM login_limits WHERE bucket=$1", [tokenHash(email)]);
    await audit(sql, null, "admin.password_reset", admin.id);
  });
}

export async function passwordMatches(password: string, storedHash: string | undefined) {
  const [salt, digest] = (storedHash ?? "0".repeat(48) + ":" + "0".repeat(128)).split(":");
  const key = await derive(password, salt, 64) as Buffer;
  return timingSafeEqual(key, Buffer.from(digest, "hex")) && !!storedHash;
}

export function totpKey(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const letter of secret.toUpperCase().trim()) {
    const index = alphabet.indexOf(letter);
    if (index < 0) throw new Error("MFA secret must use unpadded Base32.");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((value >>> bits) & 255); }
  }
  if (bytes.length < 20) throw new Error("MFA secret must contain at least 160 bits.");
  return Buffer.from(bytes);
}

export function matchingTotpStep(secret: string, code: string, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return -1;
  const key = totpKey(secret);
  const step = Math.floor(now / 30000);
  for (const candidate of [step, step - 1, step + 1]) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(candidate));
    const mac = createHmac("sha1", key).update(counter).digest();
    const index = mac[19] & 15;
    const expected = ((mac.readUInt32BE(index) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(code))) return candidate;
  }
  return -1;
}

export async function consumeLimit(bucket: string, max: number) {
  const db = await database();
  const result = await db.query<{ attempts: number }>(`INSERT INTO login_limits(bucket,attempts,expires_at) VALUES ($1,1,now()+interval '15 minutes')
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN login_limits.expires_at<=now() THEN 1 ELSE least(login_limits.attempts+1,10000) END,
    expires_at=CASE WHEN login_limits.expires_at<=now() THEN excluded.expires_at ELSE login_limits.expires_at END
    RETURNING attempts`, [bucket]);
  return result.rows[0].attempts <= max;
}

export async function login(email: string, password: string, otp: string) {
  if (!email || email.length > 254 || password.length < 1 || password.length > 256) return null;
  const db = await database();
  const emailKey = email.trim().toLowerCase();
  if (!(await consumeLimit("admin-global", 300)) || !(await consumeLimit(tokenHash(emailKey), 8))) return null;
  const user = (await db.query<Viewer & { password_hash: string; totp_secret: string | null }>(
    "SELECT id,email,role,password_hash,totp_secret FROM users WHERE email=$1 AND active", [emailKey],
  )).rows[0];
  if (!(await passwordMatches(password, user?.password_hash)) || !user) return null;
  if (!user.totp_secret && process.env.MEDFOLIO_REQUIRE_DATABASE === "true") return null;
  const step = user.totp_secret ? matchingTotpStep(user.totp_secret, otp) : -1;
  if (user.totp_secret && step < 0) return null;
  return db.transaction(async (sql) => {
    const current = await sql.query(
      "SELECT id FROM users WHERE id=$1 AND active AND password_hash=$2 AND totp_secret IS NOT DISTINCT FROM $3 FOR UPDATE",
      [user.id, user.password_hash, user.totp_secret],
    );
    if (!current.rows.length) return null;
    if (user.totp_secret) {
      const changed = await sql.query("UPDATE users SET last_totp_step=$2 WHERE id=$1 AND last_totp_step<$2 RETURNING id", [user.id, step]);
      if (!changed.rows.length) return null;
    }
    const token = randomBytes(32).toString("hex");
    await sql.exec("DELETE FROM sessions WHERE expires_at<now(); DELETE FROM login_limits WHERE expires_at<now()");
    await sql.query("DELETE FROM login_limits WHERE bucket=$1", [tokenHash(emailKey)]);
    await sql.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '8 hours')", [tokenHash(token), user.id]);
    await audit(sql, user.id, "admin.signed_in", user.id);
    return token;
  });
}

export async function lookupViewer(token: string | undefined) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const db = await database();
  return (await db.query<Viewer>(`SELECT u.id,u.email,u.role FROM sessions s JOIN users u ON s.user_id=u.id
    WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active`, [tokenHash(token)])).rows[0] ?? null;
}

export async function closeSession(token: string) {
  const db = await database();
  await db.query("DELETE FROM sessions WHERE token_hash=$1", [tokenHash(token)]);
}
