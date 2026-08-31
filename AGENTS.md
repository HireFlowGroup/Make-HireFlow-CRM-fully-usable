# AGENTS.md

## Cursor Cloud specific instructions

HireFlow AI is a single Next.js 15 (App Router, Turbopack) + Supabase + TypeScript app. UI is mostly in Dutch. Standard scripts live in `package.json` (`dev`, `build`, `start`, `lint`, `test`, `typecheck`, `format`). Env vars are validated fail-fast in `src/platform/config/env.schema.ts`; the app will not boot without `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### Services

- Next.js dev server (`npm run dev`, port 3000) — the whole product (UI + API route handlers). This is the primary service.
- Supabase local stack (Postgres/Auth/Storage/Studio, ports 54321–54324) — required. Runs in Docker via the Supabase CLI. Both Docker and the Supabase CLI are preinstalled in the VM image.

### Starting the backend (not done by the update script)

The update script only refreshes `npm` deps. Docker + Supabase are services and must be started manually each session (they are not auto-started):

1. Start the Docker daemon (no systemd in this VM): run `sudo dockerd` in a background/tmux session, then `sudo chmod 666 /var/run/docker.sock` so the `ubuntu` user can talk to Docker in the current shell.
2. `supabase start` (run from repo root) to bring up the local stack. It prints the API URL and keys.
3. Ensure `.env.local` exists at repo root (it is git-ignored). For the local stack use:
   - `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY from `supabase status`>`
   - `SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY from `supabase status`>`
   - `NEXT_PUBLIC_APP_URL=http://localhost:3000`
   The demo/local keys are deterministic, so an existing `.env.local` keeps working across restarts as long as you reuse the same stack.

### Applying migrations (known from-scratch ordering bug)

`supabase/migrations` were written to upgrade a pre-existing legacy ("Make-HireFlow") database, so a clean from-scratch apply fails: `20250803170000_companies_align_tenant.sql` and `20250803171000_companies_backfill_organization.sql` reference `companies.owner_id` / `companies.user_id` / `companies.sector`, but `owner_id` is only added later (`20250803220000_hiring_intelligence_platform.sql`) and `user_id` / `sector` never exist in the fresh schema. Those statements are backfill UPDATEs that are no-ops on an empty DB. To provision a fresh local DB:

1. `supabase migration up` — applies the first migrations, then errors on `companies_align_tenant` (`column c.owner_id does not exist`).
2. Add the missing legacy columns (empty table, so this is a harmless no-op shim). Container name is `supabase_db_<something>` (find it with `docker ps`; it has been `supabase_db_tmp`):
   `docker exec -i <db_container> psql -U postgres -d postgres -c "alter table public.companies add column if not exists owner_id uuid, add column if not exists user_id uuid, add column if not exists sector text;"`
3. `supabase migration up` again — applies the remaining migrations cleanly (ends at 31 public tables).

Do not "fix" the migrations here unless that is the actual task; treat this as an environment provisioning caveat.

### No signup UI — provision users directly

The app only has a sign-in form (no self-serve signup/onboarding), and there is no `auth.users` trigger that creates a `profiles`/`organizations` row. RLS keys everything off `public.current_organization_id()` (the signed-in user's `profiles.organization_id`), so a usable account needs an org + a profile. To create a test account against the local stack:

1. Create the auth user via the admin API (email confirmations are disabled in `supabase/config.toml`):
   `curl -X POST http://127.0.0.1:54321/auth/v1/admin/users -H "apikey: <SERVICE_ROLE_KEY>" -H "Authorization: Bearer <SERVICE_ROLE_KEY>" -H "Content-Type: application/json" -d '{"email":"recruiter@hireflow.test","password":"HireFlow123!","email_confirm":true}'`
2. Insert an `organizations` row and a `profiles` row (`profiles.id` = the new user's id, `profiles.organization_id` = the org id, `role` = `owner`).
3. Seed at least one `companies` row for that org — companies can otherwise only be created through the AI "Company Finder" (needs `OPENAI_API_KEY` + a web-search provider key), and the vacancy form needs an existing company to select.

### Build gotcha

`npm run build` (`next build --turbopack`) writes to `.next`, which the dev server also uses. Running a build while `npm run dev` is live causes spurious `Cannot find module for page: ...` prerender errors. Stop the dev server (or use a clean `.next`) before building. A clean, isolated `npm run build` succeeds.

### Optional integrations

`OPENAI_API_KEY` (AI assistant, company analysis, outreach) and web-search/crawl provider keys (Tavily, Brave/`WEB_SEARCH_API_KEY`, SerpAPI, Google CSE, Bing, Firecrawl) are all optional — the core CRM (auth, companies, contacts, vacancies, candidates, tasks, pipeline) runs without them; only the AI/lead-discovery features degrade to fallbacks.
