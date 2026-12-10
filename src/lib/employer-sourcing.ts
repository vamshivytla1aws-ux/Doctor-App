import { z } from "zod";
import { database, type Sql, validId } from "./db";
import type { Recruiter } from "./employer-identity";
import { districts, qualifications, specialties } from "./catalog";

export const candidateKind = z.enum(["doctor", "student"]);
export type CandidateKind = z.infer<typeof candidateKind>;
const criteriaSchema = z.object({
  kind:candidateKind,
  district:z.union([z.literal(""),z.enum(districts)]),
  specialty:z.union([z.literal(""),z.enum(specialties)]),
  qualification:z.union([z.literal(""),z.enum(qualifications)]),
  stage:z.enum(["","student","graduate"]).default(""),
  minExperience:z.string().regex(/^(?:[0-9]|[1-7][0-9]|80)?$/).default(""),
  availableBy:z.union([z.literal(""),z.iso.date()]).default(""),
});
type Criteria = z.infer<typeof criteriaSchema>;
interface Plan {
  id:string;
  name:string;
  expires_at: Date;
  search_limit:number;
  unlock_limit:number;
  active:boolean;
  searches:number;
  unlocks:number;
  recruiter_searches:number;
}
interface CandidatePreview {
  id:string;
  kind:CandidateKind;
  career_stage:string;
  qualification:string | null;
  district:string | null;
  specialty:string | null;
  experience:string | null;
  preferred_district:string | null;
  available_from:Date | null;
  unlocked:boolean;
  saved:boolean;
}
interface Contact extends Omit<CandidatePreview,"saved" | "unlocked"> {
  full_name:string;
  email:string | null;
  mobile:string | null;
  institution:string | null;
  graduation_year:number | null;
  designation:string | null;
  notice_period:string | null;
}
export const candidatePageSize = 15;

function matchingCandidates(criteria:Criteria, first = 1) {
  const [kind,district,specialty,qualification,stage,experience,availability] =
    Array.from({length:7},(_,i)=>"$"+(first+i));
  return {
    where:`c.kind=${kind} AND (${district}='' OR c.preferred_district=${district})
      AND (${specialty}='' OR c.specialty=${specialty}) AND (${qualification}='' OR c.qualification=${qualification})
      AND (${stage}='' OR c.stage_code=${stage}) AND (${experience}::numeric IS NULL OR c.experience>=${experience})
      AND (${availability}::date IS NULL OR c.available_from<=${availability})`,
    values:[criteria.kind,criteria.district,criteria.specialty,criteria.qualification,criteria.stage ?? "",
      criteria.minExperience ? Number(criteria.minExperience) : null,criteria.availableBy || null],
  };
}

export async function planFor(sql:Sql, recruiter:Recruiter) {
  return (await sql.query<Plan>(`SELECT p.id,p.name,p.expires_at,p.search_limit,p.unlock_limit,
    p.expires_at>now() AS active,
    (SELECT count(*)::int FROM employer_searches WHERE plan_id=p.id) AS searches,
    (SELECT count(*)::int FROM employer_unlocks WHERE plan_id=p.id) AS unlocks,
    (SELECT count(*)::int FROM employer_searches WHERE plan_id=p.id AND recruiter_id=$2) AS recruiter_searches
    FROM employer_plans p WHERE p.organization_id=$1 AND p.closed_at IS NULL`, [recruiter.organization_id,recruiter.id])).rows[0];
}

async function activeRecruiter(sql:Sql,recruiter:Recruiter) {
  const {rows:[org]} = await sql.query("SELECT id FROM employer_organizations WHERE id=$1 AND status='approved' FOR UPDATE", [recruiter.organization_id]);
  if (!org) return null;
  const {rows:[current]} = await sql.query<{search_limit:number | null}>(`SELECT search_limit FROM employer_recruiters
    WHERE id=$1 AND organization_id=$2 AND active AND verified_at IS NOT NULL FOR UPDATE`, [recruiter.id,recruiter.organization_id]);
  return current ? {...recruiter,search_limit:current.search_limit} : null;
}

export async function runCandidateSearch(recruiter:Recruiter,form:FormData): Promise<{id:string;error?:never} | {error:string;id?:never}> {
  const parsed = criteriaSchema.safeParse(Object.fromEntries(form));
  const requestId = String(form.get("requestId") ?? "");
  if (!parsed.success || !validId(requestId)) return {error:"Check the search filters and try again."};
  if (parsed.data.kind==="doctor" && parsed.data.stage) return {error:"The selected career stage is only available under Students & Graduates."};
  if (parsed.data.kind==="student" && parsed.data.minExperience) return {error:"Experience filtering is available under Doctors."};
  return (await database()).transaction(async sql => {
    const active = await activeRecruiter(sql,recruiter);
    if (!active) return {error:"Employer access is pending approval or suspended."};
    const plan = await planFor(sql,active);
    if (!plan?.active) return {error:"Ask your Medfolio administrator to activate a plan."};
    const {rows:[existing]} = await sql.query<{id:string}>(`SELECT id FROM employer_searches
      WHERE id=$1 AND recruiter_id=$2 AND plan_id=$3`, [requestId,active.id,plan.id]);
    if (existing) return {id:existing.id};
    if (plan.searches >= plan.search_limit) return {error:"Your organization has no search credits left."};
    if (active.search_limit !== null && plan.recruiter_searches >= active.search_limit) return {error:"You have reached your individual search limit."};
    const match = matchingCandidates(parsed.data);
    // Execute the search before charging. Search errors roll back the transaction.
    await sql.query(`SELECT count(*) FROM employer_candidates c WHERE ${match.where}`,match.values);
    const {rows:[search]} = await sql.query<{id:string}>(`INSERT INTO employer_searches(id,plan_id,recruiter_id,criteria)
      VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`, [requestId,plan.id,active.id,JSON.stringify(parsed.data)]);
    return search ? {id:search.id} : {error:"Refresh the search page and try again."};
  });
}

export async function loadSourcing(recruiter:Recruiter, id:string, page:number, shortlist:boolean, sort = "") {
  const db = await database();
  const plan = recruiter.status === "approved" ? await planFor(db,recruiter) : undefined;
  const empty = {plan,candidates:[] as CandidatePreview[],total:0,criteria:null as Criteria | null,searchFound:false};
  if (!plan?.active) return empty;
  const {rows:[search]} = validId(id) && !shortlist
    ? await db.query<{criteria:Criteria}>(`SELECT criteria FROM employer_searches
        WHERE id=$1 AND recruiter_id=$2 AND plan_id=$3`, [id,recruiter.id,plan.id])
    : {rows:[]};
  if (!shortlist && !search) return empty;
  const criteria = search?.criteria;
  const matching = criteria ? matchingCandidates(criteria,3) : null;
  const conditions = matching ? "WHERE " + matching.where : "WHERE saved.candidate_id IS NOT NULL";
  const joins = `FROM employer_candidates c
    LEFT JOIN employer_unlocks u ON u.plan_id=$1 AND (u.kind,u.candidate_id)=(c.kind,c.id)
    LEFT JOIN employer_shortlist saved ON saved.organization_id=$2 AND (saved.kind,saved.candidate_id)=(c.kind,c.id)`;
  const values = [plan.id,recruiter.organization_id,...(matching?.values ?? [])];
  const order = sort==="experience" ? "c.experience DESC NULLS LAST,c.kind,c.id" :
    sort==="availability" ? "c.available_from ASC NULLS LAST,c.kind,c.id" : "c.kind,c.id";
  const total = (await db.query<{total:number}>(`SELECT count(*)::int total ${joins} ${conditions}`,values)).rows[0].total;
  const candidates = (await db.query<CandidatePreview>(`SELECT c.id,c.kind,c.career_stage,c.qualification,c.district,
    c.specialty,c.experience,c.preferred_district,c.available_from,u.candidate_id IS NOT NULL unlocked,saved.candidate_id IS NOT NULL saved
    ${joins} ${conditions} ORDER BY ${order} LIMIT ${candidatePageSize} OFFSET $${values.length + 1}`,
    [...values,(page-1)*candidatePageSize])).rows;
  return {plan,candidates,total,criteria:criteria ?? null,searchFound:Boolean(search)};
}

export async function candidateAction(recruiter:Recruiter, form:FormData, action:"unlock" | "save" | "remove") {
  const kind = candidateKind.safeParse(form.get("kind"));
  const id = String(form.get("id") ?? "");
  if (!kind.success || !validId(id)) return "Candidate unavailable.";
  return (await database()).transaction(async sql => {
    const active = await activeRecruiter(sql,recruiter);
    if (!active) return "Employer access is unavailable.";
    const plan = await planFor(sql,active);
    if (!plan?.active) return "Your plan has expired or is unavailable.";
    const {rows:[candidate]} = await sql.query("SELECT id FROM employer_candidates WHERE kind=$1 AND id=$2", [kind.data,id]);
    if (!candidate) return "Candidate unavailable.";
    if (action === "remove") {
      await sql.query("DELETE FROM employer_shortlist WHERE organization_id=$1 AND kind=$2 AND candidate_id=$3", [active.organization_id,kind.data,id]);
      return "";
    }
    if (action === "save") {
      await sql.query("INSERT INTO employer_shortlist VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [active.organization_id,kind.data,id]);
      return "";
    }
    const {rows:[unlock]} = await sql.query("SELECT candidate_id FROM employer_unlocks WHERE plan_id=$1 AND kind=$2 AND candidate_id=$3", [plan.id,kind.data,id]);
    if (unlock) return "";
    if (plan.unlocks >= plan.unlock_limit) return "Your organization has no profile unlock credits left.";
    await sql.query(`INSERT INTO employer_unlocks(plan_id,kind,candidate_id,recruiter_id)
      VALUES ($1,$2,$3,$4)`, [plan.id,kind.data,id,active.id]);
    return "";
  });
}

export async function unlockedContact(recruiter:Recruiter,kind:CandidateKind,id:string) {
  if (recruiter.status !== "approved" || !validId(id)) return null;
  return (await (await database()).query<Contact>(`SELECT c.* FROM employer_candidates c
    JOIN employer_unlocks u ON (u.kind,u.candidate_id)=(c.kind,c.id)
    JOIN employer_plans p ON p.id=u.plan_id
    WHERE p.organization_id=$1 AND p.closed_at IS NULL AND p.expires_at>now() AND c.kind=$2 AND c.id=$3`,
    [recruiter.organization_id,kind,id])).rows[0] ?? null;
}
