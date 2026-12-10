# Database schema

| Table | Purpose |
| --- | --- |
| users, sessions, login_limits | Admin identity, hashed session tokens and sign-in throttling |
| master_values | Districts, specialties, qualifications and aliases |
| doctors, doctor_career_details | Private doctor profiles and restricted professional preferences |
| import_batches, import_sheets, import_rows | Workbook provenance, mapping, per-row state and reports |
| hospital_groups, hospital_branches | Draft, published and archived public catalog entries |
| jobs | Vacancy drafts and reviewed public openings |
| audit_logs | Administrative events with actor and subject IDs |

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ IMPORT_BATCHES : creates
  IMPORT_BATCHES ||--o{ IMPORT_SHEETS : contains
  IMPORT_SHEETS ||--o{ IMPORT_ROWS : contains
  IMPORT_BATCHES o|--o{ DOCTORS : creates
  DOCTORS ||--o| DOCTOR_CAREER_DETAILS : extends
  HOSPITAL_GROUPS ||--o{ HOSPITAL_BRANCHES : operates
  HOSPITAL_BRANCHES ||--o{ JOBS : hosts
```

Catalog entries are identified by kind and slug. Doctor registration is unique when both council and registration are known. Secondary indexes cover name, contact matches, directory filters, batch lookups and job publication. The pilot uses case-insensitive substring search and bounded pagination. A measured scale review will determine trigram, full-text and geographic indexes.
