CREATE TABLE employer_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Hospital','Clinic','Recruitment agency')),
  phone text NOT NULL,
  location text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','suspended')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE employer_recruiters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES employer_organizations(id),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text,
  verified_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  search_limit integer CHECK (search_limit >= 0),
  UNIQUE (organization_id,id)
);

CREATE TABLE employer_tokens (
  recruiter_id uuid PRIMARY KEY REFERENCES employer_recruiters(id),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE employer_sessions (
  token_hash text PRIMARY KEY,
  recruiter_id uuid NOT NULL REFERENCES employer_recruiters(id),
  expires_at timestamptz NOT NULL
);

CREATE TABLE employer_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES employer_organizations(id),
  name text NOT NULL,
  expires_at timestamptz NOT NULL,
  search_limit integer NOT NULL CHECK (search_limit >= 0),
  unlock_limit integer NOT NULL CHECK (unlock_limit >= 0),
  closed_at timestamptz
);
CREATE UNIQUE INDEX employer_open_plan ON employer_plans(organization_id) WHERE closed_at IS NULL;

CREATE TABLE employer_searches (
  id uuid PRIMARY KEY,
  plan_id uuid NOT NULL REFERENCES employer_plans(id),
  recruiter_id uuid NOT NULL REFERENCES employer_recruiters(id),
  criteria jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX employer_search_usage ON employer_searches(plan_id,recruiter_id);

CREATE TABLE employer_candidate_visibility (
  candidate_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('doctor','student')),
  approved_by uuid NOT NULL REFERENCES users(id),
  approved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(kind,candidate_id)
);

CREATE TABLE employer_unlocks (
  plan_id uuid NOT NULL REFERENCES employer_plans(id),
  kind text NOT NULL CHECK (kind IN ('doctor','student')),
  candidate_id uuid NOT NULL,
  recruiter_id uuid NOT NULL REFERENCES employer_recruiters(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(plan_id,kind,candidate_id)
);

CREATE TABLE employer_shortlist (
  organization_id uuid NOT NULL REFERENCES employer_organizations(id),
  kind text NOT NULL CHECK (kind IN ('doctor','student')),
  candidate_id uuid NOT NULL,
  PRIMARY KEY(organization_id,kind,candidate_id)
);

CREATE VIEW employer_candidates AS
SELECT 'doctor'::text AS kind,d.id,d.full_name,d.email,d.mobile,
       COALESCE(q.name,d.qualification_raw) AS qualification,
       COALESCE(s.name,d.specialty_raw,e.specialty) AS specialty,
       COALESCE(g.name,d.district_raw,e.preferred_district) AS district,
       d.experience,'Practicing doctor'::text AS career_stage
FROM employer_candidate_visibility v JOIN doctors d ON d.id=v.candidate_id AND v.kind='doctor'
LEFT JOIN master_values q ON q.id=d.qualification_id
LEFT JOIN master_values s ON s.id=d.specialty_id
LEFT JOIN master_values g ON g.id=d.district_id
LEFT JOIN career_enrollments e ON e.doctor_id=d.id
WHERE d.profile_status <> 'archived' AND d.verification_status <> 'rejected'
  AND d.consent NOT IN ('declined','withdrawn') AND (d.email IS NOT NULL OR d.mobile IS NOT NULL)
UNION ALL
SELECT 'student',e.id,e.full_name,e.email,e.mobile,e.qualification,e.specialty,e.preferred_district,
       NULL::numeric,CASE WHEN e.career_stage='graduate' THEN 'Recent graduate' ELSE 'Final-year student or intern' END
FROM employer_candidate_visibility v JOIN career_enrollments e ON e.id=v.candidate_id AND v.kind='student'
WHERE e.routed_at IS NOT NULL AND e.career_stage <> 'doctor';
