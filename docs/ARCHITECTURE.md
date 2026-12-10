# Architecture

One Next.js TypeScript application serves public routes and protected admin routes. Domain operations use parameterized SQL and ordered database migrations. The web app and worker connect to the same PostgreSQL database. The embedded PostgreSQL engine supports single-process development with persisted data.

The upload action validates the container and parses a bounded workbook with ExcelJS or fast-csv. It stages worksheet rows in PostgreSQL, followed by a separate mapping and review transaction. Confirmation queues the batch. Each worker transaction locks one batch and processes at most 50 rows. A registration uniqueness constraint and a recheck during writes protect repeated and concurrent imports. Credentials, sessions, doctor data and audit events are excluded from public queries.

```mermaid
flowchart LR
  A["Admin upload"] --> B["Staged worksheets"]
  B --> C["Mapping and validation"]
  C --> D["Duplicate review"]
  D --> E["Confirmed queue"]
  E --> F["Doctor directory"]
```

[Database schema](DATABASE_SCHEMA.md) · [Deployment](DEPLOYMENT.md) · [Implementation status](IMPLEMENTATION_STATUS.md)
