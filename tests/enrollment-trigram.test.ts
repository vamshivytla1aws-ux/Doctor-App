import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { closeDatabase, database } from "../src/lib/db";
import { reviewAndRouteEnrollment } from "../src/lib/enrollment";

test("doctor enrollment can be approved after reopening a database with a trigram index", async () => {
  const location = await mkdtemp(join(tmpdir(), "medfolio-trigram-"));
  process.env.MEDFOLIO_LOCAL_DATA = location;
  delete process.env.DATABASE_URL;
  delete process.env.MEDFOLIO_REQUIRE_DATABASE;

  try {
    const db = await database();
    const { rows: [admin] } = await db.query<{ id: string }>(
      "INSERT INTO users(email,password_hash,role) VALUES ('reviewer@example.test','fixture','super_admin') RETURNING id",
    );
    const { rows: [candidate] } = await db.query<{ id: string }>(
      `INSERT INTO career_enrollments(full_name,email,mobile,career_stage,qualification,institution,graduation_year,preferred_district)
       VALUES ('Synthetic Practitioner','candidate@example.test','+919000000011','doctor','DNB','Sample Institute',2025,'Hyderabad') RETURNING id`,
    );
    await closeDatabase();

    const indexed = await PGlite.create(location, { extensions: { pg_trgm } });
    try {
      await indexed.exec("CREATE EXTENSION pg_trgm; CREATE INDEX legacy_doctor_name_trigram ON doctors USING gin(full_name gin_trgm_ops);");
    } finally {
      await indexed.close();
    }

    assert.equal(await reviewAndRouteEnrollment(candidate.id, admin.id), "");
    const reopened = await database();
    const { rows: [approved] } = await reopened.query<{ doctor_id: string; email: string }>(
      `SELECT e.doctor_id,d.email FROM career_enrollments e JOIN doctors d ON d.id=e.doctor_id
        WHERE e.id=$1 AND e.routed_at IS NOT NULL`, [candidate.id],
    );
    assert.equal(approved?.email, "candidate@example.test");
    assert.equal(await reviewAndRouteEnrollment(candidate.id, admin.id), "");
    const { rows: [count] } = await reopened.query<{ total: number }>("SELECT count(*)::int AS total FROM doctors");
    assert.equal(count.total, 1);
  } finally {
    await closeDatabase();
    await rm(location, { recursive: true, force: true });
  }
});
