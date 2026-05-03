# Police fleet rental management

Next.js (App Router, JavaScript) application for managing a police rental vehicle fleet: admins manage vehicles and officers; officers open/close trips with odometer photos and signatures. UI is Hebrew (RTL). Code and filenames are English.

## Requirements

- Node.js 18+
- PostgreSQL 14+ (install locally — see below — or use Docker)

## PostgreSQL without Docker

You can run PostgreSQL as a normal Windows service (no Docker).

### Windows

1. Download the installer from [PostgreSQL Windows downloads](https://www.postgresql.org/download/windows/) (EDB installer is common) and run it.
2. During setup, note the **port** (default **5432**), **superuser** name (often `postgres`), and the **password** you choose.
3. After install, open **SQL Shell (psql)** or **pgAdmin**, connect to the server, and create the app database:

   ```sql
   CREATE DATABASE police_fleet;
   ```

4. In `.env.local`, set `DATABASE_URL` using your user, password, host, port, and database name:

   ```env
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/police_fleet
   ```

   If you created a different PostgreSQL user (not `postgres`), use that username instead of `postgres`.

5. Ensure the PostgreSQL **service** is running: **Services** (`services.msc`) → **postgresql-x64-…** → **Start** if needed.

### macOS

Install with Homebrew (`brew install postgresql@16`), start the service (`brew services start postgresql@16`), then create the database:

```bash
createdb police_fleet
```

Use a URL like `postgresql://YOUR_USER@localhost:5432/police_fleet` (add password if you configured one).

### Linux

Use your distribution’s package (e.g. `apt install postgresql`), then:

```bash
sudo -u postgres createdb police_fleet
```

Point `DATABASE_URL` at `localhost:5432` with the correct user and password.

---

## PostgreSQL with Docker

From the project root, start the database (creates DB `police_fleet` on port `5432`):

```bash
docker compose up -d
```

Wait until the container is healthy (`docker compose ps`), then set in `.env.local`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/police_fleet
```

Stop the database:

```bash
docker compose down
```

Data persists in the Docker volume `police_fleet_pgdata`. To remove the volume and start fresh:

```bash
docker compose down -v
```

### Troubleshooting Docker on Windows

If you see **`500 Internal Server Error`** for `dockerDesktopLinuxEngine` or **`unable to get image 'postgres:...'`**, the Docker daemon is failing—not the compose file. Try in order:

1. **Quit and restart Docker Desktop** (fully exit from the system tray, then start it again). Wait until it says **Engine running**.
2. **Update Docker Desktop** to the latest version (Settings → Software updates).
3. In Docker Desktop: **Settings → General** — ensure **Use the WSL 2 based engine** is enabled if you use WSL2; or try turning **Kubernetes** off if you do not need it (reduces conflicts).
4. In PowerShell, verify the engine responds: `docker info` and `docker version` (both Client and Server should show without errors).
5. **Pull the image manually** to confirm registry access: `docker pull postgres:16-alpine`. If that fails with the same 500 error, the issue is Docker Desktop, not this project.
6. As a last resort: **Reset Docker Desktop** (Settings → Troubleshoot → Reset to factory defaults) — this removes local images/volumes.

If Docker keeps failing, install **PostgreSQL for Windows** locally or use a **hosted Postgres** URL in `DATABASE_URL` instead.

## Installation

```bash
npm install
```

### Windows PowerShell: “running scripts is disabled”

If `npm` fails with **PSSecurityException** / **npm.ps1 cannot be loaded**, PowerShell’s execution policy is blocking scripts. **Pick one:**

- **Allow scripts for your user** (recommended; run once in PowerShell):

  ```powershell
  Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
  ```

  Then reopen the terminal and run `npm` again.

- **Bypass the script** without changing policy — call the `.cmd` shim:

  ```powershell
  npm.cmd run db:migrate
  ```

  Or use **Command Prompt** (`cmd.exe`) instead of PowerShell; `npm` works there without this policy.

Copy environment variables:

```bash
cp .env.example .env.local
```

Edit `.env.local` and set `DATABASE_URL`, `NEXTAUTH_SECRET`, and optional `ADMIN_SEED_*` values.

## Database (Drizzle ORM)

Generate migrations after schema changes:

```bash
npm run db:generate
```

Apply migrations (requires `DATABASE_URL`):

```bash
npm run db:migrate
```

For local development you may use `npm run db:push` to sync the schema without migration files (not recommended for production).

## Seed (admin user)

After migrations, create the first admin:

```bash
npm run db:seed
```

Uses `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` from `.env.local`, or defaults documented in `.env.example`.

## Running locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use **התחברות מנהל** with the seeded admin credentials.

## Building for production

```bash
npm run build
npm start
```

Set `NEXTAUTH_URL` to your public URL. Run `npm run db:migrate` on deploy before starting the app. Ensure `DATABASE_URL` and `NEXTAUTH_SECRET` are set in the hosting environment.

## Tests

```bash
npm test
```

Runs Vitest on pure business logic (e.g. trip rules).

## Project notes

- **Uploads:** files are stored under `public/uploads` by default; configure `UPLOAD_DIR` / `PUBLIC_UPLOAD_URL` for other layouts or future S3-style adapters in `lib/services/storage.js`.
- **PDF:** travel certificates are generated at `GET /api/reports/travel-certificate` with `vehicleId` and/or `officerId` query params (admin only).
- **Auth:** NextAuth.js with credentials and JWT sessions; no ORM adapter for users.
