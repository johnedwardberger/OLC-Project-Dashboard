# OLC Project Dashboard

A web app for tracking projects by phase, health and milestones. It replaces a
spreadsheet. The full brief is in [SPEC.md](SPEC.md).

- **Live app:** https://johnedwardberger.github.io/OLC-Project-Dashboard/
- **Built with:** React, TypeScript, Vite and Tailwind CSS, hosted on GitHub Pages.
  Supabase provides the database, logins and file storage.

---

## First-time setup

You only do this once. It takes about 20 minutes.

### 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) and sign up (signing in with GitHub is easiest).
2. Click **New project**. Name it `olc-project-dashboard`, choose the **Free** plan and a
   region near you, and create a **database password**. Save that password in a password manager.
3. Wait about two minutes for the project to start.

### 2. Turn off public sign-up and set the app's address

In the Supabase dashboard:

1. **Authentication → Sign In / Providers:** turn off **Allow new users to sign up**.
   Only the admin creates accounts.
2. **Authentication → URL Configuration:**
   - **Site URL:** `https://johnedwardberger.github.io/OLC-Project-Dashboard/`
   - **Redirect URLs:** add the same address, plus `http://localhost:5173/OLC-Project-Dashboard/`
     if you run the app on your own computer.

   Emailed links (invites, password resets, magic links) only work for addresses listed here.

### 3. Connect GitHub to Supabase

The app reads two public values at build time, and a GitHub Action applies database
changes for you. In GitHub, open the repo, then **Settings → Secrets and variables →
Actions → New repository secret**, and add these five secrets:

| Secret name | Where to find it in Supabase |
| --- | --- |
| `VITE_SUPABASE_URL` | **Project Settings → Data API** (or the **Connect** button): the Project URL, like `https://abcd1234.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | **Project Settings → API Keys**: the **publishable** key (or the legacy **anon** key) |
| `SUPABASE_PROJECT_ID` | The part of the Project URL before `.supabase.co`, like `abcd1234` |
| `SUPABASE_DB_PASSWORD` | The database password you created in step 1 |
| `SUPABASE_ACCESS_TOKEN` | Your Supabase account menu → **Access Tokens** → **Generate new token** |

> **Never** put the `service_role` or **secret** key in GitHub or in the app. It lives only in
> Supabase (Edge Function secrets are set automatically by Supabase).

### 4. Turn on GitHub Pages

In the repo, open **Settings → Pages** and set **Source** to **GitHub Actions**.

### 5. Build the database and the site

In the repo, open **Actions**:

1. Run **Update Supabase (database and functions)** (click it, then **Run workflow**).
   This creates the tables and security rules from `supabase/migrations/`.
2. Run **Deploy app to GitHub Pages**. When it finishes, the app is live.

Both also run on their own every time a change is merged into `main`.

*Without GitHub Actions:* you can instead paste each file in `supabase/migrations/`, oldest
first, into the Supabase **SQL Editor** and click **Run**.

### 6. Create your account and make yourself the admin

1. In Supabase, open **Authentication → Users → Add user → Create new user**. Enter your
   email and a password (at least 10 characters), and tick **Auto Confirm User**.
2. Open the **SQL Editor**, paste the contents of [`supabase/seed_admin.sql`](supabase/seed_admin.sql),
   replace `you@example.com` with your email, and click **Run**. It should answer
   *"your email is now the admin."*
3. Open the app and sign in.

From now on, you create everyone else's logins inside the app under **Admin → Users**.

---

## Recovering the admin role

If the admin's account is lost, run this one line in the Supabase **SQL Editor**, using the
email of the person who should become admin:

```sql
select public.force_admin('new-admin@example.com');
```

It makes that user the admin and turns the previous admin into a regular member. There is
always exactly one admin.

---

## Running it on your own computer (for developers)

Requirements: Node.js 22 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in the URL and publishable/anon key
npm run dev                  # opens http://localhost:5173/OLC-Project-Dashboard/
```

### Checks

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript in strict mode |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run build` | Production build into `dist/` |
| `npm run check:bundle` | Fails if a secret key ended up in `dist/` |
| `npm run test:db` | Database security tests against a throwaway Postgres 16 (set `PGHOST`, `PGPORT`, `PGUSER`) |

All of these run on every pull request.

### Project layout

```
src/app/            routes, layout, route guards
src/components/     shared UI (components/ui holds shadcn-style building blocks)
src/features/       one folder per feature (auth, dashboard, settings, ...)
src/lib/            Supabase client, formatting, permissions
src/styles/         tokens.css: every color and font in one place
supabase/           migrations, Edge Functions, seed_admin.sql
tests/unit/         Vitest tests
tests/db/           SQL security tests
```

### Deploying

Merging into `main` deploys automatically. The site uses a hash-based router
(`/#/projects`), so deep links and page refreshes work on GitHub Pages.
