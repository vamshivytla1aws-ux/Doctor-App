import "./env";
import { closeDatabase, database, isEmbedded, migrate } from "../src/lib/db";

async function main() {
  const db = await database();
  if (!isEmbedded()) await migrate(db);
  console.log("Medfolio database is up to date.");
}
main().catch((error: unknown) => { console.error(error); process.exitCode = 1; }).finally(closeDatabase);
