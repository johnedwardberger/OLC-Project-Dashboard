# Tracker: complete build instructions for Claude Code

> **How to use this file**
> 1. Create an empty GitHub repo (for example `tracker`) and save this file in it as `SPEC.md`.
> 2. Open Claude Code in that repo and paste the kickoff prompt below.
> 3. Review the plan Claude Code sends back, then approve each phase as it finishes.
>
> **Kickoff prompt to paste:**
> ```
> Read SPEC.md in full. It is the complete brief for the app you'll build. Treat it as the source of truth and follow it exactly.
> Before you write any code, reply with: (1) your implementation plan by phase, (2) the folder structure, (3) the database schema you'll create, and (4) any questions or ambiguities.
> Then build one phase at a time from section 13. After each phase, run the checks, summarize what you built, tell me how to try it, and stop until I approve.
> Never put the Supabase service-role key in frontend code or commit it to the repo.
> ```

---

## 1. Vision

Build **Tracker**, a sleek, fast, easy-to-use web app for tracking the progress of projects. It replaces a clunky Excel spreadsheet. It will mostly be used by a small group, at first the owner (John, the admin) and his boss, on laptops and sometimes on phones. Each user has their own login, and the admin manages all users.

**Product principles**
- As easy as Trello on day one, as organized as Linear, and never cluttered like ClickUp.
- Every screen should be usable without instructions. Good defaults come first, and options come second.
- Extra tools are **opt-in per project**, so a simple project stays simple.
- Progress is shown through **phase, health and milestones**, never through a % complete figure.
- The look is polished and quiet, with one accent color (section 11).

**Out of scope (do not build):** % complete calculations, time tracking, task dependencies, recurring tasks, chat, AI features, dark mode, public signup, and email notifications (v1).

## 2. Tech stack and hosting

- **Frontend:** React + TypeScript (strict mode) + Vite + Tailwind CSS. Use shadcn/ui (Radix) for accessible components and lucide-react for icons (1.5 px stroke).
- **Backend:** Supabase, which provides Postgres, Auth, Storage, Realtime and **Edge Functions**. Edge Functions are used for admin actions that need the service-role key.
- **Data fetching:** TanStack Query, with optimistic updates so actions feel instant. Use Supabase Realtime subscriptions to keep query caches up to date.
- **Libraries (confirm current versions before installing):**
  - dnd-kit for Kanban drag and drop
  - TipTap for rich-text notes
  - Recharts for charts
  - a custom SVG timeline, or a maintained Gantt library, for the Timeline
  - FullCalendar, or a lightweight custom month/week grid, for the Calendar
  - cmdk for the command palette
  - SheetJS for Excel/CSV import, installed from the official SheetJS CDN tarball because the npm registry copy is outdated
  - date-fns for dates
  - zod for validation
  - react-hook-form for forms
- **Hosting:** GitHub Pages, deployed by a GitHub Actions workflow on every push to `main`. Use `HashRouter`, or a `404.html` redirect, so deep links and page refreshes work. Set the Vite `base` to the repo name.
- **Config:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are stored in GitHub Actions secrets and a git-ignored `.env.local`, with an `.env.example` committed. The **service-role key lives only in Supabase Edge Function secrets**, never in the frontend, the repo or the Actions build.
- **Migrations:** SQL files in `supabase/migrations/`, applied with the Supabase CLI. Edge Functions live in `supabase/functions/`.

## 3. Users, roles and the admin

### 3.1 Roles
There are two roles:

| Role | Can do |
|---|---|
| **Admin** (exactly one at any time) | Everything a member can do, plus: open the **Admin › Users** page, create users, edit users' names and emails, reset passwords, deactivate and reactivate users, delete users, edit workspace settings (phase names, alert thresholds, currency), and **transfer the admin role** to another user. |
| **Member** | Full read and write access to all projects and their content (projects, tasks, notes, files and tools), plus their own profile and password. A member cannot see the Admin area or change other users. |

The admin is also a normal user of the app. "Admin" is an extra badge shown next to their name.

### 3.2 Unique logins
- Every person signs in with their **own email and password**. A "magic link" (email sign-in link) is also offered. Accounts are never shared.
- **Public signup is disabled** in Supabase Auth. Only the admin can create accounts.
- Passwords are at least 10 characters. Users can change their own password from their profile. "Forgot password" sends a reset email.
- Sessions persist across browser restarts. A user who is deactivated is signed out on their next request.

### 3.3 Admin › Users page
Show this as a table of all users with these columns: name, email, role, status (Active, Invited, Deactivated), last sign-in, and date created. Admin actions:

- **Add user:** enter name and email, then choose one of two options: (a) **Send invite email**, where the user sets their own password, or (b) **Set a temporary password**, which the user must change at first sign-in. The new user starts as a Member.
- **Edit:** change the user's display name and email.
- **Reset password:** send a reset email.
- **Deactivate / Reactivate:** a deactivated user cannot sign in, but their name stays on everything they created. **This is the default way to remove someone.**
- **Delete:** permanent. It requires typing the user's name to confirm. Their content stays, attributed to "Former user".
- The admin cannot deactivate, delete or demote **themselves**. They must transfer the admin role first.

### 3.4 Transfer the admin role
On **Admin › Transfer admin role**:
1. Pick an **active** user from a list.
2. A confirmation screen explains: "*[Name] will become the admin. You will become a regular member and lose access to this page.*"
3. To confirm, the admin **types the new admin's name** and **re-enters their own password**.
4. In **one database transaction**, the new user becomes admin and the old admin becomes a member. The system must never have zero admins or two admins.
5. Both users see a toast message, and the change is written to the audit log. The old admin's UI updates right away, and the Admin menu disappears.

**Recovery:** the README must document a one-line SQL command, run in the Supabase SQL editor, that makes a chosen user the admin. This is for the case where the admin's account is lost.

### 3.5 First-run bootstrap
The README walks John through:
1. Creating the Supabase project.
2. Running the migrations.
3. Creating his own user in the Supabase dashboard.
4. Running a provided `seed_admin.sql` with his email, which makes him the first admin.

After that, everything is managed in the app.

### 3.6 How it's enforced (security)
- The `profiles` table holds `role` (`admin` / `member`) and `status` (`active` / `deactivated`). A partial **unique index** on `role` where `role = 'admin'` guarantees there is never more than one admin.
- **Row Level Security is on for every table and storage bucket.** Signed-in users with an active profile can read and write workspace data. Only the admin can update other users' profiles and the `app_settings` table. Users **cannot change their own `role` or `status`**, which is enforced with column-level protection or a trigger.
- Actions that need the service-role key are **Supabase Edge Functions**: `admin-create-user`, `admin-update-user`, `admin-set-status`, `admin-delete-user`, `admin-reset-password`. Each function **checks on the server that the caller is the active admin** before acting.
- The admin transfer is a `SECURITY DEFINER` Postgres function, `transfer_admin(new_admin uuid)`, or an Edge Function. It re-checks that the caller is the admin and that the target is active, and swaps both roles in one transaction. The password re-check happens on the client with `signInWithPassword` before calling it.
- Deactivating a user also bans them in Supabase Auth, so their existing sessions stop working.
- `admin_audit_log`: actor, action, target_user, details (JSON), created_at. It records every admin action and is shown at the bottom of the Admin page.

## 4. Data model (Supabase / Postgres)

All tables have `id uuid`, `created_at`, `updated_at`, `created_by`, plus an `updated_at` trigger.

| Table | Key fields |
|---|---|
| `profiles` | id (= auth user id), display_name, email, role (`admin` / `member`), status (`active` / `deactivated`), avatar_initials, last_seen_at, must_change_password |
| `admin_audit_log` | actor, action, target_user, details jsonb |
| `app_settings` (single row) | phase_names[], stale_update_days (14), blocked_alert_days (7), currency, workspace_name |
| `projects` | name, description, client, lead (profile), phase, health (`on_track` / `at_risk` / `off_track`), start_date, target_date, tags[], archived, enabled_tools[] |
| `status_updates` | project_id, body, health_at_time, author |
| `milestones` | project_id, name, original_date, date, done, done_at |
| `milestone_changes` | milestone_id, old_date, new_date, reason, changed_by (written by trigger when `date` changes) |
| `tasks` | project_id, title, description, assignee, start_date, due_date, status (`todo` / `doing` / `blocked` / `done`), status_changed_at, priority (`low` / `med` / `high`), sort_order, milestone_id, completed_at |
| `notes` | project_id, title, content (TipTap JSON), pinned |
| `files` | project_id, storage_path, name, size, mime, uploaded_by |
| `risks` | project_id, title, type (`risk` / `issue`), likelihood (1–5), impact (1–5), owner, mitigation, status (`open` / `closed`) |
| `decisions` | project_id, decision, rationale, decided_by, decided_on |
| `meetings` | project_id, date, title, attendees, notes (rich text) |
| `contacts` | project_id (nullable = global), name, role, organization, email, phone, notes |
| `budget_items` | project_id, category, description, planned_amount, actual_amount, date |
| `checklist_templates`, `template_items` | name, ordered task titles |
| `metrics` | project_id (nullable = global), name, unit, target_value, direction (`up` / `down` is good), pinned |
| `metric_values` | metric_id, date, value, note, logged_by |
| `activity` | project_id, actor, action, entity_type, entity_id, summary (written by triggers) |

Storage: a private bucket `project-files`, with paths `project_id/uuid-filename`. Downloads use short-lived signed URLs.

## 5. App layout and navigation

- **Left sidebar (navy, see section 11):** brand mark, then Dashboard, Projects, Kanban, Timeline, Calendar, Reports, then Settings and (for the admin only) Admin. A "Needs attention" count badge sits on Dashboard. On phones it collapses into a drawer.
- **Top bar:** page title, search / command palette (Ctrl/Cmd+K), a "+ New" button (project, task, status update, metric value), and the user menu (Profile, Change password, Sign out).
- Every project, task and view has its own URL, so links can be shared.

## 6. Screens

1. **Dashboard (home)**
   - Greeting and date.
   - **Summary row:** active projects, number on track / at risk / off track, overdue tasks, and milestones due in the next 14 days. These are white tiles where only the number and a small dot carry color.
   - **Project cards:** name, phase, health badge, a 12-week **health history strip**, lead, target date, next milestone, the latest status update with its date, an overdue count, and **Stale / Slipped** flags.
   - **Needs attention:** stale projects, tasks blocked too long, and slipped milestones.
   - **This week:** tasks and milestones due in the next 7 days, plus anything overdue.
   - **Task flow** chart, **pinned KPI** mini-charts, and a **recent activity** feed.
   - Build every block as a self-contained widget component, ready for the later customizable dashboard.
2. **Projects list:** a spreadsheet-like table with sorting, filters (phase, health, lead, tag, archived), inline editing of phase, health, lead and dates, plus "+ New project", "Import from Excel" and "Export CSV".
3. **Project page**
   - **Header:** name, phase, health, dates, lead, tags, a "Post status update" button, and a Tools menu (to turn optional tools on or off), Archive and Delete.
   - **Tabs:**
     - **Overview:** description, status update history with health, the milestones table including slips, and open risks if enabled.
     - **Tasks:** list or board toggle, with grouping and filtering.
     - **Notes**
     - **Files**
     - **Activity**
     - one tab for each enabled optional tool
4. **Kanban board (global):** columns by task status (To do, Doing, Blocked, Done), or grouped by project phase. It has project and assignee filters, drag and drop, and inline card creation. Cards show the title, project, assignee initials, due date and priority.
5. **Timeline (Gantt)**
   - Projects show as bars from start to target date, colored by health. Each can be expanded to show its tasks (bars) and milestones (diamonds).
   - A "today" line, and day / week / month / quarter zoom.
   - Dragging a bar moves its dates and dragging an edge resizes it. Moving a milestone asks for an optional reason.
   - A faint ghost marker shows a milestone's original date if it has slipped.
6. **Calendar:** month, week and agenda views of task due dates and milestones, marked by project. Clicking an empty day adds an item, clicking an item opens it, and items can be dragged to reschedule.
7. **Reports**
   - **Weekly status report** with a date-range picker. It contains, for each active project: health and its history strip, the latest update, milestones completed and upcoming, slipped milestones, open risks, and overdue tasks.
   - It also includes a global **risk heat map**.
   - A clean print stylesheet means "Print / Save as PDF" produces a formal, letterhead-style document.
8. **Settings:** for everyone, profile and password. For the admin only: phase names, tags, stale/blocked thresholds, currency, checklist templates, the global contacts directory, import, and export.
9. **Admin** (admin only): Users, Transfer admin role, and the Audit log (section 3).
10. **Auth screens:** sign in, magic link, forgot / reset password, forced password change at first sign-in, and a "Your account is deactivated" message.

## 7. Optional per-project tools

Each of these can be switched on per project from the Tools menu. They are all off by default, except that a new project offers a "Turn on recommended tools" shortcut, which turns on Risks and Meeting notes.

- **Risks and issues log:** a table with likelihood × impact (1–5 each) and a score, plus owner, mitigation and status. It includes a **5×5 risk heat map**. Each cell shows a count and clicking a cell filters the table. Open high-score risks appear on the Dashboard card.
- **Decision log:** a dated list of decisions with what was decided, why, and who decided.
- **Meeting notes:** dated rich-text notes with attendees. An action-item line can be **turned into a task** in one click.
- **Contacts:** people linked to the project, such as clients, vendors and stakeholders. Each can be picked from the global directory or created on the spot.
- **Budget tracker:** line items with planned vs. actual amounts, totals and variance, and charts: planned vs. actual bars plus a cumulative spend line.
- **Checklists and templates:** apply a saved template to add its tasks to a project, and save a project's tasks as a new template.

## 8. Visual and tracking tools (always on)

Charts use Recharts with the palette from section 11. Every chart has an accessible text or table fallback.

- **Health history:** every status update stores the health at that time. Show it as a 12-week strip of small blocks on project cards, the project Overview and reports. Hovering shows the date and the update text.
- **Milestone slip tracker:** every date change is logged in `milestone_changes`. The milestones table shows original date, current date, days slipped and number of moves. The Timeline shows ghost markers, and Reports has a "Slipped milestones" section.
- **Task flow:** tasks opened vs. completed per week over the last 12 weeks, globally and per project, plus a "currently open" count. It uses counts only.
- **Custom metrics (KPIs):** define a metric (name, unit, target, whether higher or lower is better, and global or per-project). Log values with a date and an optional note. Show a line chart with a target line. Metrics can be pinned to the Dashboard. A value can also be logged from the command palette.
- **Stale-item alerts:** a project with no status update in `stale_update_days` is marked Stale. Tasks that stay `blocked` longer than `blocked_alert_days` are flagged. These feed the "Needs attention" panel and the sidebar badge.

## 9. Cross-cutting features

- **Excel / CSV import** (from the Projects list or Settings):
  1. Upload or drop a .xlsx, .xls or .csv file.
  2. Pick the sheet.
  3. **Map columns** to fields, with auto-matching by header name and an "Ignore" option.
  4. Preview the rows, with problems highlighted, such as bad dates or unknown phase values. Unknown phases fall back to a default you choose.
  5. Import, with a summary of rows created and skipped.

  Tasks can be imported into an existing project the same way. An import never overwrites or deletes existing data.
- **CSV export** of projects and tasks, with the current filters applied.
- **File uploads:** drag and drop, or browse, on the Files tab. Supports PDF, Office documents, images and text, up to 50 MB each (configurable). Shows upload progress, a list with type icons, and preview for PDFs and images. Files can be downloaded, renamed and deleted (with a confirmation).
- **Command palette (Ctrl/Cmd+K):** search projects, tasks, notes and contacts, and run actions such as New project, New task, Post update, Log metric, and go to any view.
- **Quick add:** press `N` anywhere to create a task, with a project picker.
- **Keyboard shortcuts**, with a `?` overlay that lists them.
- **Realtime:** changes from other users appear without a refresh.
- **Activity history** for each project and globally, showing who did what and when.
- **Empty states** that teach: each one has one line of explanation and one clear button. On the first sign-in to an empty workspace, offer to create a deletable **sample project**.
- **Feedback:** toast messages with **Undo** for deletes, moves and archives. Use skeleton loaders, not spinners.
- **Confirmations** only for destructive actions.
- **Accessibility:** WCAG 2.2 AA contrast, full keyboard navigation, visible focus rings (navy, 2 px), labels on every input, and screen-reader text for icon buttons and charts.
- **Responsive:** fully usable down to 375 px wide. Tables scroll horizontally, and Kanban columns scroll sideways.
- **Performance:** interactions feel under 100 ms thanks to optimistic UI. Each route's code is loaded only when needed.

## 10. Content and copy

Use plain, professional wording, for example "Post status update" and "Needs attention". Avoid jokes and emoji. Show dates as "Dec 8, 2026" and in tables as "12/08/26". Use the browser's time zone. Currency comes from Settings.

## 11. Visual design: "Accent wall" (Direction D)

**Look:** sleek and modern with a legacy, almost legal touch. Polished, no frills, and not colorful. Color works like an **accent wall** in a house: it catches the eye without overpowering the room. Reference mockup: Direction D on the design canvas (https://claude.ai/artifact/UPYJc1Ft88q74GMnao6afi).

**Design tokens.** Put these in one file (Tailwind theme plus CSS variables) so they can be changed in one place.

| Token | Value | Use |
|---|---|---|
| `navy` (accent) | `#1E2B45` | Sidebar background, primary buttons, focus rings, active states, chart primary series |
| `navy-hover` | `#2E3D5E` | Active sidebar item, button hover |
| `sidebar-text` | `#C9CFDB` | Sidebar labels |
| `brass` | `#A8874A` | The **only ornament**: a thin hairline under the brand mark, under page titles and on the active tab |
| `page` | `#F7F6F2` | App background (warm paper white) |
| `surface` | `#FFFFFF` | Cards, tables, panels |
| `border` | `#DDD9D0` | 1 px hairlines |
| `ink` | `#1B1F27` | Primary text |
| `muted` | `#5A5F69` | Secondary text |
| `on-track` | `#2E6B45` (tint `#EAF2EC`) | Status text and numbers |
| `at-risk` | `#8A5A0B` (tint `#F6EEDC`) | Status text and numbers |
| `off-track` | `#9A2B2B` (tint `#F6E5E3`) | Status text and numbers |
| strip / chart tones | `#5E9C73`, `#D2A247`, `#B65050`, `#CBD2DE` | Health strips and secondary chart series |

**Typography**
- **Libre Caslon Text** (Google Fonts) for page titles, card titles, section headings and large numbers. Large numbers use the regular weight.
- **Inter** (Google Fonts) for body text, tables, forms and buttons, at 14–15 px.
- Section labels and table headers are 11 px, uppercase, with `.08em` letter-spacing.

**Rules**
- Navy is used in bulk **only** for the sidebar and primary buttons.
- Status is shown with **colored numbers and text plus a small dot**, not colored boxes. Health badges are subtle: tinted text with a hairline outline. Color is never the only signal, so a label is always present.
- Corners have a 4 px radius. There are no gradients and no drop shadows (a hairline border instead). Use an 8 px spacing grid, generous white space, and at most two levels of navigation.
- Icons are lucide, line style, in muted gray.
- The print stylesheet for reports looks like a formal memo: a serif title with a brass rule, page numbers, and the date.
- **Light theme only.** There is no dark mode.

## 12. Project structure (suggested)

```
src/
  app/            routes, layout, providers
  components/     ui (shadcn), shared widgets
  features/       auth, admin, projects, tasks, kanban, timeline, calendar,
                  notes, files, tools/{risks,decisions,meetings,contacts,budget,templates},
                  metrics, reports, import-export, dashboard, search
  lib/            supabase client, query client, date/format utils, permissions
  styles/         tokens.css, print.css
supabase/
  migrations/     schema, RLS, triggers, functions
  functions/      admin-* Edge Functions
  seed_admin.sql
tests/            vitest unit tests, playwright e2e
```

## 13. Build plan

Build in this order. **Stop after each phase** for review. At the end of each phase, run lint, type checks and tests, and deploy.

1. **Foundation:** project setup, design tokens, fonts, layout shell (navy sidebar and top bar), routing, Supabase client, sign in / magic link / reset password, `profiles` with roles, RLS baseline, `seed_admin.sql`, and the GitHub Pages deploy workflow. *Deliverable: a deployed app that requires a login.*
2. **Admin and users:** the Edge Functions, the Admin › Users page (add, edit, reset, deactivate/reactivate, delete), forced first-login password change, admin transfer, audit log, and the role-based UI. *Deliverable: John can create his boss's login and transfer the admin role in a test.*
3. **Projects core:** projects CRUD, the Projects list, the project page Overview, status updates with health, milestones with the slip log, and the activity log.
4. **Tasks and Kanban:** tasks CRUD, the list view, the global and per-project Kanban, quick add, and realtime.
5. **Dashboard:** summary row, project cards, health strip, Needs attention, This week, and recent activity, all as widgets.
6. **Timeline and Calendar.**
7. **Notes and Files.**
8. **Optional tools:** risks with heat map, decisions, meetings with action-item-to-task, contacts, budget with charts, templates, and the Tools toggles.
9. **Tracking:** task flow chart, custom metrics with dashboard pinning, and stale and blocked alerts.
10. **Reports, import and export:** the weekly status report with print CSS, the Excel/CSV import wizard, and CSV export.
11. **Polish:** command palette, shortcuts overlay, empty states, sample project, mobile pass, accessibility audit, performance pass, and README.

**Later (not in v1):** a **customizable dashboard**, where each user chooses, orders and resizes widgets, with the layout saved per user.

## 14. Definition of done

- Every feature in sections 3 and 5–9 works end to end against Supabase, with multiple users signed in at once and changes appearing live.
- **Security tests (required):**
  - An anonymous user and a deactivated user are blocked from every table and from the bucket.
  - A member cannot call any admin Edge Function, cannot change their own role or status, and cannot see the Admin routes.
  - Exactly one admin exists after a transfer, and a transfer by a non-admin fails.
  - The admin cannot deactivate or delete themselves.
  - The service-role key does not appear anywhere in the built frontend bundle.
- **Quality:**
  - `npm run build` passes and TypeScript strict mode reports no errors. ESLint is clean.
  - Vitest covers import mapping and validation, date and slip logic, stale detection, and permission helpers.
  - **Playwright end-to-end tests:**
    - The admin signs in, creates a member, the member signs in and changes their password, and the admin transfers the admin role to that member.
    - Create a project, add a task, drag it on the Kanban board, and post a status update.
    - Upload a file.
    - Import a sample .xlsx file.
- The app deploys to GitHub Pages from `main`, and deep links and page refreshes work.
- It works in current Chrome, Edge, Safari and Firefox, and at 375 px wide.
- It meets the design in section 11, checked against the Direction D mockup.
- **The README covers:**
  - local setup
  - creating the Supabase project and turning off public signup
  - running migrations
  - deploying the Edge Functions and setting their secrets
  - setting the GitHub secrets
  - bootstrapping the first admin
  - recovering the admin role with SQL
  - deploying the app
