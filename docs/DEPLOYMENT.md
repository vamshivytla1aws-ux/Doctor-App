# Deployment

## Local Compose

Set `POSTGRES_PASSWORD` and `DATABASE_URL` in a local `.env` file. The database hostname for Compose is `postgres`. Use a URL-encoded password in the connection string. The only host port is the web application on loopback.

```text
docker compose up -d postgres
docker compose build web
docker compose run --rm web npm run db:migrate
docker compose run --rm -e MEDFOLIO_ADMIN_PASSWORD -e MEDFOLIO_TOTP_SECRET web npm run db:admin -- admin@example.com
docker compose up -d web worker
```

The provisioning variables are inherited from your shell. The Docker setup is included for development. This Windows executor did not provide Docker to run it here.

## Hosted installation

Use a test database and environment first. Configure standalone PostgreSQL, run migrations once, enable `MEDFOLIO_REQUIRE_DATABASE=true`, use HTTPS and configure MFA for administrators. Set `DATABASE_URL` and TLS options per the database provider. Run the worker as a long-lived service with the same database. Route readiness checks to `/health`. Restrict database and worker network access, limit inbound requests, keep secrets in the hosting secret store and enable encrypted backups with a tested restore.

An AWS deployment can use private RDS PostgreSQL, separate web and worker services, an HTTPS load balancer, a secrets store and centralized logs. Object storage is reserved for the future document workflow. Hosting, backup restoration and production security are pending verification.
