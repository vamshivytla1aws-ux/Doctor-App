import { mkdirSync, mkdtempSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { closeDatabase, database } from "../src/lib/db";
import { hashPassword } from "../src/lib/identity";

async function main() {
  const password=process.env.MEDFOLIO_BROWSER_PASSWORD;
  if(!password) throw new Error("Use Playwright to start the isolated browser test server.");
  delete process.env.DATABASE_URL;
  delete process.env.MEDFOLIO_REQUIRE_DATABASE;
  process.env.COOKIE_SECURE="false";
  mkdirSync(resolve(".medfolio"),{recursive:true});
  process.env.MEDFOLIO_LOCAL_DATA=mkdtempSync(resolve(".medfolio","browser-"));
  const db=await database();
  await db.query("INSERT INTO users(email,password_hash,role) VALUES ('qa@example.test',$1,'super_admin')",[await hashPassword(password)]);
  await closeDatabase();
  const app=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3188"],{stdio:"inherit",env:process.env});
  for(const signal of ["SIGTERM","SIGINT"] as const)process.on(signal,()=>app.kill(signal));
  app.on("exit",code=>{process.exitCode=code??0;});
}
main().catch((error:unknown)=>{console.error(error);process.exitCode=1;});
