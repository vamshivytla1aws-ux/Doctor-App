import { createHash } from "node:crypto";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { districts, qualifications, seedAliases, slug, specialties } from "./catalog";

type Values = unknown[];
export interface Sql {
  query<T>(statement: string, values?: Values): Promise<{ rows: T[] }>;
  exec(statement: string): Promise<unknown>;
}
type Database = Sql & {
  transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

const singleton = globalThis as typeof globalThis & { medfolioDb?: Promise<Database> };

export function isEmbedded() {
  return !process.env.DATABASE_URL;
}

async function openDatabase(): Promise<Database> {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) {
    const pool = new Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000, statement_timeout: 30000 });
    return {
      async query<T>(text: string, values?: Values) { const result = await pool.query(text, values); return { rows: result.rows as T[] }; },
      exec: (text) => pool.query(text),
      close: () => pool.end(),
      async transaction(work) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await work({ async query<T>(text: string, values?: Values) { const response = await client.query(text, values); return { rows: response.rows as T[] }; }, exec: (text) => client.query(text) });
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    };
  }
  if (process.env.MEDFOLIO_REQUIRE_DATABASE === "true") throw new Error("DATABASE_URL is required on this installation");
  const { PGlite: EmbeddedPostgres } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const location = process.env.MEDFOLIO_LOCAL_DATA ?? resolve(".medfolio", "postgres");
  if (location !== "memory://") await mkdir(location, { recursive: true });
  // Existing databases may already have trigram indexes. Load their extension runtime on reopen.
  const embedded: PGlite = await EmbeddedPostgres.create(location, { extensions: { pg_trgm } });
  return {
    query: (text, values) => embedded.query(text, values),
    exec: (text) => embedded.exec(text),
    transaction: (work) => embedded.transaction((tx) => work(tx)),
    close: () => embedded.close(),
  };
}

export async function migrate(db: Database) {
  await db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL)");
  const files = (await readdir(resolve("db"))).filter((name) => /^\d+.*\.sql$/.test(name)).sort();
  await db.transaction(async (sql) => {
    await sql.exec("LOCK TABLE schema_migrations IN EXCLUSIVE MODE");
    for (const name of files) {
      const contents = await readFile(resolve("db", name), "utf8");
      const checksum = createHash("sha256").update(contents).digest("hex");
      const previous = (await sql.query<{ checksum: string }>("SELECT checksum FROM schema_migrations WHERE name=$1", [name])).rows[0];
      if (previous) {
        if (previous.checksum !== checksum) throw new Error(`Migration checksum changed for ${name}`);
        continue;
      }
      await sql.exec(contents);
      await sql.query("INSERT INTO schema_migrations(name,checksum) VALUES ($1,$2)", [name, checksum]);
      if (name.startsWith("001_")) {
        for (const [kind, entries] of Object.entries({ district: districts, specialty: specialties, qualification: qualifications })) {
          for (const name of entries) {
            await sql.query("INSERT INTO master_values(kind,name,slug,aliases) VALUES ($1,$2,$3,$4)", [kind, name, slug(name), seedAliases[name] ?? []]);
          }
        }
      }
    }
  });
}

export function database() {
  singleton.medfolioDb ??= (async () => {
    const db = await openDatabase();
    try {
      if (isEmbedded()) await migrate(db);
      return db;
    } catch (error) {
      await db.close();
      throw error;
    }
  })().catch((error) => {
    delete singleton.medfolioDb;
    throw error;
  });
  return singleton.medfolioDb;
}

export async function closeDatabase() {
  const open = singleton.medfolioDb;
  delete singleton.medfolioDb;
  if (open) await (await open).close();
}

export async function audit(sql: Sql, actor: string | null, event: string, subject?: string, detail: Record<string, unknown> = {}) {
  await sql.query("INSERT INTO audit_logs(actor_id,event,subject_id,detail) VALUES ($1,$2,$3,$4)", [actor, event, subject ?? null, JSON.stringify(detail)]);
}

export interface MasterValue { id: string; kind: string; name: string; slug: string; aliases: string[]; active: boolean }

export async function masterData(sql?: Sql) {
  return ((await (sql ?? await database()).query<MasterValue>("SELECT * FROM master_values ORDER BY name")).rows);
}

export function validId(value: string) {
  return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}
