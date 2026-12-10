ALTER TABLE employer_plans ADD COLUMN revision integer NOT NULL DEFAULT 0;
ALTER TABLE career_enrollments ADD COLUMN available_from date,
  ADD COLUMN recruiter_contact_consent_at timestamptz;

CREATE INDEX audit_employer_subject ON audit_logs(subject_id,created_at DESC)
  WHERE event IN ('employer.plan_updated','employer.credits_added','employer.recruiter_updated');

CREATE OR REPLACE VIEW employer_candidates AS
SELECT 'doctor'::text AS kind,d.id,d.full_name,d.email,d.mobile,
       COALESCE(q.name,d.qualification_raw) AS qualification,
       COALESCE(s.name,d.specialty_raw,e.specialty) AS specialty,
       COALESCE(g.name,d.district_raw,e.preferred_district) AS district,
       d.experience,'Practicing doctor'::text AS career_stage,
       COALESCE(e.preferred_district,
         (SELECT m.name FROM master_values m WHERE m.kind='district' AND m.active
            AND lower(m.name)=lower(trim(cd.preferred_location)) LIMIT 1),
         g.name,d.district_raw) AS preferred_district,
       e.available_from,'doctor'::text AS stage_code,
       e.institution,e.graduation_year,d.designation,cd.notice_period
FROM employer_candidate_visibility v JOIN doctors d ON d.id=v.candidate_id AND v.kind='doctor'
LEFT JOIN master_values q ON q.id=d.qualification_id
LEFT JOIN master_values s ON s.id=d.specialty_id
LEFT JOIN master_values g ON g.id=d.district_id
LEFT JOIN career_enrollments e ON e.doctor_id=d.id
LEFT JOIN doctor_career_details cd ON cd.doctor_id=d.id
WHERE d.profile_status <> 'archived' AND d.verification_status <> 'rejected'
  AND d.consent NOT IN ('declined','withdrawn') AND (d.email IS NOT NULL OR d.mobile IS NOT NULL)
UNION ALL
SELECT 'student',e.id,e.full_name,e.email,e.mobile,e.qualification,e.specialty,e.preferred_district,
       NULL::numeric,CASE WHEN e.career_stage='graduate' THEN 'Recent graduate' ELSE 'Final-year student or intern' END,
       e.preferred_district,e.available_from,e.career_stage,e.institution,e.graduation_year,NULL::text,NULL::text
FROM employer_candidate_visibility v JOIN career_enrollments e ON e.id=v.candidate_id AND v.kind='student'
WHERE e.routed_at IS NOT NULL AND e.career_stage <> 'doctor';
