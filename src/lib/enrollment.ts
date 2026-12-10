import { z } from "zod";
import { careerStages, districts, qualifications, specialties } from "./catalog";
import { audit, database, masterData } from "./db";
import { comparable, createMasterIndex } from "./doctor-import-fields";

const enrollmentSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(180),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address.")),
  mobile: z.string().trim().regex(/^(?:\+91[ -]?)?[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number."),
  careerStage: z.enum(["student", "graduate", "doctor"], { error: "Select your career stage." }),
  qualification: z.enum(qualifications, { error: "Select your qualification." }),
  institution: z.string().trim().min(2, "Enter your medical college or institution.").max(180),
  graduationYear: z.string().regex(/^\d{4}$/, "Enter your actual or expected graduation year."),
  district: z.enum(districts, { error: "Select your preferred district." }),
  specialty: z.union([z.enum(specialties), z.literal("")]),
  registration: z.string().trim().max(80),
  summary: z.string().trim().max(1000),
  availableFrom: z.union([z.iso.date(), z.literal("")]).optional(),
  recruiterConsent: z.literal("on").optional(),
  consent: z.literal("on", { error: "Confirm that Medfolio may review your profile and contact you." }),
});

export async function submitEnrollment(form: FormData) {
  const parsed = enrollmentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0].message;
  const data = parsed.data;
  const year = Number(data.graduationYear);
  const currentYear = new Date().getUTCFullYear();
  if (year < 1950 || year > currentYear + 5 || (data.careerStage !== "student" && year > currentYear)) {
    return "Enter a valid graduation year for your career stage.";
  }

  const db = await database();
  await db.query(`INSERT INTO career_enrollments (
    full_name,email,mobile,career_stage,qualification,institution,graduation_year,preferred_district,specialty,registration_number,career_summary,available_from,recruiter_contact_consent_at
  ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $13 THEN now() END) ON CONFLICT (email) DO NOTHING`, [
    data.fullName, data.email, "+91" + data.mobile.slice(-10), data.careerStage, data.qualification, data.institution,
    year, data.district, data.specialty || null, data.registration || null, data.summary || null, data.availableFrom || null, data.recruiterConsent === "on",
  ]);
  return "";
}

interface Enrollment {
  id: string;
  full_name: string;
  email: string;
  mobile: string;
  career_stage: keyof typeof careerStages;
  qualification: string;
  institution: string;
  graduation_year: number;
  preferred_district: string;
  specialty: string | null;
  registration_number: string | null;
  career_summary: string | null;
  available_from: Date | null;
  recruiter_contact_consent_at: Date | null;
  created_at: Date;
  reviewed_at: Date | null;
}

export async function listEnrollments(directory: "inbox" | "students", offset: number, limit: number) {
  return (await (await database()).query<Enrollment>(`
    SELECT id,full_name,email,mobile,career_stage,qualification,institution,graduation_year,preferred_district,
      specialty,registration_number,career_summary,available_from,recruiter_contact_consent_at,created_at,reviewed_at
    FROM career_enrollments
    WHERE CASE WHEN $3 THEN routed_at IS NOT NULL AND career_stage <> 'doctor' ELSE routed_at IS NULL END
    ORDER BY created_at DESC,id DESC LIMIT $1 OFFSET $2`, [limit, offset, directory === "students"])).rows;
}

export async function reviewAndRouteEnrollment(id: string, reviewerId: string) {
  if (!z.uuid().safeParse(id).success) return "The enrollment could not be found.";
  return (await database()).transaction(async (sql) => {
    const { rows: [record] } = await sql.query<Enrollment>(
      "SELECT * FROM career_enrollments WHERE id=$1 AND routed_at IS NULL FOR UPDATE", [id],
    );
    if (!record) return "";

    let doctorId: string | null = null;
    if (record.career_stage === "doctor") {
      await sql.exec("LOCK TABLE doctors IN SHARE ROW EXCLUSIVE MODE");
      const registrationKey = record.registration_number ? comparable(record.registration_number) || null : null;
      const { rows: matches } = await sql.query(`SELECT id FROM doctors
        WHERE lower(email)=$1 OR mobile=$2 OR ($3::text IS NOT NULL AND registration_key=$3) LIMIT 1`,
        [record.email, record.mobile, registrationKey]);
      if (matches.length) return "A doctor record already matches the email, mobile number or registration number. Check the Doctor directory before routing this enrollment.";

      const masters = createMasterIndex(await masterData(sql));
      const nameKey = comparable(record.full_name.replace(/^dr\.?\s+/i, ""));
      const { rows: [doctor] } = await sql.query<{ id: string }>(`INSERT INTO doctors
        (full_name,name_key,email,mobile,qualification_id,qualification_raw,registration,registration_key,consent,source)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'granted','Self-enrollment') RETURNING id`, [
        record.full_name, nameKey, record.email, record.mobile,
        masters.get("qualification:" + comparable(record.qualification)) ?? null, record.qualification,
        record.registration_number, registrationKey,
      ]);
      doctorId = doctor.id;
      const remarks = [
        "Medical college or institution: " + record.institution,
        "Graduation year: " + record.graduation_year,
        record.specialty && "Specialty of interest: " + record.specialty,
        record.career_summary,
      ].filter(Boolean).join("\n");
      await sql.query(
        "INSERT INTO doctor_career_details(doctor_id,preferred_location,remarks) VALUES ($1,$2,$3)",
        [doctorId, record.preferred_district, remarks],
      );
    }

    await sql.query(`UPDATE career_enrollments SET reviewed_at=COALESCE(reviewed_at,now()),
      reviewed_by=COALESCE(reviewed_by,$2),routed_at=now(),doctor_id=$3 WHERE id=$1`, [id, reviewerId, doctorId]);
    await audit(sql, reviewerId, doctorId ? "enrollment.routed_to_doctors" : "enrollment.routed_to_students", id,
      doctorId ? { doctorId } : {});
    return "";
  });
}
