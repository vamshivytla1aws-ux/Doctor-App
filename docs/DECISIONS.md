# Decisions

- Use a modular Next.js application, raw parameterized PostgreSQL queries and versioned SQL migrations. The local PostgreSQL engine runs without a separately installed service.
- Use a PostgreSQL-backed worker queue rather than requiring Redis for the pilot.
- Treat an exact council and registration match as a duplicate. Require an explicit decision for similar records. Keep automatic overwrites out of the import.
- Publish only reviewed hospital branches and vacancies. Populate the public directory with authorized data supplied by the operator.
- Launch with an 8 MB and 10,000-record import limit. Benchmark a streaming parser and the standalone database path before raising that limit.
- Keep the portal integration independent of AASTHIX.
