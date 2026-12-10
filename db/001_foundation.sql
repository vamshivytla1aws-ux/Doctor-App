CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('super_admin','admin','data_entry','verification','finance','internal_recruiter')),
  totp_secret text,
  last_totp_step bigint NOT NULL DEFAULT -1,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE login_limits (
  bucket text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id),
  event text NOT NULL,
  subject_id uuid,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_recency ON audit_logs(created_at DESC);

CREATE TABLE master_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('district','qualification','specialty')),
  name text NOT NULL,
  slug text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  UNIQUE(kind,slug)
);

CREATE TABLE hospital_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  website text,
  overview text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  verified_at timestamptz,
  employer_registered boolean NOT NULL DEFAULT false,
  recruitment_partner boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE hospital_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES hospital_groups(id),
  name text NOT NULL,
  slug text NOT NULL,
  type text NOT NULL,
  district_id uuid NOT NULL REFERENCES master_values(id),
  city text NOT NULL,
  locality text,
  address text,
  source text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  verified_at timestamptz,
  UNIQUE(group_id,slug)
);
CREATE INDEX hospital_district ON hospital_branches(district_id);

CREATE TABLE import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES users(id),
  filename text NOT NULL,
  source text NOT NULL,
  purpose text NOT NULL,
  status text NOT NULL DEFAULT 'mapping' CHECK (status IN ('mapping','review','queued','processing','completed','cancelled','rolled_back')),
  mapping jsonb,
  total_rows integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX import_recency ON import_batches(created_at DESC);
CREATE INDEX import_worker ON import_batches(created_at) WHERE status IN ('queued','processing');
CREATE TABLE import_sheets (
  batch_id uuid NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  ordinal integer NOT NULL,
  name text NOT NULL,
  headers jsonb NOT NULL,
  PRIMARY KEY(batch_id,ordinal)
);
CREATE TABLE doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  name_key text NOT NULL,
  mobile text,
  alternate_mobile text,
  email text,
  qualification_id uuid REFERENCES master_values(id),
  qualification_raw text,
  specialty_id uuid REFERENCES master_values(id),
  specialty_raw text,
  super_specialty text,
  experience numeric(4,1) CHECK(experience BETWEEN 0 AND 80),
  council text,
  council_key text,
  registration text,
  registration_key text,
  designation text,
  hospital_name text,
  hospital_branch_id uuid REFERENCES hospital_branches(id),
  country text NOT NULL DEFAULT 'India',
  state text NOT NULL DEFAULT 'Telangana',
  district_id uuid REFERENCES master_values(id),
  district_raw text,
  city text,
  locality text,
  pin text,
  consent text NOT NULL DEFAULT 'unknown' CHECK(consent IN ('unknown','granted','declined','withdrawn')),
  profile_status text NOT NULL DEFAULT 'unclaimed' CHECK(profile_status IN ('unclaimed','claimed','archived')),
  verification_status text NOT NULL DEFAULT 'unreviewed' CHECK(verification_status IN ('unreviewed','verified','rejected')),
  batch_id uuid REFERENCES import_batches(id),
  source text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX doctor_registration ON doctors(council_key,registration_key) WHERE council_key IS NOT NULL AND registration_key IS NOT NULL;
CREATE INDEX doctor_mobile ON doctors(mobile);
CREATE INDEX doctor_email ON doctors(email);
CREATE INDEX doctor_name ON doctors(name_key);
CREATE INDEX doctor_filters ON doctors(district_id, specialty_id, qualification_id);
CREATE INDEX doctor_batch ON doctors(batch_id);
CREATE INDEX doctor_sort ON doctors(created_at DESC, id DESC);
CREATE TABLE doctor_career_details (
  doctor_id uuid PRIMARY KEY REFERENCES doctors(id) ON DELETE CASCADE,
  additional_qualification text,
  employment text,
  preferred_location text,
  current_salary numeric(14,2),
  expected_salary numeric(14,2),
  salary_frequency text,
  notice_period text,
  job_interest text,
  resume_link text,
  remarks text
);
CREATE TABLE import_rows (
  batch_id uuid NOT NULL,
  sheet integer NOT NULL,
  row_number integer NOT NULL,
  original jsonb,
  normalized jsonb,
  status text NOT NULL DEFAULT 'staged' CHECK (status IN ('staged','ready','warning','invalid','duplicate','possible','imported','skipped','failed')),
  issues jsonb NOT NULL DEFAULT '[]',
  decision text CHECK(decision IN ('keep','skip')),
  doctor_id uuid REFERENCES doctors(id) ON DELETE SET NULL,
  PRIMARY KEY(batch_id,sheet,row_number),
  FOREIGN KEY(batch_id,sheet) REFERENCES import_sheets(batch_id,ordinal) ON DELETE CASCADE
);
CREATE INDEX import_row_status ON import_rows(batch_id,sheet,status,row_number);
