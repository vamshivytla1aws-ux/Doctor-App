# Implementation status

## Implemented

- Separate employer sign-in, registration and email verification. Administrators approve organizations, set plans and expiry dates, cap recruiter searches, and manage recruiter access.
- Employer sourcing for profiles explicitly shared by an admin after confirming candidate permission. Search and unlock credits are separate. Admins can top up either allowance and review credit and limit history. Employers search in Doctors and Students & Graduates tabs, with available-date and experience filters where applicable. The shortlist is shared across the employer’s team.

- Public self-enrollment for final-year medical students, interns, graduates and practicing doctors. Administrators can approve submissions and route practicing doctors to the Doctor directory or students, interns and graduates to the Student directory. Routed submissions leave the pending queue.

- Responsive homepage with locally hosted fonts and an original generated editorial image.
- Sign-in, admin TOTP option in development, server authorization and basic audit history.
- Persistent PostgreSQL schema with an embedded local mode and a separate worker for standalone PostgreSQL.
- Doctor XLSX and CSV staging, worksheet selection, suggested and manual mapping, normalization, validation, possible-match review, approval, progress, issue reports, retry, cancellation and rollback of unchanged records.
- Restricted doctor directory with filters, details, professional edits and a permission-gated CSV export.
- Telangana districts, qualification and specialization masters, with editable aliases.
- Public hospital branch and job search backed by the database, and admin draft-to-published workflows.
- Lint, strict TypeScript, integration tests, Playwright workflows, a lockfile, Docker configuration and CI.

## Verification

- Tested an administrator password reset after an account lockout against an isolated embedded database. The reset revoked the old session, rejected the old password and permitted immediate sign-in with the replacement.

- Next.js is pinned to 16.5.0. The production dependency audit no longer lists Next.js. It still reports moderate findings in the ExcelJS dependency chain.
- Lint, strict TypeScript checks, seven unit and integration tests, and the production build passed.
- The employer allowance integration test also passed on a temporary standalone PostgreSQL instance using separate pool connections. It covered concurrent search limits, duplicate top-up retries and organization-wide unlock reuse.
- Five Chromium scenarios passed using synthetic records and a local embedded database. They covered public browsing, private workbook import, publication, enrollment routing, and employer registration, verification, approval, sourcing, credit limits and recruiter suspension. Employer verification was tested with the private local mail outbox.
- A mobile sign-in check injected `fdprocessedid` into the credential fields before React hydrated. The form submitted and displayed the expected invalid-credentials feedback without a hydration warning.
- A persistent embedded database with an existing doctor trigram index was reopened, and doctor enrollment approval and a repeat submission of that approval succeeded without a second doctor record.
- An earlier pilot check confirmed persistence after closing and reopening a file-backed embedded database. Docker and production hosting remain unverified.

## Pending

- Broader standalone PostgreSQL workflow verification and production-volume performance tests, including streaming 100,000-row batches.
- Reusable mapping templates, hospital spreadsheet import, richer duplicate merge, bulk updates and scale-oriented search.
- Doctor accounts, self-service profile editing, profile claims and CV storage. Employer job posting, job applications, interviews and offers.
- Live email delivery, AI-assisted matching, payments and invoicing, advanced analytics and commercial readiness.
- Geographical hierarchy below district level, security assessment, retention automation, production deployment and restore testing.

No live doctor dataset or external credentials are included.
