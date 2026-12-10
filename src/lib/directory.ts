import { database, validId } from "./db";

export type Params = Record<string, string | string[] | undefined>;
export const param = (params: Params, name: string) => typeof params[name] === "string" ? params[name] : "";
const clean = (value: string) => value.trim().slice(0, 120);
export function pageFrom(value: string) {
  return /^\d{1,6}$/.test(value) ? Math.max(1, Number(value)) : 1;
}
export function listHref(path: string, parameters: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) if (value !== undefined && value !== "") search.set(key, String(value));
  return search.size ? path + "?" + search : path;
}

export interface DoctorRow {
  id: string; full_name: string; qualification: string | null; specialty: string | null; district: string | null;
  hospital_name: string | null; designation: string | null; city: string | null; locality: string | null; country: string; state: string; experience: string | number | null;
  profile_status: string; verification_status: string; updated_at: Date;
  consent: string; council?: string; registration?: string; mobile?: string; email?: string;
  recruiter_contact_consent_at?: Date | null; available_from?: Date | null;
  source?: string; preferred_location?: string; alternate_mobile?: string; remarks?: string; salary_frequency?: string; current_salary?: string; expected_salary?: string;
}

const doctorFields = `d.id,d.full_name,coalesce(q.name,d.qualification_raw) qualification,
  coalesce(s.name,d.specialty_raw) specialty,coalesce(g.name,d.district_raw) district,
  d.hospital_name,d.designation,d.city,d.locality,d.country,d.state,d.experience,d.profile_status,d.verification_status,d.updated_at,d.consent`;
const doctorJoins = `FROM doctors d LEFT JOIN master_values q ON q.id=d.qualification_id
  LEFT JOIN master_values s ON s.id=d.specialty_id LEFT JOIN master_values g ON g.id=d.district_id`;

export async function doctorList(params: Params, limit = 25) {
  const db = await database();
  const q = clean(param(params,"q"));
  const uuid = (name: string) => validId(param(params,name)) ? param(params,name) : null;
  const district = uuid("district"); const specialty = uuid("specialty"); const qualification = uuid("qualification");
  const sortKey = param(params, "sort");
  const sort = sortKey === "name" ? "d.full_name ASC, d.id" : sortKey === "experience" ? "d.experience DESC NULLS LAST,d.id" : "d.created_at DESC,d.id DESC";
  const conditions = `WHERE d.profile_status<>'archived' AND ($1='' OR strpos(lower(d.full_name),lower($1))>0 OR strpos(lower(coalesce(d.hospital_name,'')),lower($1))>0)
    AND ($2::uuid IS NULL OR d.district_id=$2) AND ($3::uuid IS NULL OR d.specialty_id=$3) AND ($4::uuid IS NULL OR d.qualification_id=$4)`;
  const values = [q, district, specialty, qualification];
  const total = (await db.query<{ total: number }>(`SELECT count(*)::int total FROM doctors d ${conditions}`, values)).rows[0].total;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pageFrom(param(params,"page")),pages);
  const records = (await db.query<DoctorRow>(`SELECT ${doctorFields} ${doctorJoins} ${conditions} ORDER BY ${sort} LIMIT $5 OFFSET $6`,
    [...values, limit, (page-1)*limit])).rows;
  return { records,total,page,pages,q,district,specialty,qualification,sortKey };
}

export async function doctorDetails(id: string, includePrivate: boolean) {
  if (!validId(id)) return null;
  const db = await database();
  const privateFields = ` ,d.council,d.registration,d.mobile,d.email,d.alternate_mobile,d.source,p.preferred_location,p.remarks,p.salary_frequency,p.current_salary,p.expected_salary,e.recruiter_contact_consent_at,e.available_from`;
  return (await db.query<DoctorRow>(`SELECT ${doctorFields} ${includePrivate ? privateFields : ""} ${doctorJoins}
    ${includePrivate ? "LEFT JOIN doctor_career_details p ON p.doctor_id=d.id LEFT JOIN career_enrollments e ON e.doctor_id=d.id" : ""} WHERE d.id=$1`,[id])).rows[0] ?? null;
}

export const hospitalTypes = ["Corporate hospital","Multispeciality hospital","Super-speciality hospital","Government hospital","Teaching hospital","Dental hospital","Dental clinic","Nursing home","Diagnostic centre","Rehabilitation centre","Day-care hospital","Primary healthcare centre","Community healthcare centre","Independent clinic","Telemedicine organization"] as const;
export const employmentTypes = ["Full-time","Part-time","Permanent","Contract","Locum","Visiting consultant","Night duty","On-call","Teleconsultation","Medical faculty","Fellowship","Residency","Hospital administration"] as const;

export interface Hospital {
  id: string; group_id: string; name: string; slug: string; group_name: string; group_slug: string;
  district: string; district_slug: string; city: string; locality: string | null; type: string; address: string | null;
  status: string; verified_at: Date | null; website: string | null; overview: string | null;
}

const publicHospital = "b.status='published' AND h.status='published'";
const hospitalSelect = `b.id,b.name,b.group_id,b.slug,b.city,b.locality,b.type,b.address,b.status,b.verified_at,
  h.name group_name,h.slug group_slug,h.website,h.overview,m.name district,m.slug district_slug`;
const hospitalJoin = "FROM hospital_branches b JOIN hospital_groups h ON h.id=b.group_id JOIN master_values m ON m.id=b.district_id";

export async function listHospitals(params: Params, administrator = false) {
  const db = await database();
  const q = clean(param(params,"q"));
  const district = param(params,"district").slice(0,120);
  const type = param(params,"type").slice(0,100);
  const verified = param(params, "verified") === "yes";
  const values = [q,district,type,verified];
  const conditions = `WHERE ${administrator ? "true" : publicHospital}
    AND ($1='' OR strpos(lower(concat_ws(' ',b.name,h.name,b.city,b.locality)),lower($1))>0)
    AND ($2='' OR m.slug=$2) AND ($3='' OR b.type=$3) AND (NOT $4 OR b.verified_at IS NOT NULL)`;
  const total = (await db.query<{ count: number }>(`SELECT count(*)::int count ${hospitalJoin} ${conditions}`,values)).rows[0].count;
  const pages = Math.max(1,Math.ceil(total/24));
  const page = Math.min(pageFrom(param(params,"page")),pages);
  const records = (await db.query<Hospital>(`SELECT ${hospitalSelect} ${hospitalJoin} ${conditions}
    ORDER BY h.name,b.city,b.name,b.id LIMIT 24 OFFSET $5`,[...values,(page-1)*24])).rows;
  return { records,total,pages,page,q,district,type,verified };
}

export async function hospitalBranch(group: string, branch: string) {
  const db = await database();
  return (await db.query<Hospital>(`SELECT ${hospitalSelect} ${hospitalJoin}
    WHERE ${publicHospital} AND h.slug=$1 AND b.slug=$2`,[group,branch])).rows[0] ?? null;
}

export async function hospitalGroup(group: string) {
  const db = await database();
  return (await db.query<Hospital>(`SELECT ${hospitalSelect} ${hospitalJoin}
    WHERE ${publicHospital} AND h.slug=$1 ORDER BY b.city,b.name`,[group])).rows;
}

export interface Job {
  id: string; slug: string; title: string; employment: string; description: string; minimum_experience: number | null;
  deadline: Date | null; published_at: Date | null; apply_url: string | null; hospital: string; branch: string; branch_id: string;
  district: string; city: string; locality: string | null; specialty: string; qualification: string | null; status: string;
}

const jobSelect = `j.id,j.slug,j.title,j.employment,j.description,j.minimum_experience,j.deadline,j.published_at,j.apply_url,j.status,
    h.name hospital,b.name branch,b.id branch_id,b.city,b.locality,m.name district,s.name specialty,q.name qualification`;
const jobJoin = `FROM jobs j JOIN hospital_branches b ON b.id=j.branch_id JOIN hospital_groups h ON h.id=b.group_id
    JOIN master_values m ON m.id=b.district_id JOIN master_values s ON s.id=j.specialty_id LEFT JOIN master_values q ON q.id=j.qualification_id`;
const publicJob = `j.status='published' AND (j.deadline IS NULL OR j.deadline>=CURRENT_DATE) AND ${publicHospital}`;

export async function jobList(params: Params, administrator = false) {
  const db = await database();
  const q = clean(param(params,"q"));
  const district = param(params,"district").slice(0,120);
  const specialty = param(params,"specialty").slice(0,120);
  const employment = param(params,"employment").slice(0,100);
  const branch = param(params,"branch");
  const values = [q,district,specialty,employment,validId(branch) ? branch : null];
  const conditions = `WHERE ${administrator ? "true" : publicJob}
    AND ($1='' OR strpos(lower(concat_ws(' ',j.title,h.name,s.name)),lower($1))>0)
    AND ($2='' OR m.slug=$2) AND ($3='' OR s.slug=$3) AND ($4='' OR j.employment=$4) AND ($5::uuid IS NULL OR b.id=$5)`;
  const total = (await db.query<{ count: number }>(`SELECT count(*)::int count ${jobJoin} ${conditions}`,values)).rows[0].count;
  const pages = Math.max(1,Math.ceil(total/24));
  const page = Math.min(pageFrom(param(params,"page")),pages);
  const records = (await db.query<Job>(`SELECT ${jobSelect} ${jobJoin} ${conditions} ORDER BY j.published_at DESC NULLS LAST,j.created_at DESC,j.id LIMIT 24 OFFSET $6`,
    [...values,(page-1)*24])).rows;
  return { records,total,pages,page,q,district,specialty,employment };
}

export async function publicJobBySlug(slug: string) {
  const db = await database();
  return (await db.query<Job>(`SELECT ${jobSelect} ${jobJoin} WHERE ${publicJob} AND j.slug=$1`,[slug])).rows[0] ?? null;
}

export function displayDate(value: Date | null) {
  return value ? new Intl.DateTimeFormat("en-IN",{dateStyle:"medium", timeZone:"Asia/Kolkata"}).format(new Date(value)) : "—";
}
