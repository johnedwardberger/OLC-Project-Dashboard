# OLC Project Dashboard

A web app for tracking projects by phase, health and milestones. It replaces a
spreadsheet. The full brief is in [SPEC.md](SPEC.md).

- **Live app:** https://olc-projectdashboard.github.io/OLC-Project-Dashboard/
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
   - **Site URL:** `https://olc-projectdashboard.github.io/OLC-Project-Dashboard/`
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

## Managing users (Admin page)

Only the admin sees **Admin** in the sidebar.

- **Add user:** enter their name and email, then either **send an invite email** (they choose
  their own password) or **set a temporary password** that you share with them privately.
  They must change a temporary password at first sign-in.
- **Edit:** change someone's name or sign-in email.
- **Send password reset:** emails them a link to choose a new password.
- **Deactivate / Reactivate:** the usual way to remove someone. They're signed out at once and
  can't sign in, but their name stays on everything they did.
- **Delete permanently:** type their name to confirm. Their work stays, shown as "Former user".
- **Transfer admin role:** pick an active user, type their name and your own password. They
  become the admin and you become a member, in one step.
- The **Audit log** at the bottom of the Admin page records every one of these actions.

You can't deactivate, delete or demote yourself; transfer the admin role first.

The admin actions run as Supabase Edge Functions (`supabase/functions/admin-*`), deployed
automatically by the **Update Supabase** workflow. Supabase gives them their secret key
itself; nothing needs to be set. If you later move the app to a different web address, add a
function secret named `APP_ORIGINS` (Supabase → **Edge Functions → Secrets**) listing the
address, for example `https://projects.example.com`, so invite and reset links point there.

**Emails:** Supabase's built-in email sender is limited to a few emails per hour. That's fine
for a small team; for more, connect your own email service under **Authentication → Emails →
SMTP Settings**.

---

## Projects

- **Projects** lists every active project. Sort by any column header, filter by phase, health,
  lead or tag, and change phase, health, lead and dates right in the table. Tick **Show
  archived** to see archived projects.
- **Sectors** nest projects under a mission theme (for example *International Partnerships*).
  Set a project's sector in **New project** or **Edit**; type a new name to start a sector. The
  list is grouped by sector, and sectors start closed: click a sector's heading to open or close it
  (the page remembers which ones you opened, in your browser), or click a sector chip above the
  table to show only that sector, already open. Untick
  **Group by sector** for one flat list. Every sector move is in the project's **Activity**.
- **Import from Excel** understands a sheet laid out like *Main Mission Theme | Initiative*: a row
  that holds only a theme becomes the sector for the initiatives below it, until the next theme.
- A project's page shows its details, milestones and status updates. **Post status update**
  records where the project stands and sets its health; every update keeps the health at that
  moment, which later feeds the health history.
- **Milestones** keep their original date. Use **Change date** to move one and, if you like,
  say why. The table shows how far each milestone has slipped and how many times it moved,
  and the number of moves opens the full date history.
- **Activity** lists who changed what. The database writes it, so it can't be edited.
- **Archive** hides a project without losing anything (with Undo). **Delete** removes the
  project and everything in it for good, after a confirmation.

---

## Tasks and Kanban

- Each project has a **Tasks** tab with a **List** view (group by status, assignee or
  milestone) and a **Board** view. **Kanban** in the sidebar shows every active project's
  tasks on one board, filtered by project, assignee or priority.
- Drag a card to another column to change its status, or up and down to reorder. Keyboard:
  focus a card, press Space, use the arrow keys, then Space again (Escape cancels). Enter opens
  the card.
- Press **N** anywhere (outside a text box) to add a task. On a project's page it goes to that
  project.
- Changes made by others appear on your screen within a second or so, without refreshing.

---

## Dashboard

The home page shows, for active (non-archived) projects:

- **Summary tiles:** active projects, how many are on track, at risk or off track, overdue
  tasks, and milestones due in the next 14 days.
- **Projects**, grouped by sector when projects have sectors. Each sector heading shows one
  colored dot per project and a count such as "1 off track · 2 at risk", so health is visible
  without opening it. Sectors start closed; click a heading to open it (the page remembers which
  ones you opened, in your browser). Each project is one line, worst health first: health dot, name, phase and lead,
  flags for **Stale**, **Slipped**, overdue tasks and high risks, a 12-week **health strip**
  (one block per week, colored by that week's last status update; grey means no update that
  week, and hovering shows the update) and its health. Click the arrow to open its details in
  place: next milestone, target date and latest update. With more than six projects a **Find a
  project** box appears above the list.
- **Needs attention:** projects with no update for 14 days (projects in the last phase,
  "Complete", are skipped), tasks blocked for 7 days or more, and slipped milestones. The same
  count shows on **Dashboard** in the sidebar. Both thresholds live in `app_settings` and will
  be editable in Settings.
- **This week:** tasks and milestones due in the next 7 days, plus anything overdue.
- **Recent activity** across all projects.

---

## Timeline and Calendar

- **Timeline** shows each active project as a bar from its start to its target date, colored
  by health, with a line for today. Zoom by day, week, month or quarter. Open a project's row
  to see its milestones (diamonds) and dated tasks (thin bars).
  - Drag a bar to move both dates, or drag either end to change one. Keyboard: focus a bar and
    use the arrow keys (Shift moves a week). Each move has an Undo.
  - A slipped milestone also shows a hollow diamond at its original date, joined by a dashed
    line. Dragging a milestone asks for an optional reason, which goes into its date history.
- **Calendar** shows task due dates and milestones by month, week or as an agenda (phones start
  on the agenda), each marked with its project's color.
  - Click an empty day, or its **+**, to add a task or milestone on that day. Click an item to
    open it. Drag an item to another day to reschedule it (a task with a start date keeps its
    length).

## Notes and Files

- **Notes** (a project's Notes tab) are rich-text pages: headings, lists, checklists, quotes and
  links. They save on their own a moment after you stop typing, and the status next to the title
  shows Saved, Saving or Not saved (with Try again). Pin a note to keep it at the top. Anyone in
  the workspace can edit any note; the list shows who edited it last.
- **Files** (a project's Files tab): drag files onto the box, or browse. PDF, Office documents,
  images and text files are accepted, up to 50 MB each. Each upload shows its progress and can be
  cancelled. Click a PDF or image to preview it; other files download. Use the **⋯** menu to
  download, rename or delete a file.
- Files are kept in a private storage bucket (`project-files`). Nothing in it is public: every
  preview and download uses a link that expires after 5 minutes. Deleting a project also deletes
  its notes and files.

## Optional tools

Each project can switch on extra tools with the **Tools** button in its header. Each tool adds a
tab. A new project offers **Turn on recommended tools** (Risks and Meetings) on its Overview.
Turning a tool off hides its tab but keeps its data.

- **Risks:** risks (might happen) and issues (already happening), each with likelihood and impact
  from 1 to 5. The score is likelihood × impact: 15 or more is high, 5 to 12 medium, 4 or less
  low. The 5×5 heat map counts items per square; click a square to filter the list. Open risks
  show on the project Overview, and open high risks are flagged on the Dashboard project cards.
- **Decisions:** what was decided, why, who decided and when.
- **Meetings:** dated notes with attendees. Each checklist line in the notes is an action item;
  **Make task** turns it into a task on the project in one click.
- **Contacts:** people for this project. Pick someone from the shared contacts directory, or add
  someone new (and, optionally, to the directory so other projects can use them).
- **Budget:** line items with planned and actual amounts, totals, variance (planned minus actual),
  a planned-vs-actual chart by category and a spending-over-time chart. Each chart can also be
  shown as a table.
- **Checklists:** templates are shared, ordered lists of tasks. **Add to this project** creates
  their tasks in To do; **Save this project's tasks** turns a project's tasks into a new template.
  A "Project kickoff" template is included to start with.

## Tracking

- **Task flow:** the Dashboard and each project's Overview show a chart of tasks opened and
  completed each week over the last 12 weeks, plus how many are open now.
- **Metrics:** any number you want to track over time, such as sign-ups, donors or cost. A metric
  belongs to one project (added on its Overview) or to the whole organization (added on the
  **Metrics** page, reached from the Dashboard). Give it a unit, an optional target and whether
  higher or lower is better, then **Log value** with a date and an optional note. The card shows
  the latest value, the change since the last one, whether the target is met, and a line chart
  with the target as a dashed line. **Pin** a metric to show it in the Dashboard's Key metrics.
- **Alerts:** a project with no status update for the number of days set in Settings (14 by
  default) gets a **Stale** flag on the Projects list and its page. A task Blocked for longer than
  the Settings limit (7 days by default) gets a **Blocked Nd** flag on the board and the list.

## Reports, import and export

- **Weekly status report** (Reports in the sidebar): pick a date range (the last 7 days by
  default). For each active project it shows health and its 12-week history, the latest update,
  milestones completed in the range, milestones due in the next 14 days, slipped milestones, open
  risks and overdue tasks, plus a risk heat map across all projects. **Print / Save as PDF** gives
  a clean letterhead-style document: in the print dialog choose "Save as PDF" as the printer.
- **Import from Excel or CSV:** Projects › **Import from Excel**, a project's Tasks tab ›
  **Import**, or Settings › Import and export.
  1. Drop a `.xlsx` or `.csv` file (up to 10 MB) and pick the sheet.
  2. Match each column to a field (familiar names such as "Owner", "Deadline" or "RAG" are matched
     for you) or choose Ignore.
  3. Check the preview: rows in red are skipped (for example, no name, or a target date before the
     start date); cells in amber are imported with a fallback (an unknown phase becomes the phase
     you pick, an unknown person is left empty, an unreadable date is left blank).
  4. Import. You get a count of rows created and skipped. Importing only adds; it never changes or
     deletes existing data.

  Older `.xls` files need saving as `.xlsx` or `.csv` in Excel first. The file is read in the
  browser; only the imported rows are saved. Sample files are in `tests/fixtures/`.
- **Export CSV:** the Projects list, a project's Tasks tab and the Kanban page each have
  **Export CSV**, which exports what the current filters show. Settings › Import and export
  downloads everything. The column names match the import, so an export can be edited and imported
  again (as new items).

---

## Outlook contacts and meetings (optional)

Once IT has set it up (steps below), two buttons appear:

- **Fill in from Outlook**, in the "Add a contact" form (a project's Contacts tab, and the contacts
  directory in Settings): search people you work with and the company directory by name or email,
  and their name, title, organization, email and phone fill in. Check them and save.
- **Import from Outlook**, on a project's Meetings tab: pick a meeting from your Outlook calendar (two
  weeks back to a month ahead) and it becomes meeting notes with the title, date and attendees.

The first time, a Microsoft sign-in window opens; sign in with your work account. The dashboard
only reads (it never changes your mailbox or calendar), and it reads directly from Microsoft in
your browser: nothing from Outlook is stored unless you save it as a contact or meeting. Each person
signs in with their own work account, so they only see their own calendar and what the directory
already shows them. If your browser blocks the window, allow pop-ups for the site.

### Outlook setup (for an IT admin, about 10 minutes)

You need a Microsoft Entra role that can register apps (Application Developer or higher), and,
for step 5, one that can grant consent (Cloud Application Administrator, Application
Administrator or Global Administrator).

1. Go to the [Microsoft Entra admin center](https://entra.microsoft.com) › **Entra ID** › **App
   registrations** › **New registration**.
2. **Name:** `OLC Project Dashboard`. **Supported account types:** *Accounts in this
   organizational directory only (single tenant)*.
3. **Redirect URI:** choose **Single-page application (SPA)** and enter exactly
   `https://olc-projectdashboard.github.io/OLC-Project-Dashboard/auth-redirect.html`
   (if the site moves to its own domain, add that address too). Click **Register**.
4. Open **API permissions** › **Add a permission** › **Microsoft Graph** › **Delegated
   permissions**, and add these read-only permissions (User.Read is already there):
   - `People.Read`: people the user works with
   - `User.ReadBasic.All`: names and emails in the company directory
   - `Calendars.Read`: the user's own calendar
5. Click **Grant admin consent for (your organization)** and confirm. These permissions don't
   normally need an admin, but many organizations require one anyway, and granting it once saves
   every user a consent prompt.
6. Don't create a client secret: the app signs users in from the browser and has no secret.
7. On the app's **Overview**, copy the **Application (client) ID** and the **Directory (tenant) ID**.

Then the dashboard owner, in GitHub:

8. In the repo, go to **Settings › Secrets and variables › Actions › Variables** (the Variables
   tab, not Secrets) › **New repository variable**, and add `VITE_ENTRA_CLIENT_ID` (the
   client ID) and `VITE_ENTRA_TENANT_ID` (the tenant ID). These ids are not secret.
9. Go to **Actions › Deploy app to GitHub Pages › Run workflow**. When it's green, hard refresh
   the site; the Outlook buttons appear.

To turn it off, delete the two variables and run the deploy again, or disable the app in Entra.

## Getting around faster

- **Search and commands:** press **Ctrl K** (**⌘K** on a Mac) or `/`, or click the search box at
  the top. Type to find projects, tasks, notes and contacts, or an action such as "New project",
  "Post status update" or "Log metric value". Arrow keys move, Enter opens.
- **+ New** (top bar): new task, project, status update or metric value from any page.
- **Keyboard shortcuts:** press `?` for the full list. The main ones: `N` new task, `g` then
  `d` / `p` / `k` / `t` / `c` / `r` / `s` to go to Dashboard, Projects, Kanban, Timeline, Calendar,
  Reports or Settings. Shortcuts are off while you're typing in a field.
- **Undo:** moving a card on the Kanban board shows an Undo button for a few seconds.
- **Sample project:** with no projects yet, the Dashboard and Projects pages offer **Create a sample
  project** ("Sample: Website refresh", tagged `sample`) with milestones, tasks, risks and an update
  to explore. Delete it with the project's **⋯** menu › Delete project when you're done.

## Workspace settings (admin)

Settings › **Workspace** (only the admin sees this tab):

| Setting | What it does |
| --- | --- |
| Workspace name | Shown at the top of printed reports |
| Stale after (days) | A project with no status update for this long is flagged |
| Blocked alert after (days) | A task Blocked for this long is flagged |
| Currency | Three-letter code (USD, EUR, GBP...) used by the Budget tool |
| Largest upload (MB) | Per-file limit for Files, 1 to 50 |
| Phases | The stages projects move through, in order (2 to 12). The last one counts as finished. Renaming a phase moves its projects with it; a phase still in use can't be removed until its projects are moved. |
| Tags | Rename a tag on every project at once, merge two tags by giving one the other's name, or remove it |
| Checklist templates | Saved task lists anyone can add to a project from its Checklists tab |
| Contacts directory | Shared contacts any project can add; edits show on every project that uses them |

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
| `deno check supabase/functions/*/index.ts` | Type check the Edge Functions |
| `npm run e2e` | End-to-end tests in a real browser, desktop and phone sizes, against a fake Supabase (no database needed). First time: `npx playwright install chromium` |

All of these except `npm run e2e` run on every pull request.

### Performance

The app is built to stay quick on ordinary laptops and phones:

- Each page's code loads only when it's opened, and the other main pages are fetched quietly in
  the background once the first one is ready (skipped when the browser asks to save data).
  Hovering a sidebar link starts loading that page early.
- Libraries that rarely change (React, Supabase, UI parts, icons, dates) are in their own files, so
  after a deploy the browser usually only downloads the app's own code again.
- Charts further down a page load when you scroll near them, and chart axes use fixed label
  spacing instead of measuring every label.
- Long task lists and Kanban columns draw the first rows and add more with **Show more**; filters
  and search update without blocking typing.
- Data is cached for two minutes and kept fresh by live updates from Supabase.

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
tests/e2e/          Playwright end-to-end tests
```

### Deploying

Merging into `main` deploys automatically. The site uses a hash-based router
(`/#/projects`), so deep links and page refreshes work on GitHub Pages.
