# Nudge CRM

A multi-tenant CRM for service businesses: real estate, travel, retail and e-commerce, service providers, and logistics.

Nudge keeps clients, deals, follow-ups, bookings, quotes and payments in one workspace. Each business gets its own organization, and PostgreSQL Row Level Security (RLS) keeps its data separate from every other organization's.

**Status:** in active development. The core CRM works; industry-specific modules are [not built yet](#not-built-yet).

## Contents

[Features](#features) · [Tech stack](#tech-stack) · [Getting started](#getting-started) · [Environment variables](#environment-variables) · [Supabase setup](#supabase-setup) · [Database migrations](#database-migrations) · [Database tests](#database-tests) · [Authentication and organizations](#authentication-and-organizations) · [Commands](#commands) · [Project structure](#project-structure) · [License](#license)

## Features

**Clients and sales**
- Contacts and companies with tags, owners, search, and unique email and phone per workspace
- Deals as a drag-and-drop board or a list, with editable pipeline stages
- Tasks with due, overdue and upcoming views, snooze, and automatic follow-ups when a deal changes stage
- Timeline of notes, calls and meetings, plus automatic entries for events such as stage changes and payments

**Bookings and money**
- Calendar with month, week and list views, and a warning when bookings clash
- Quotes with line items, discounts and tax, and a print / save-as-PDF page
- Payment tracking with balance due and overdue amounts
- Private document storage for contacts, companies and deals (up to 10 MB per file)

**Communication and data**
- Message templates that open WhatsApp or your email app with the client's details filled in
- Public lead form, shared by link or embedded in a website, that creates a contact, deal and follow-up task
- CSV import (contacts and companies) and export (contacts, companies and deals)
- Dashboard with new leads, follow-ups, today's bookings, revenue and pipeline by stage

**Workspace**
- Team invites by link, with admin and staff roles
- Custom fields on contacts, companies and deals
- Renamable labels, for example "Clients" instead of "Contacts"
- Logo, theme colour, currency, and light/dark mode

### Not built yet

- **Industry templates and sector modules.** The industry chosen at sign-up is stored, but every workspace starts with the same pipeline stages and message templates.
- **Payment processing and direct messaging.** Nudge records payments and opens WhatsApp or email. It does not charge cards or send client messages itself.
- **Landing page content.** Pricing and testimonials are placeholders, and some industry benefits describe planned features.

The roadmap is in [docs/PRODUCT_PLAN.md](docs/PRODUCT_PLAN.md).

## Tech stack

| Area | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack, Cache Components), React 19 |
| Language | TypeScript (strict) |
| UI | Tailwind CSS v4, shadcn/ui on Base UI, dnd-kit |
| Forms and validation | react-hook-form, zod |
| Backend | Supabase Auth, PostgreSQL with RLS, and Storage |
| Package manager | pnpm |

## Getting started

### Prerequisites

- Node.js 22 or later
- pnpm 10
- A [Supabase](https://supabase.com) project

### Local setup

```bash
git clone https://github.com/AmitTech7/Nudge-CRM.git
cd Nudge-CRM
pnpm install
cp .env.example .env.local
```

1. Fill in `.env.local` ([Environment variables](#environment-variables)).
2. Set the auth URLs in Supabase ([Supabase setup](#supabase-setup)).
3. Apply the [database migrations](#database-migrations).
4. Run `pnpm dev` and open <http://localhost:3000>.

## Environment variables

[`.env.example`](.env.example) is the template. Git ignores all other `.env*` files.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase publishable key; safe in the browser because RLS controls access |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Base URL for auth emails and shared links; falls back to the request's host |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Not used by the current code. It bypasses RLS, so never expose it to the browser or commit it |

## Supabase setup

1. Create a Supabase project and copy its URL and publishable key into `.env.local`.
2. Under **Authentication → URL Configuration**, set:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** `http://localhost:3000/auth/**`, which covers `/auth/confirm`, `/auth/callback` and `/auth/reset`
3. For a deployment, use your live domain for both settings and for `NEXT_PUBLIC_SITE_URL`.

Supabase's built-in email sender is for testing only: it has a strict rate limit and a generic sender address. Set up custom SMTP before inviting real users.

## Database migrations

The schema lives in [`supabase/migrations`](supabase/migrations): **20 SQL files, applied in filename order**. They create 20 tables, all with RLS enabled, and two private Storage buckets (`org-logos` and `documents`).

Pick one method and keep using it. The CLI does not know about files run by hand in the SQL Editor.

**Supabase CLI**

```bash
pnpm dlx supabase login
pnpm dlx supabase link --project-ref <your-project-ref>
pnpm dlx supabase db push --remote --dry-run   # preview
pnpm dlx supabase db push --remote
```

In current CLI versions, `db push` targets a local database unless you pass `--remote`.

**SQL Editor**

Open **SQL Editor** in the Supabase dashboard, then paste and run each file in order.

<details>
<summary>All 20 migrations</summary>

| # | File | Adds |
|---|---|---|
| 1 | `20261202100000_organizations_members.sql` | Organizations, members, role helpers, onboarding function |
| 2 | `20261203090000_companies_contacts.sql` | Companies, contacts, owner assignment, member directory |
| 3 | `20261203120000_contacts_first_last_name.sql` | First and last names; generated full name |
| 4 | `20261204090000_unique_email_phone.sql` | Required, unique email and phone per workspace |
| 5 | `20261205090000_org_theme.sql` | Workspace theme |
| 6 | `20261206090000_org_logos.sql` | Private logo storage |
| 7 | `20261207090000_pipelines_deals.sql` | Currency, pipelines, stages, deals, default stages |
| 8 | `20261208090000_tasks.sql` | Tasks and automatic follow-ups per stage |
| 9 | `20261209090000_activities.sql` | Timeline with manual and automatic entries |
| 10 | `20261210090000_activities_deal_link.sql` | Links between timeline entries and deals |
| 11 | `20261211090000_bookings.sql` | Bookings and their timeline events |
| 12 | `20261212090000_quotes_payments.sql` | Quotes, line items, payments, balance due date |
| 13 | `20261213090000_documents.sql` | Document records and private file storage |
| 14 | `20261214090000_message_templates.sql` | Message templates and WhatsApp country code |
| 15 | `20261215090000_lead_form.sql` | Public lead form with rate limits |
| 16 | `20261216090000_csv_import.sql` | CSV import functions |
| 17 | `20261217090000_dashboard.sql` | Dashboard summary function |
| 18 | `20261218090000_custom_fields.sql` | Custom fields with type checks |
| 19 | `20261219090000_team_invites.sql` | Invite links, role changes, member removal |
| 20 | `20261220090000_org_labels.sql` | Renamable labels |

</details>

## Database tests

[`supabase/tests`](supabase/tests) has 19 SQL scripts covering tenant isolation, role permissions and database rules. After applying the migrations, run a script in the SQL Editor. It raises an error starting with `FAIL` if a check fails. Each script runs in a transaction and rolls back, but use a development project rather than one with real data.

There are no automated UI or end-to-end tests yet.

## Authentication and organizations

- **Sign-up:** a user registers, confirms their email, and creates a workspace at `/onboarding`. They become its admin.
- **Invites:** an admin creates a link in **Settings → Team**. It is valid for 7 days, works once, and only for the invited email address.
- **Password reset:** `/forgot-password` → email link → `/auth/reset` → `/reset-password`. The form shows the same message whether or not the account exists.
- **Sessions:** [`src/proxy.ts`](src/proxy.ts) refreshes the session and redirects signed-out users away from protected pages.

A user belongs to one workspace at a time.

| | Admin | Staff |
|---|---|---|
| Contacts, companies, deals, quotes, payments | Full access | View, create, edit |
| Tasks and bookings | Full access | Full access |
| Timeline notes and documents | Full access | Add; edit or delete their own |
| Settings, stages, templates, custom fields | Manage | View and use |
| Team management, CSV import and export | Yes | No |

The interface and Server Actions check these rules through [`src/lib/permissions.ts`](src/lib/permissions.ts), and RLS policies enforce data access in the database.

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the development server |
| `pnpm build` | Create a production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | Run ESLint |
| `pnpm exec tsc --noEmit` | Check types |

## Project structure

```
src/
  app/                 Routes: (marketing) (auth) (dashboard) (print) (public), and auth/ link handlers
  components/ui/       shadcn/ui primitives
  components/shared/   Shared app components
  features/<domain>/   Components, Server Actions, queries and schemas per domain
  lib/                 Supabase clients, auth service, permissions, utilities
  types/               Database and shared types
  proxy.ts             Session refresh and redirects
supabase/
  migrations/          Versioned schema changes
  tests/               SQL tests for RLS and database rules
docs/                  Product plan and app flow
```

For a walkthrough of each screen, see [docs/APP_FLOW.md](docs/APP_FLOW.md).

## License

Released under the [MIT License](LICENSE).
