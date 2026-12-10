import { z } from "zod";
import { audit, database, validId, type Sql } from "./db";
import { issueRecruiterVerification, workEmail } from "./employer-identity";
import { candidateKind } from "./employer-sourcing";

interface Organization {
  id:string;
  name:string;
  kind:string;
  status:string;
  phone:string;
  location:string;
  verified:boolean;
}
interface TeamMember {
  id:string;
  email:string;
  name:string;
  active:boolean;
  verified:boolean;
  search_limit:number | null;
  searches:number;
  unlocks:number;
}
interface AdminPlan {
  id:string;
  name:string;
  expires_at:Date;
  expiry_date:string;
  revision:number;
  active:boolean;
  search_limit:number;
  unlock_limit:number;
  searches:number;
  unlocks:number;
}

export async function organizations() {
  return (await (await database()).query<Organization>(`SELECT o.*,EXISTS
    (SELECT 1 FROM employer_recruiters r WHERE r.organization_id=o.id AND r.active AND r.verified_at IS NOT NULL) AS verified
    FROM employer_organizations o ORDER BY o.created_at DESC`)).rows;
}

interface CreditChange {
  id:string;
  event:string;
  actor:string | null;
  recruiter:string | null;
  created_at:Date;
  detail:{
    searches?:number; unlocks?:number; addedSearches?:number; addedUnlocks?:number;
    newPlan?:boolean; expiry?:string; searchLimit?:number | null; previousSearchLimit?:number | null; reason?:string;
  };
}
const historyPageSize = 15;

export async function organizationDetails(id:string, historyPage = 1) {
  if (!validId(id)) return null;
  const db = await database();
  const {rows:[organization]} = await db.query<Organization>("SELECT * FROM employer_organizations WHERE id=$1",[id]);
  if (!organization) return null;
  const {rows:[plan]} = await db.query<AdminPlan>(`SELECT p.*,p.expires_at>now() active,
    to_char(expires_at AT TIME ZONE 'Asia/Kolkata' - interval '1 second','YYYY-MM-DD') expiry_date,
    (SELECT count(*)::int FROM employer_searches WHERE plan_id=p.id) searches,
    (SELECT count(*)::int FROM employer_unlocks WHERE plan_id=p.id) unlocks
    FROM employer_plans p WHERE organization_id=$1 AND closed_at IS NULL`, [id]);
  const {rows:team} = await db.query<TeamMember>(`SELECT r.id,r.email,r.name,r.active,r.verified_at IS NOT NULL verified,r.search_limit,
      (SELECT count(*)::int FROM employer_searches s WHERE s.recruiter_id=r.id AND s.plan_id=$2) searches,
      (SELECT count(*)::int FROM employer_unlocks u WHERE u.recruiter_id=r.id AND u.plan_id=$2) unlocks
    FROM employer_recruiters r WHERE r.organization_id=$1 ORDER BY r.name`, [id,plan?.id ?? null]);
  const {rows:history} = await db.query<CreditChange>(`SELECT a.id,a.event,u.email actor,r.name recruiter,a.created_at,a.detail
    FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id
    LEFT JOIN employer_recruiters r ON r.id=a.subject_id AND a.event='employer.recruiter_updated'
    WHERE (a.subject_id=$1 AND a.event IN ('employer.plan_updated','employer.credits_added'))
       OR (r.organization_id=$1 AND a.event='employer.recruiter_updated')
    ORDER BY a.created_at DESC,a.id DESC LIMIT $2 OFFSET $3`,[id,historyPageSize+1,(historyPage-1)*historyPageSize]);
  return {organization,plan,team,history:history.slice(0,historyPageSize),moreHistory:history.length>historyPageSize};
}

async function lockedOrganization<T>(id:string,work:(sql:Sql) => Promise<T>) {
  if (!validId(id)) return null;
  return (await database()).transaction(async sql => {
    if (!(await sql.query("SELECT id FROM employer_organizations WHERE id=$1 FOR UPDATE",[id])).rows.length) return null;
    return work(sql);
  });
}

export async function updateOrganization(id:string,status:string,admin:string) {
  if (status!=="approved" && status!=="suspended") return "Select a valid status.";
  return await lockedOrganization(id,async sql => {
    if (status==="approved" && !(await sql.query(`SELECT id FROM employer_recruiters
      WHERE organization_id=$1 AND active AND verified_at IS NOT NULL LIMIT 1`,[id])).rows.length) return "A recruiter must verify their work email before you approve this organization.";
    await sql.query("UPDATE employer_organizations SET status=$2 WHERE id=$1",[id,status]);
    if (status==="suspended") await sql.query(`DELETE FROM employer_sessions WHERE recruiter_id IN
      (SELECT id FROM employer_recruiters WHERE organization_id=$1)`,[id]);
    await audit(sql,admin,"employer." + status,id);
    return "";
  }) ?? "Employer not found.";
}

const maxCredit = 9999999;
const credit = z.string().regex(/^\d{1,7}$/).transform(Number);
const planSchema = z.object({
  name:z.string().trim().min(2).max(100), expiry:z.iso.date(), searches:credit, unlocks:credit,
});
export async function updateEmployerPlan(id:string,form:FormData,admin:string) {
  const parsed = planSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Enter a plan name, expiry date and valid credit limits.";
  const p = parsed.data;
  const expires = new Date(new Date(p.expiry + "T00:00:00+05:30").getTime()+86400000);
  if (expires.getTime()<=Date.now()) return "Choose today or a future expiry date.";
  const startNew = form.get("newPlan")==="on";
  return await lockedOrganization(id,async sql => {
    const {rows:[current]} = await sql.query<{id:string;revision:number;searches:number;unlocks:number}>(`SELECT p.id,p.revision,
      (SELECT count(*)::int FROM employer_searches WHERE plan_id=p.id) searches,
      (SELECT count(*)::int FROM employer_unlocks WHERE plan_id=p.id) unlocks
      FROM employer_plans p WHERE organization_id=$1 AND closed_at IS NULL`,[id]);
    if ((current?.id ?? "") !== String(form.get("planId") ?? "")
      || String(current?.revision ?? "") !== String(form.get("revision") ?? "")) {
      return "The plan changed. Refresh this page before saving your edits.";
    }
    if (current && !startNew) {
      if (p.searches < current.searches || p.unlocks < current.unlocks) return "Credit allocations cannot be less than the current usage.";
      await sql.query("UPDATE employer_plans SET name=$2,expires_at=$3,search_limit=$4,unlock_limit=$5,revision=revision+1 WHERE id=$1",
        [current.id,p.name,expires,p.searches,p.unlocks]);
    } else {
      if (current) await sql.query("UPDATE employer_plans SET closed_at=now() WHERE id=$1",[current.id]);
      await sql.query(`INSERT INTO employer_plans(organization_id,name,expires_at,search_limit,unlock_limit)
        VALUES ($1,$2,$3,$4,$5)`,[id,p.name,expires,p.searches,p.unlocks]);
    }
    await audit(sql,admin,"employer.plan_updated",id,{name:p.name,searches:p.searches,unlocks:p.unlocks,expiry:p.expiry,newPlan:!current || startNew});
    return "";
  }) ?? "Employer not found.";
}

const topUp = z.object({
  planId:z.uuid(), requestId:z.uuid(), addSearches:credit, addUnlocks:credit, reason:z.string().trim().min(2).max(240),
}).refine(p=>p.addSearches>0 || p.addUnlocks>0);

export async function addEmployerCredits(id:string,form:FormData,admin:string) {
  const parsed = topUp.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Enter a positive top-up for at least one allowance and a reason.";
  const {planId,requestId,addSearches,addUnlocks,reason} = parsed.data;
  return await lockedOrganization(id,async sql => {
    const {rows:[alreadyApplied]} = await sql.query(`SELECT id FROM audit_logs WHERE subject_id=$1
      AND event='employer.credits_added' AND detail->>'requestId'=$2`,[id,requestId]);
    if (alreadyApplied) return "";
    const {rows:[plan]} = await sql.query<{search_limit:number;unlock_limit:number}>(`UPDATE employer_plans
      SET search_limit=search_limit+$3,unlock_limit=unlock_limit+$4,revision=revision+1
      WHERE id=$1 AND organization_id=$2 AND closed_at IS NULL AND expires_at>now()
        AND search_limit+$3<=$5 AND unlock_limit+$4<=$5 RETURNING search_limit,unlock_limit`,
      [planId,id,addSearches,addUnlocks,maxCredit]);
    if (!plan) return "The plan changed, expired or would exceed the maximum allocation. Review the current plan before trying again.";
    await audit(sql,admin,"employer.credits_added",id,{
      requestId,planId,addedSearches:addSearches,addedUnlocks:addUnlocks,
      searches:plan.search_limit,unlocks:plan.unlock_limit,reason,
    });
    return "";
  }) ?? "Employer not found.";
}

export async function addRecruiter(id:string,form:FormData,admin:string) {
  const address = workEmail.safeParse(form.get("email"));
  const name = z.string().trim().min(2).max(120).safeParse(form.get("name"));
  if (!address.success || !name.success) return "Enter the recruiter's name and work email.";
  const outcome = await lockedOrganization(id,async sql => {
    const {rows:[recruiter]} = await sql.query<{id:string}>(`INSERT INTO employer_recruiters(organization_id,name,email)
      VALUES ($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING id`, [id,name.data,address.data]);
    if (!recruiter) return "That work email already belongs to a recruiter.";
    await audit(sql,admin,"employer.recruiter_added",recruiter.id,{organizationId:id});
    return "";
  });
  if (outcome !== "") return outcome ?? "Employer not found.";
  try { await issueRecruiterVerification(address.data); }
  catch { return "Recruiter added. Email delivery failed. The recruiter can request a new link from Employer Login."; }
  return "";
}

export async function updateRecruiter(orgId:string,form:FormData,admin:string) {
  const recruiterId = String(form.get("recruiterId") ?? "");
  const cap = String(form.get("cap") ?? "");
  const parsed = credit.safeParse(cap);
  if (!validId(recruiterId) || (cap!=="" && !parsed.success)) return "Enter a valid search limit or leave it blank.";
  const active = form.get("active")==="on";
  return await lockedOrganization(orgId,async sql => {
    const {rows:[previous]} = await sql.query<{search_limit:number | null}>(`SELECT search_limit FROM employer_recruiters
      WHERE id=$1 AND organization_id=$2`,[recruiterId,orgId]);
    const {rows:[row]} = await sql.query(`UPDATE employer_recruiters SET search_limit=$3,active=$4
      WHERE id=$1 AND organization_id=$2 RETURNING id`,[recruiterId,orgId,parsed.success ? parsed.data : null,active]);
    if (!row) return "Recruiter not found.";
    if (!active) await sql.query("DELETE FROM employer_sessions WHERE recruiter_id=$1",[recruiterId]);
    await audit(sql,admin,"employer.recruiter_updated",recruiterId,{active,searchLimit:parsed.success ? parsed.data : null,previousSearchLimit:previous.search_limit});
    return "";
  }) ?? "Employer not found.";
}

export async function setCandidateVisibility(kindValue:string,id:string,visible:boolean,admin:string) {
  const kind = candidateKind.safeParse(kindValue);
  if (!kind.success || !validId(id)) return "Candidate not found.";
  return (await database()).transaction(async sql => {
    if (visible) {
      const query = kind.data==="doctor" ? `SELECT id FROM doctors WHERE id=$1 AND profile_status<>'archived'
        AND verification_status<>'rejected' AND consent NOT IN ('declined','withdrawn') AND (email IS NOT NULL OR mobile IS NOT NULL)`
        : "SELECT id FROM career_enrollments WHERE id=$1 AND routed_at IS NOT NULL AND career_stage<>'doctor'";
      if (!(await sql.query(query,[id])).rows.length) return "This profile is ineligible for employer sharing.";
      await sql.query(`INSERT INTO employer_candidate_visibility(kind,candidate_id,approved_by)
        VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,[kind.data,id,admin]);
    } else {
      await sql.query("DELETE FROM employer_candidate_visibility WHERE kind=$1 AND candidate_id=$2",[kind.data,id]);
    }
    await audit(sql,admin,visible ? "employer.profile_visible" : "employer.profile_hidden",id,{kind:kind.data});
    return "";
  });
}

export async function visibleCandidateIds(kind:"doctor" | "student", ids:string[]) {
  if (!ids.length) return new Set<string>();
  const {rows} = await (await database()).query<{candidate_id:string}>(
    "SELECT candidate_id FROM employer_candidate_visibility WHERE kind=$1 AND candidate_id=ANY($2::uuid[])",[kind,ids]);
  return new Set(rows.map(row=>row.candidate_id));
}
