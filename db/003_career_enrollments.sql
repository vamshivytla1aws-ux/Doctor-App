CREATE TABLE career_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  mobile text NOT NULL,
  career_stage text NOT NULL CHECK (career_stage IN ('student', 'graduate', 'doctor')),
  qualification text NOT NULL,
  institution text NOT NULL,
  graduation_year integer NOT NULL,
  preferred_district text NOT NULL,
  specialty text,
  registration_number text,
  career_summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES users(id)
);

CREATE INDEX career_enrollments_created_idx ON career_enrollments(created_at DESC, id DESC);
