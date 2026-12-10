ALTER TABLE career_enrollments
  ADD COLUMN routed_at timestamptz,
  ADD COLUMN doctor_id uuid UNIQUE REFERENCES doctors(id) ON DELETE SET NULL;

CREATE INDEX career_enrollments_routing_idx ON career_enrollments
  (created_at DESC, id DESC) WHERE routed_at IS NULL;
