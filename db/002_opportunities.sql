CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  branch_id uuid NOT NULL REFERENCES hospital_branches(id),
  title text NOT NULL,
  specialty_id uuid NOT NULL REFERENCES master_values(id),
  qualification_id uuid REFERENCES master_values(id),
  employment text NOT NULL,
  description text NOT NULL,
  minimum_experience integer CHECK (minimum_experience BETWEEN 0 AND 80),
  deadline date,
  source text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','closed')),
  apply_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX jobs_public ON jobs(published_at DESC) WHERE status='published';
CREATE INDEX jobs_discovery ON jobs(specialty_id,branch_id,status);
CREATE INDEX doctor_registration_lookup ON doctors(registration_key) WHERE registration_key IS NOT NULL;
