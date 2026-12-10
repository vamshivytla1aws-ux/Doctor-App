# Medfolio

Medfolio is a Telangana medical careers platform. This pilot delivers a private doctor-data import and directory, admin-managed hospital branches and vacancies, and a responsive public search experience.

## Start locally

Use Node.js 22 or later. Node.js 24 was used in development.

```text
npm ci
npm run db:migrate
npm run db:admin -- admin@example.com
npm run dev
```

Before creating the account, set a strong one-time provisioning password in `MEDFOLIO_ADMIN_PASSWORD` in your shell. The script requires at least 14 characters. Set `MEDFOLIO_TOTP_SECRET` to a Base32 secret from your authenticator setup if you want to test MFA locally. After provisioning, remove these variables from the shell. Open [localhost:3000](http://127.0.0.1:3000) and choose **Admin sign-in**. If port 3000 is occupied, use `npm run dev -- --port 3191` and open port 3191. No default account or credentials are supplied.

With no `DATABASE_URL`, local development uses a persistent, single-process PostgreSQL engine through PGlite. Its files are under `.medfolio/postgres`. Stop the web server before running standalone commands against the embedded database. After confirming an import, the web process handles the local queue. Reopening a queued batch resumes it after a restart.

## Reset an existing administrator password

Stop the web server first when using the local embedded database. Use the same Medfolio folder and database configuration as your running app. Set `MEDFOLIO_ADMIN_PASSWORD` to a new password of 14–256 characters and run:

```text
npm run db:admin -- admin@example.com --reset-password
```

Use your existing administrator email. A successful reset clears the account's sign-in attempt counter and revokes existing sessions. The global rate limit and the account's MFA settings still apply. Clear the environment variable and restart the server.

## Run against standalone PostgreSQL

Set `DATABASE_URL` to an authorized empty development database, run `npm run db:migrate`, then provision an admin. Run `npm run dev` and `npm run worker` in separate shells with the same database URL. Copy `.env.example` to `.env.local` if useful. See [Deployment](docs/DEPLOYMENT.md) for Compose and hosting notes.

## Employer sourcing portal

Open **Employer Login** on the homepage. Employers register with a work email, verify the address, and choose a password using a single-use email link. In **Admin → Employers**, review company details, approve the organization and assign a plan. Admins can invite additional recruiters, set individual search caps and suspend their access.

Configure `MEDFOLIO_APP_URL`, `MEDFOLIO_MAIL_FROM` and `MEDFOLIO_RESEND_API_KEY` for real verification emails. Use a verified sender and the public HTTPS app URL. For local testing only, set `MEDFOLIO_MAIL_OUTBOX=.medfolio/mail` to write verification links to a private local folder. The outbox is disabled when secure cookies or production database enforcement is enabled.

Candidate sharing is off by default. Self-enrollment records optional recruiter contact permission and an optional available date. After confirming permission, an administrator can enable employer visibility on the individual Doctor or Student directory record. Imported profiles remain private until explicitly enabled. Employers search in the Doctors or Students & Graduates tab and see masked previews. An availability filter only matches candidates with a recorded date.

A completed search consumes one credit even if no profiles match. Sorting, pagination, refreshing and retrying the same submission do not consume additional credits. The first confirmed unlock of a candidate by the organization grants access to the candidate's employer-visible profile and shared contact details within the current plan. Reopening a profile during that plan and saving a shortlist do not consume credits.

In Admin → Employers, open an organization to see allocated, used and remaining credits, the plan expiry and usage by recruiter. Use **Top up credits** to add to the allowances while preserving usage and expiry. **Credit and limit history** lists plan grants, top-ups and recruiter cap changes. Editing a plan updates the current allocation and preserves usage. Starting a new plan closes the old one and starts a fresh allowance. Plans expire at the end of the selected date in India. The pilot uses manual plan activation. Online checkout and invoicing are outside this release.

## Student and doctor self-enrollment

Open **Self-enroll** beside **Admin sign-in**. Final-year students and interns can enter an expected graduation year. Graduates and practicing doctors can submit their career profile with a preferred Telangana district. Medical registration is optional.

Administrators can approve submissions under **Self-enrollments**. Practicing doctors go to **Doctor directory**. Students, interns and recent graduates go to **Student directory**. The submission leaves the pending queue after the move succeeds. A possible duplicate doctor remains pending for review. Self-enrollment does not create a login or publish a profile. A second submission using the same email leaves the original profile in place.

Existing embedded databases apply the enrollment migration on startup. For standalone PostgreSQL, apply migrations before starting the updated app.

## Import a workbook

1. Open **Administration → Import workbook** and download the Excel template.
2. Upload an authorized XLSX or UTF-8 CSV. Enter the source and processing purpose.
3. Choose a worksheet. Check the suggested mappings and map the doctor name.
4. Validate. Review warnings and possible duplicates, then confirm the import.
5. Check **Import history**, download issues, or find records in the doctor directory.

For a multi-sheet workbook, each batch imports one worksheet. Upload the workbook again to import an additional worksheet. See [Excel import guide](docs/EXCEL_IMPORT_GUIDE.md).

## Verify

```text
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

To use a system Chromium browser, set `MEDFOLIO_CHROME_PATH` to its executable. The Windows test suite also supports `MEDFOLIO_BROWSER_PIPE=true` for executors that restrict local TCP connections. Tests use synthetic data. The browser suite creates an isolated embedded database, seeded with a temporary test account, and starts the production build on port 3188.

See [Implementation status](docs/IMPLEMENTATION_STATUS.md) for included capabilities and remaining work.
