# API and routes

| Method and path | Access | Result |
| --- | --- | --- |
| GET /health | Public | Database readiness status |
| GET /admin/doctors/import/template | Import | Blank XLSX template |
| GET /admin/doctors/import/[id]/report | Batch owner or approver | CSV of validation and processing issues |
| GET /admin/doctors/export | Export | Filtered professional directory CSV, up to 5,000 rows |

Admin writes use same-origin Next.js server actions and an HTTP-only session cookie. Public pages read published database entities through the directory service. A partner or mobile API is outside this pilot.
