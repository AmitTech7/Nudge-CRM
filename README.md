# Nudge — CRM SaaS for service businesses

Multi-tenant CRM for real-estate agencies, travel agencies, retail & e-commerce,
service providers, and logistics & expeditors.

**Stack:** Next.js 16 (App Router, Turbopack) · Tailwind v4 · shadcn/ui (Base UI) ·
react-hook-form + zod · Supabase Auth · pnpm.

## Run

```bash
cp .env.example .env.local   # fill in Supabase URL + publishable key
pnpm install
pnpm dev        # http://localhost:3000
pnpm build
```

## Structure

```
src/app/(marketing)/        landing page (navbar + footer layout)
src/app/(auth)/             /login, /register (split brand layout)
src/features/marketing/     landing page sections
src/features/auth/          zod schemas, server actions, forms
src/features/organizations/ onboarding, membership queries (requireOrganization)
src/features/contacts|companies/  CRM records: schemas, queries, actions, components
src/lib/auth/auth-service.ts  AuthService (Supabase implementation)
src/lib/site-config.ts      brand, nav, industries, pricing — edit copy here
```

## Auth (Supabase)

- `src/lib/supabase/{server,client,proxy}.ts` — Supabase clients; `src/proxy.ts` refreshes
  the session on every request and redirects signed-out users away from `/dashboard`.
- `src/lib/auth/auth-service.ts` — sign in / sign up / sign out. Sign-up stores
  `full_name`, `business_name`, `industry` in user metadata.
- `src/app/auth/confirm/route.ts` — sign-up confirmation links; `src/app/auth/callback/route.ts` —
  other email links (password reset). Both use `src/lib/auth/exchange-link.ts`.
- **Password reset:** `/forgot-password` → email link → `/auth/callback?next=/reset-password` →
  `/reset-password` (only with a recovery session) → back to `/login`. The forgot form always shows
  the same message, so it never reveals whether an account exists.
- Supabase dashboard → Authentication → URL Configuration:
  - Site URL: `http://localhost:3000` (your live domain in production)
  - Redirect URLs: `http://localhost:3000/auth/confirm`, `http://localhost:3000/auth/callback`
    (and the same two paths on your live domain later)
- **Email sender:** auth emails currently use Supabase's built-in sender. It is for **testing only** —
  strict hourly rate limit and a generic sender address. Switch to custom SMTP before real customers
  sign up (see "Deferred integrations" in `docs/PRODUCT_PLAN.md`).

## Database

Schema changes live in `supabase/migrations/` (versioned SQL, applied in order).

1. Supabase → SQL Editor → paste and run each new file in `supabase/migrations/`, in order:
   - `20261202100000_organizations_members.sql` — organizations, members, onboarding RPC
   - `20261203090000_companies_contacts.sql` — companies, contacts, member directory RPC
   - `20261203120000_contacts_first_last_name.sql` — contacts get first/last name (full_name generated)
   - `20261204090000_unique_email_phone.sql` — email + phone required and unique per workspace (companies, contacts)
   - `20261205090000_org_theme.sql` — workspace theme (preset or custom brand colour), admins only
   - `20261206090000_org_logos.sql` — private `org-logos` storage bucket; each workspace's logo visible only to its members
2. Paste and run the matching test from `supabase/tests/` (`rls_*_test.sql`). Success with no
   error = passed (each runs in a transaction and rolls back; leaves no data).

Multi-tenancy: `organizations` + `members (admin|staff)` with RLS; new users create their
workspace at `/onboarding` (`create_organization` RPC).
