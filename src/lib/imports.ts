import { audit, database, masterData, type Sql } from "./db";
import { createMasterIndex, normalizeRow, validateMapping, type DoctorData, type Issue, type Mapping } from "./doctor-import-fields";
import { ImportError, type SourceCell, type SourceSheet } from "./workbook";
import { allows, type Viewer } from "./identity";

export type BatchStatus = "mapping" | "review" | "queued" | "processing" | "completed" | "cancelled" | "rolled_back";
export interface Batch { id: string; actor_id: string; filename: string; source: string; purpose: string; status: BatchStatus; mapping: { sheet: number; fields: Mapping } | null; total_rows: number; created_at: Date; finished_at: Date | null }
export interface Sheet { ordinal: number; name: string; headers: string[] }
export interface ImportRow { row_number: number; original: SourceCell[] | null; normalized: DoctorData | null; issues: Issue[]; status: string; decision: "keep" | "skip" | null; doctor_id: string | null }
type Candidate = { id: string | null; name_key: string; council_key: string | null; registration_key: string | null; email: string | null; mobile: string | null; qualification_id: string | null; specialty_id: string | null; district_id: string | null; hospital_name: string | null };
type Match = { status: "duplicate" | "possible"; message: string; id?: string };
const missing = () => new ImportError("The import batch could not be found.");
const stages = () => new ImportError("This operation is unavailable at the current import stage.");
const maxLogPage = 50;

export function matchDoctor(data: DoctorData, candidates: Candidate[]): Match | null {
  let possible: Match | null = null;
  for (const candidate of candidates) {
    const id = candidate.id ?? undefined;
    if (data.councilKey && data.registrationKey && data.councilKey === candidate.council_key && data.registrationKey === candidate.registration_key) {
      return { status: "duplicate", message: "The council and registration number already appear in the directory or this sheet.", id };
    }
    const name = candidate.name_key === data.nameKey;
    const phone = data.mobile && data.mobile === candidate.mobile;
    const email = data.email && data.email === candidate.email;
    const overlap = (data.qualificationId && data.qualificationId === candidate.qualification_id) ||
      (data.specialtyId && data.specialtyId === candidate.specialty_id) ||
      (data.districtId && data.districtId === candidate.district_id) ||
      (data.hospital && candidate.hospital_name?.toLowerCase() === data.hospital.toLowerCase());
    if (phone || email || (name && overlap)) {
      const message = phone || email ? "A phone number or email address is shared. Compare the source with the existing record." : "The name and at least one professional or location field match.";
      if (!possible || phone || email) possible = { status: "possible", message, id };
    }
  }
  return possible;
}

function indexKeys(candidate: Candidate) {
  return [
    candidate.name_key && "name:" + candidate.name_key,
    candidate.mobile && "phone:" + candidate.mobile,
    candidate.email && "email:" + candidate.email,
    candidate.council_key && candidate.registration_key && "reg:" + candidate.council_key + ":" + candidate.registration_key,
  ].filter((value): value is string => Boolean(value));
}

function asCandidate(data: DoctorData): Candidate {
  return {
    id: null, name_key: data.nameKey, council_key: data.councilKey, registration_key: data.registrationKey,
    email: data.email, mobile: data.mobile, qualification_id: data.qualificationId, specialty_id: data.specialtyId,
    district_id: data.districtId, hospital_name: data.hospital,
  };
}

function reportMatch(issues: Issue[], match: Match) {
  issues.push({ field: "Identity", severity: "duplicate", message: match.message });
}

async function batchFor(sql: Sql, viewer: Viewer, id: string, lock = false) {
  const batch = (await sql.query<Batch>(`SELECT * FROM import_batches WHERE id=$1 AND (actor_id=$2 OR $3) ${lock ? "FOR UPDATE" : ""}`, [id, viewer.id, allows(viewer, "approveImport")])).rows[0];
  if (!batch) throw missing();
  return batch;
}

export async function listBatches(viewer: Viewer) {
  const db = await database();
  return (await db.query<Batch>(`SELECT * FROM import_batches WHERE actor_id=$1 OR $2 ORDER BY created_at DESC LIMIT 50`, [viewer.id, allows(viewer, "approveImport")])).rows;
}

export async function createBatch(viewer: Viewer, filename: string, source: string, purpose: string, sheets: SourceSheet[]) {
  const db = await database();
  return db.transaction(async (sql) => {
    const { id } = (await sql.query<{ id: string }>("INSERT INTO import_batches(actor_id,filename,source,purpose) VALUES ($1,$2,$3,$4) RETURNING id", [viewer.id, filename, source, purpose])).rows[0];
    for (const [ordinal, sheet] of sheets.entries()) {
      await sql.query("INSERT INTO import_sheets(batch_id,ordinal,name,headers) VALUES ($1,$2,$3,$4)", [id, ordinal, sheet.name, JSON.stringify(sheet.headers)]);
      for (let offset = 0; offset < sheet.rows.length; offset += 200) {
        const chunk = sheet.rows.slice(offset, offset + 200);
        await sql.query(`INSERT INTO import_rows(batch_id,sheet,row_number,original)
          SELECT $1,$2, item.number,item.values FROM jsonb_to_recordset($3::jsonb) item(number integer, "values" jsonb)`, [id, ordinal, JSON.stringify(chunk)]);
      }
    }
    await audit(sql, viewer.id, "import.staged", id, { sheets: sheets.length });
    return id;
  });
}

export async function getImport(viewer: Viewer, id: string, sheet: number, page: number, filter: string) {
  const db = await database();
  const batch = await batchFor(db, viewer, id);
  const sheets = (await db.query<Sheet>("SELECT ordinal,name,headers FROM import_sheets WHERE batch_id=$1 ORDER BY ordinal", [id])).rows;
  const activeSheet = batch.mapping?.sheet ?? sheets.find((item) => item.ordinal === sheet)?.ordinal ?? sheets[0]?.ordinal ?? 0;
  const summary = (await db.query<{ status: string; count: number }>(`SELECT status,count(*)::int count FROM import_rows
    WHERE batch_id=$1 AND sheet=$2 GROUP BY status`, [id, activeSheet])).rows;
  const statuses: Record<string,string[]> = { issues:["invalid","duplicate","possible","warning","failed"], ready:["ready","warning"], imported:["imported"], skipped:["skipped"], duplicates:["possible","duplicate"], all:[] };
  const selectedStatuses = Object.hasOwn(statuses, filter) ? statuses[filter] : [];
  const perPage = batch.status === "mapping" ? 20 : maxLogPage;
  const visible = summary.reduce((count, row) => count + (!selectedStatuses.length || selectedStatuses.includes(row.status) ? row.count : 0), 0);
  const pages = Math.max(1, Math.ceil(visible / perPage));
  const currentPage = Math.min(Math.max(1, page), pages);
  const rows = (await db.query<ImportRow>(`SELECT row_number,original,normalized,issues,status,decision,doctor_id FROM import_rows
    WHERE batch_id=$1 AND sheet=$2 AND (cardinality($3::text[])=0 OR status=ANY($3)) ORDER BY row_number LIMIT $4 OFFSET $5`,
    [id, activeSheet, selectedStatuses, perPage, (currentPage - 1) * perPage])).rows;
  return { batch, sheets, activeSheet, summary, rows, page: currentPage, pages };
}

const candidateColumns = "id,name_key,council_key,registration_key,email,mobile,qualification_id,specialty_id,district_id,hospital_name";

export async function prepareImport(viewer: Viewer, id: string, sheet: number, mapping: Mapping) {
  const db = await database();
  await db.transaction(async (sql) => {
    const batch = await batchFor(sql, viewer, id, true);
    if (!["review","mapping"].includes(batch.status)) throw stages();
    const input = (await sql.query<Sheet>("SELECT * FROM import_sheets WHERE batch_id=$1 AND ordinal=$2", [id, sheet])).rows[0];
    if (!input) throw new ImportError("Select an available worksheet.");
    try { validateMapping(mapping, input.headers.length); }
    catch (error) { throw new ImportError(error instanceof Error ? error.message : "Column mapping is invalid."); }
    const entries = (await sql.query<ImportRow>("SELECT row_number,original FROM import_rows WHERE batch_id=$1 AND sheet=$2 ORDER BY row_number", [id, sheet])).rows;
    const master = createMasterIndex(await masterData(sql));
    const rows = entries.map((row) => ({ ...normalizeRow(row.original ?? [], mapping, master, batch.source), rowNumber: row.row_number }));
    const keys = (read: (d: DoctorData) => string | null) => [...new Set(rows.map((row) => read(row.data)).filter(Boolean))];
    const matches = (await sql.query<Candidate>(`SELECT ${candidateColumns} FROM doctors
      WHERE name_key=ANY($1) OR email=ANY($2) OR mobile=ANY($3) OR registration_key=ANY($4)`,
      [keys((d) => d.nameKey), keys((d) => d.email), keys((d) => d.mobile), keys((d) => d.registrationKey)])).rows;
    const indexed = new Map<string, Candidate[]>();
    const addCandidate = (candidate: Candidate) => {
      for (const key of indexKeys(candidate)) {
        const list = indexed.get(key) ?? [];
        list.push(candidate);
        indexed.set(key, list);
      }
    };
    matches.forEach(addCandidate);
    const preview = rows.map(({ data, issues, rowNumber }) => {
      let status = issues.some((issue) => issue.severity === "error") ? "invalid" : issues.length ? "warning" : "ready";
      const candidate = asCandidate(data);
      const match = status === "invalid" ? null : matchDoctor(data, [...new Set(indexKeys(candidate).flatMap((key) => indexed.get(key) ?? []))]);
      if (match) { status = match.status; reportMatch(issues, match); }
      if (status === "ready" || status === "warning") addCandidate(candidate);
      return { row_number: rowNumber, normalized: data, status, issues, doctor_id: match?.id ?? null };
    });
    for (let i = 0; i < preview.length; i += 150) {
      await sql.query(`UPDATE import_rows r SET normalized=d.normalized,status=d.status,issues=d.issues,doctor_id=d.doctor_id,decision=NULL
        FROM jsonb_to_recordset($3::jsonb) d(row_number integer,normalized jsonb,status text,issues jsonb,doctor_id uuid)
        WHERE batch_id=$1 AND sheet=$2 AND r.row_number=d.row_number`, [id, sheet, JSON.stringify(preview.slice(i,i+150))]);
    }
    await sql.query("UPDATE import_batches SET status='review',mapping=$2,total_rows=$3 WHERE id=$1", [id, JSON.stringify({ sheet, fields: mapping }), rows.length]);
    await audit(sql, viewer.id, "import.validated", id, { sheet, rows: rows.length });
  });
}

export async function resetMapping(viewer: Viewer, id: string) {
  const db = await database();
  await db.transaction(async (sql) => {
    const batch = await batchFor(sql, viewer, id, true);
    if (batch.status !== "review") throw stages();
    await sql.query("UPDATE import_rows SET status='staged',normalized=NULL,issues='[]',doctor_id=NULL,decision=NULL WHERE batch_id=$1", [id]);
    await sql.query("UPDATE import_batches SET status='mapping',mapping=NULL,total_rows=0 WHERE id=$1", [id]);
    await audit(sql, viewer.id, "import.mapping_reset", id);
  });
}

export async function decideRow(viewer: Viewer, id: string, row: number, decision: "keep" | "skip") {
  const db = await database();
  await db.transaction(async (sql) => {
    const batch = await batchFor(sql, viewer, id, true);
    if (batch.status !== "review" || !batch.mapping) throw stages();
    const changed = await sql.query(`UPDATE import_rows SET decision=$4 WHERE batch_id=$1 AND sheet=$2 AND row_number=$3 AND status='possible' RETURNING row_number`, [id, batch.mapping.sheet, row, decision]);
    if (!changed.rows.length) throw new ImportError("Only possible duplicates can be reviewed individually.");
    await audit(sql, viewer.id, "import.row_reviewed", id, { row, decision });
  });
}

export async function setBatchState(viewer: Viewer, id: string, action: "queue" | "cancel" | "retry" | "rollback") {
  const db = await database();
  await db.transaction(async (sql) => {
    const batch = await batchFor(sql, viewer, id, true);
    let status: BatchStatus;
    switch (action) {
      case "queue":
        if (batch.status !== "review") throw stages();
        status = "queued";
        break;
      case "cancel":
        if (!["queued","mapping","review","processing"].includes(batch.status)) throw stages();
        status = "cancelled";
        break;
      case "retry":
        if (batch.status !== "completed" || !batch.mapping) throw stages();
        await sql.query(`UPDATE import_rows SET status='ready',issues='[]' WHERE batch_id=$1 AND sheet=$2 AND status='failed'`, [id, batch.mapping.sheet]);
        status = "queued";
        break;
      case "rollback": {
        if (!["completed","cancelled"].includes(batch.status)) throw stages();
        const removed = await sql.query(`DELETE FROM doctors WHERE batch_id=$1 AND updated_at=created_at
          AND profile_status='unclaimed' AND verification_status='unreviewed' RETURNING id`, [id]);
        status = "rolled_back";
        await audit(sql, viewer.id, "import.rollback_records", id, { removed: removed.rows.length });
        break;
      }
    }
    await sql.query("UPDATE import_batches SET status=$2,finished_at=CASE WHEN $2='queued' THEN NULL ELSE now() END WHERE id=$1", [id, status]);
    await audit(sql, viewer.id, "import." + action, id);
  });
}

async function insertDoctor(sql: Sql, data: DoctorData, batch: Batch, allowPossible: boolean) {
  const candidates = (await sql.query<Candidate>(`SELECT ${candidateColumns} FROM doctors
    WHERE name_key=$1 OR email=$2 OR mobile=$3 OR (council_key=$4 AND registration_key=$5)`,
    [data.nameKey,data.email,data.mobile,data.councilKey,data.registrationKey])).rows;
  const match = matchDoctor(data, candidates);
  if (match?.status === "duplicate" || (match && !allowPossible)) return { match };
  const result = await sql.query<{ id: string }>(`INSERT INTO doctors(full_name,name_key,mobile,alternate_mobile,email,qualification_id,qualification_raw,
      specialty_id,specialty_raw,super_specialty,experience,council,council_key,registration,registration_key,designation,hospital_name,
      country,state,district_id,district_raw,city,locality,pin,consent,batch_id,source)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
    ON CONFLICT DO NOTHING RETURNING id`, [
      data.fullName,data.nameKey,data.mobile,data.alternate,data.email,data.qualificationId,data.qualification,data.specialtyId,
      data.specialty,data.superSpecialty,data.experience,data.council,data.councilKey,data.registration,data.registrationKey,
      data.designation,data.hospital,data.country,data.state,data.districtId,data.district,data.city,data.locality,data.pin,data.consent,batch.id,data.source,
    ]);
  const id = result.rows[0]?.id;
  if (!id) return { match: { status: "duplicate", message: "An existing registration prevented a duplicate insert." } as Match };
  await sql.query(`INSERT INTO doctor_career_details(doctor_id,additional_qualification,employment,preferred_location,current_salary,expected_salary,
      salary_frequency,notice_period,job_interest,resume_link,remarks) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id,data.additional,data.employment,data.preferred,data.currentSalary,data.expectedSalary,data.salaryFrequency,data.notice,data.interest,data.resume,data.remarks]);
  return { id };
}

export async function workOneBatch(onlyId?: string) {
  const db = await database();
  return db.transaction(async (sql) => {
    const batch = (await sql.query<Batch>(`SELECT * FROM import_batches WHERE status IN ('queued','processing') AND ($1::uuid IS NULL OR id=$1)
      ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1`, [onlyId ?? null])).rows[0];
    if (!batch?.mapping) return false;
    const sheet = batch.mapping.sheet;
    await sql.query("UPDATE import_batches SET status='processing' WHERE id=$1", [batch.id]);
    const pending = (await sql.query<ImportRow>(`SELECT row_number,normalized,issues,status,decision FROM import_rows
      WHERE batch_id=$1 AND sheet=$2 AND status IN ('ready','warning','possible','duplicate') ORDER BY row_number LIMIT 50`, [batch.id,sheet])).rows;
    if (!pending.length) {
      await sql.query("UPDATE import_batches SET status='completed',finished_at=now() WHERE id=$1", [batch.id]);
      await audit(sql, batch.actor_id, "import.completed", batch.id);
      return false;
    }
    await sql.exec("LOCK TABLE doctors IN SHARE ROW EXCLUSIVE MODE");
    for (const row of pending) {
      let status = "skipped";
      let doctorId: string | null = null;
      const issues = [...row.issues];
      if (row.normalized && row.status !== "duplicate" && (row.status !== "possible" || row.decision === "keep")) {
        await sql.exec("SAVEPOINT import_row");
        try {
          const result = await insertDoctor(sql, row.normalized, batch, row.decision === "keep");
          if (result.id) { status = "imported"; doctorId = result.id; }
          else if (result.match) reportMatch(issues, result.match);
        } catch {
          await sql.exec("ROLLBACK TO SAVEPOINT import_row");
          status = "failed";
          issues.push({ field: "Record", severity: "error", message: "The database could not save this row. Review the source before retrying." });
        }
        await sql.exec("RELEASE SAVEPOINT import_row");
      }
      await sql.query(`UPDATE import_rows SET status=$4,doctor_id=COALESCE($5,doctor_id),issues=$6
        WHERE batch_id=$1 AND sheet=$2 AND row_number=$3`, [batch.id,sheet,row.row_number,status,doctorId,JSON.stringify(issues)]);
    }
    return true;
  });
}

export async function importReport(viewer: Viewer, id: string) {
  const db = await database();
  const batch = await batchFor(db, viewer, id);
  if (!batch.mapping) return [];
  await audit(db, viewer.id, "import.issue_report_downloaded", id);
  return (await db.query<ImportRow>(`SELECT row_number,status,issues FROM import_rows WHERE batch_id=$1 AND sheet=$2
    AND (status IN ('invalid','duplicate','possible','warning','skipped','failed') OR jsonb_array_length(issues)>0) ORDER BY row_number`, [id,batch.mapping.sheet])).rows;
}
