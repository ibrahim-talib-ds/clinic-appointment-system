# Production Deployment Guide

## Architecture

The production Compose stack contains:
- PostgreSQL 17 on an internal Docker network.
- FastAPI backend running as a non-root user.
- React/Vite production build served by Nginx.
- Nginx proxies /api/ and /health to the backend. The backend and database are not published to the host.

TLS must be terminated by a trusted reverse proxy or load balancer in front of the frontend service. Do not expose the HTTP port directly to the public internet without HTTPS.

## Prepare environment

1. Copy `.env.production.example` to `.env`.
2. Generate strong independent values:
   - Database password: `python3 -c "import secrets; print(secrets.token_urlsafe(32))"`
   - JWT secret: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`
3. Set the actual public HTTPS origin in `CORS_ORIGINS`.
4. Keep the file private and outside version control. Never reuse development credentials.

The database password is URL-safe because it is included in the SQLAlchemy connection URL.

## Build and start

```bash
docker compose -f docker-compose.prod.yml config
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f backend
```

The website is available on the configured frontend port (default 8080). Put HTTPS in front of it using a real domain and certificate.

## First administrator account

The demo seed intentionally does not create a login account or publish a default password. After the database and backend are healthy, create the first administrator interactively:

```bash
docker compose -f docker-compose.prod.yml exec backend python -m app.bootstrap_admin
```

Enter the administrator's full name, email, optional phone number, and a unique password when prompted. Password input is hidden. The command uses scrypt hashing, requires 12–128 characters, serializes concurrent attempts, and refuses to create another administrator if one already exists. Do not put administrator credentials in shell history, source files, or the environment template.

## Database migrations

A new database volume runs the SQL files in database/ in filename order. Existing database volumes do not rerun initialization scripts.

Back up first, then apply each pending migration explicitly:

```bash
docker compose -f docker-compose.prod.yml exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/004_audit_actor.sql
docker compose -f docker-compose.prod.yml exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/005_notifications.sql
docker compose -f docker-compose.prod.yml exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/006_user_profile.sql
docker compose -f docker-compose.prod.yml exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/007_profile_photos.sql
docker compose -f docker-compose.prod.yml exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < database/008_communications.sql
```

Do not delete the database volume to apply migrations.

## Backup and restore

Create a compressed logical backup:

```bash
umask 077
docker compose -f docker-compose.prod.yml exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > carepoint-backup.dump
```

Verify the archive:

```bash
pg_restore --list carepoint-backup.dump
```

Restore only into a new or deliberately prepared database after checking the target:

```bash
pg_restore --no-owner --no-acl --dbname="$RESTORE_DATABASE_URL" carepoint-backup.dump
```

Perform a restore drill in staging before relying on backups. Store encrypted copies away from the application host and define retention periods.

## Patient–doctor calling configuration

Voice and video calls use WebRTC. Set `TURN_URLS`, `TURN_USERNAME`, and `TURN_CREDENTIAL` in the protected production `.env` file using credentials from a trusted TURN provider. Keep these credentials private. STUN-only mode is available as a fallback but cannot traverse every NAT/firewall. The Nginx API proxy supports WebSocket upgrades for live signaling and the backend runs one worker because the current WebSocket connection hub is process-local. If you scale to multiple workers or replicas, introduce shared pub/sub (for example Redis) before scaling.

Doctor roster entries must have linked doctor user accounts before those doctors can use the communication center. An administrator can create these under **User Accounts**, selecting role `doctor` and the matching doctor record.

## Operational checks

- Monitor container health and application logs.
- Keep PostgreSQL and base images patched.
- Restrict host firewall access to HTTPS only.
- Rotate database and JWT secrets using a planned maintenance procedure.
- Monitor disk space and backup completion.
- Keep patient data out of logs and demo datasets.
- Do not use real patient records until a full privacy, security, clinical, and regulatory review is complete.

## Current limitations

This Compose deployment is a production-oriented starting point, not a complete regulated healthcare deployment. It still needs a real TLS ingress, external secret management, rate limiting, monitoring/alerting, tested restore automation, a secure browser session design, and operational security review.
