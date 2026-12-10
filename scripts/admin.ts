import "./env";
import { closeDatabase, database } from "../src/lib/db";
import { hashPassword, resetAdminPassword, totpKey } from "../src/lib/identity";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const password = process.env.MEDFOLIO_ADMIN_PASSWORD;
  const reset = process.argv[3] === "--reset-password";
  const secret = process.env.MEDFOLIO_TOTP_SECRET?.trim() || null;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("Provide the administrator email as the first argument.");
  if (!password || password.length < 14 || password.length > 256) throw new Error("Set MEDFOLIO_ADMIN_PASSWORD to a unique password of 14–256 characters.");
  if (reset) {
    await resetAdminPassword(email, password);
    console.log("Medfolio administrator password reset. Existing sessions have been signed out.");
    return;
  }
  if (process.env.MEDFOLIO_REQUIRE_DATABASE === "true" && !secret) throw new Error("MFA is required on this installation.");
  if (secret) totpKey(secret);
  const db = await database();
  const { rows } = await db.query("INSERT INTO users(email,password_hash,role,totp_secret) VALUES ($1,$2,'super_admin',$3) ON CONFLICT(email) DO NOTHING RETURNING id",
    [email, await hashPassword(password), secret]);
  if (!rows.length) throw new Error("This email already has an account.");
  console.log("Medfolio administrator created.");
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Administrator setup failed."); process.exitCode = 1; }).finally(closeDatabase);
