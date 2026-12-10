import "./env";
import { setTimeout } from "node:timers/promises";
import { closeDatabase, isEmbedded } from "../src/lib/db";
import { workOneBatch } from "../src/lib/imports";

let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => { stopping = true; });

async function main() {
  if (isEmbedded()) throw new Error("Set DATABASE_URL to run the separate worker. The embedded development app processes its own queue.");
  while (!stopping) {
    try {
      if (!(await workOneBatch())) await setTimeout(1000);
    } catch {
      console.error("Import queue temporarily unavailable. Retrying.");
      await setTimeout(5000);
    }
  }
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Worker stopped."); process.exitCode = 1; }).finally(closeDatabase);
