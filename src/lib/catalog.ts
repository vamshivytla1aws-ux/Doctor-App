export const districts = [
  "Adilabad", "Bhadradri Kothagudem", "Hanumakonda", "Hyderabad", "Jagtial",
  "Jangaon", "Jayashankar Bhupalpally", "Jogulamba Gadwal", "Kamareddy", "Karimnagar",
  "Khammam", "Kumuram Bheem", "Mahabubabad", "Mahabubnagar", "Mancherial", "Medak",
  "Medchal-Malkajgiri", "Mulugu", "Nagarkurnool", "Nalgonda", "Narayanpet", "Nirmal",
  "Nizamabad", "Peddapalli", "Rajanna Sircilla", "Rangareddy", "Sangareddy", "Siddipet",
  "Suryapet", "Vikarabad", "Wanaparthy", "Warangal", "Yadadri Bhuvanagiri",
] as const;

export const qualifications = ["MBBS", "MD", "MS", "DNB", "DrNB", "DM", "MCh", "Diploma", "BDS", "MDS", "Fellowship"] as const;

export const specialties = [
  "General Medicine", "General Surgery", "Cardiology", "Cardiothoracic Surgery", "Neurology",
  "Neurosurgery", "Orthopaedics", "Paediatrics", "Neonatology", "Obstetrics and Gynaecology",
  "Dermatology", "Radiology", "Anaesthesiology", "Oncology", "Medical Oncology", "Surgical Oncology",
  "Radiation Oncology", "Nephrology", "Urology", "Gastroenterology", "Pulmonology", "Critical Care",
  "Emergency Medicine", "ENT", "Ophthalmology", "Psychiatry", "Pathology", "Endocrinology",
  "Rheumatology", "Infectious Diseases", "Plastic Surgery", "Vascular Surgery", "Family Medicine",
  "Community Medicine", "Dentistry",
] as const;

export const seedAliases: Record<string, string[]> = {
  "Kumuram Bheem": ["Komaram Bheem Asifabad", "Kumuram Bheem Asifabad", "Asifabad"],
  Hanumakonda: ["Hanamkonda", "Hanamkonda District"],
  Rangareddy: ["Ranga Reddy", "R.R. District", "Ranga Reddy District"],
  "Medchal-Malkajgiri": ["Medchal", "Medchal Malkajgiri"],
  Orthopaedics: ["Orthopedics", "Orthopaedic Surgery", "Orthopedic Surgery"],
  Paediatrics: ["Pediatrics"],
  Anaesthesiology: ["Anesthesiology"],
  "Obstetrics and Gynaecology": ["OBGYN", "OB-GYN", "Gynecology", "Gynaecology", "Obstetrics and Gynecology"],
  "General Medicine": ["Internal Medicine"],
  MBBS: ["M.B.B.S."], MD: ["M.D."], MS: ["M.S."], BDS: ["B.D.S."], MDS: ["M.D.S."],
};

export function slug(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const careerStages = {
  student: "Final-year student or intern",
  graduate: "Recent graduate",
  doctor: "Practicing doctor",
} as const;

