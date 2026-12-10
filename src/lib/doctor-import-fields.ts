import { z } from "zod";
import type { MasterValue } from "./db";
import type { SourceCell } from "./workbook";

export const fieldLabels = {
  fullName: "Doctor_Name", mobile: "Mobile_Number", alternate: "Alternate_Mobile", email: "Email",
  qualification: "Qualification", additional: "Additional_Qualification", specialty: "Specialization",
  superSpecialty: "Super_Specialization", experience: "Experience_Years", council: "Medical_Council",
  registration: "Registration_Number", designation: "Current_Designation", hospital: "Current_Hospital",
  employment: "Employment_Type", country: "Country", state: "State", district: "District", city: "City",
  locality: "Locality", pin: "PIN_Code", preferred: "Preferred_Location", currentSalary: "Current_Salary",
  expectedSalary: "Expected_Salary", salaryFrequency: "Salary_Frequency", notice: "Notice_Period",
  interest: "Job_Interest", source: "Data_Source", consent: "Consent_Status", resume: "Resume_Link", remarks: "Remarks",
} as const;

export type Field = keyof typeof fieldLabels;
export type Mapping = Partial<Record<Field, number>>;
const fields = Object.keys(fieldLabels) as Field[];
const aliases: Partial<Record<Field, string[]>> = {
  fullName: ["name", "full name", "doctor", "physician name", "doctor full name"],
  mobile: ["phone", "mobile", "contact no", "contact number", "whatsapp", "phone no", "mobile no"],
  alternate: ["alternate phone", "secondary phone"], email: ["email id", "email address"],
  qualification: ["degree", "qualification name", "primary qualification"], specialty: ["spec", "speciality", "specialty", "department"],
  experience: ["exp", "experience", "years of experience"], registration: ["reg no", "mci number", "registration no"],
  council: ["registration council", "council"], designation: ["designation", "role"], hospital: ["hospital working", "hospital", "employer"],
  district: ["district name"], city: ["town", "city name"], locality: ["area", "neighbourhood"], pin: ["pincode", "postal code", "zip"],
};
export const comparable = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export function suggestMapping(headers: string[]): Mapping {
  const mapping: Mapping = {};
  headers.forEach((header, index) => {
    const key = comparable(header);
    const match = fields.find((field) => mapping[field] === undefined && [fieldLabels[field], ...(aliases[field] ?? [])].some((value) => comparable(value) === key));
    if (match) mapping[match] = index;
  });
  return mapping;
}

export function validateMapping(mapping: Mapping, width: number) {
  const used = new Set<number>();
  for (const [field, column] of Object.entries(mapping)) {
    if (!fields.includes(field as Field) || !Number.isInteger(column) || column < 0 || column >= width || used.has(column))
      throw new Error("Each mapped column must be valid and used only once.");
    used.add(column);
  }
  if (mapping.fullName === undefined) throw new Error("Map one column to Doctor Name.");
}

export interface Issue { field: string; severity: "error" | "warning" | "duplicate"; message: string; value?: string }
export type DoctorData = Record<Field, string | null> & {
  nameKey: string; councilKey: string | null; registrationKey: string | null;
  qualificationId: string | null; specialtyId: string | null; districtId: string | null;
};

function mobile(value: string) {
  const digits = value.replace(/[\s()-]/g, "").replace(/^(?:\+91|0091|91(?=[6-9]\d{9}$)|0(?=[6-9]\d{9}$))/, "");
  return /^[6-9]\d{9}$/.test(digits) ? "+91" + digits : null;
}

function numeric(value: string, ceiling: number, decimals: number) {
  const input = value.trim().replace(/^₹\s*/, "");
  const pattern = new RegExp(`^(?:\\d+|\\d{1,3}(?:,\\d{3})+|\\d{1,2}(?:,\\d{2})*,\\d{3})(?:\\.\\d{1,${decimals}})?$`);
  const number = Number(input.replaceAll(",", ""));
  return pattern.test(input) && number <= ceiling ? String(number) : null;
}

export function createMasterIndex(entries: MasterValue[]) {
  const index = new Map<string, string | null>();
  for (const entry of entries) {
    if (!entry.active) continue;
    for (const name of [entry.name, ...entry.aliases]) {
      const key = entry.kind + ":" + comparable(name);
      if (!index.has(key)) index.set(key, entry.id);
      else if (index.get(key) !== entry.id) index.set(key, null);
    }
  }
  return index;
}

export function normalizeRow(values: SourceCell[], mapping: Mapping, master: ReturnType<typeof createMasterIndex>, fallbackSource: string) {
  const issues: Issue[] = [];
  const data: DoctorData = Object.assign(Object.fromEntries(fields.map((field) => [field, null])) as Record<Field, string | null>, { nameKey: "", councilKey: null, registrationKey: null, qualificationId: null, specialtyId: null, districtId: null });
  const add = (field: Field, message: string, severity: Issue["severity"] = "error") =>
    issues.push({ field: fieldLabels[field], severity, message, value: data[field]?.slice(0, 150) ?? undefined });
  for (const field of fields) {
    const column = mapping[field];
    if (column === undefined) continue;
    const cell = values[column];
    if (!cell) continue;
    if (cell.unusable) add(field, cell.unusable);
    else data[field] = cell.text.normalize("NFKC").replace(/\s+/gu, " ").trim() || null;
  }
  data.nameKey = comparable((data.fullName ?? "").replace(/^dr\.?\s+/i, ""));
  if (data.nameKey.length < 2 || !/\p{L}/u.test(data.nameKey) || (data.fullName?.length ?? 0) > 180)
    add("fullName", "Enter a doctor name between 2 and 180 characters.");
  for (const field of ["mobile", "alternate"] as const) {
    if (data[field]) {
      const converted = mobile(data[field]);
      if (converted) data[field] = converted;
      else add(field, "Enter a valid 10-digit Indian mobile number.");
    }
  }
  if (data.email) {
    if (z.email().max(254).safeParse(data.email).success) data.email = data.email.toLowerCase();
    else add("email", "Enter a valid email address.");
  }
  if (data.pin && !/^[1-9]\d{5}$/.test(data.pin)) add("pin", "Enter a six-digit Indian PIN code.");
  for (const [field, ceiling, decimals] of [["experience", 80, 1], ["currentSalary", 999999999999.99, 2], ["expectedSalary", 999999999999.99, 2]] as const) {
    if (!data[field]) continue;
    const converted = numeric(data[field], ceiling, decimals);
    if (converted === null) add(field, field === "experience" ? "Enter 0–80 years with up to one decimal place." : "Enter a numeric salary with up to two decimal places.");
    else data[field] = converted;
  }
  if (data.salaryFrequency) {
    const salaryUnits: Record<string,string> = { monthly:"monthly", month:"monthly", permonth:"monthly", annual:"annual", annually:"annual", yearly:"annual", year:"annual", perannum:"annual", hourly:"hourly", hour:"hourly", daily:"daily", day:"daily", pershift:"per_shift", shift:"per_shift" };
    const value = salaryUnits[comparable(data.salaryFrequency)];
    if (value) data.salaryFrequency = value;
    else add("salaryFrequency", "Review the salary frequency. The source text is retained.", "warning");
  }
  if (data.resume) {
    try {
      const url = new URL(data.resume);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error();
    } catch { add("resume", "Use an HTTPS link without embedded credentials."); }
  }
  data.qualificationId = null; data.specialtyId = null; data.districtId = null;
  for (const [field, key] of [["qualification", "qualificationId"], ["specialty", "specialtyId"], ["district", "districtId"]] as const) {
    if (!data[field]) continue;
    data[key] = master.get(field + ":" + comparable(data[field])) ?? null;
    if (!data[key]) add(field, "Master value is unrecognized or ambiguous. The source text is retained for review.", "warning");
  }
  if (data.country && !["india", "in"].includes(comparable(data.country))) add("country", "Use India for a Telangana import.");
  if (data.state && !["telangana", "ts", "tg"].includes(comparable(data.state))) add("state", "Use Telangana for this import.");
  data.country = "India"; data.state = "Telangana";
  data.councilKey = data.council ? comparable(data.council) || null : null;
  data.registrationKey = data.registration ? comparable(data.registration) || null : null;
  if (data.registration && (!data.registrationKey || data.registration.length > 100)) add("registration", "Enter an alphanumeric registration identifier up to 100 characters.");
  if (!!data.registrationKey !== !!data.councilKey) add("registration", "Supply both a council and a registration number to enable exact matching.", "warning");
  if (data.consent && !["granted", "declined", "withdrawn", "unknown"].includes(data.consent.toLowerCase()))
    add("consent", "Unrecognized consent was recorded as unknown.", "warning");
  data.consent = ["granted", "declined", "withdrawn"].includes((data.consent ?? "").toLowerCase()) ? data.consent!.toLowerCase() : "unknown";
  data.source ||= fallbackSource;
  return { data, issues };
}
