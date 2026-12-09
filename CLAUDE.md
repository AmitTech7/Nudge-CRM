# Nudge — CRM SaaS for service businesses

@AGENTS.md

## Product
Multi-tenant CRM for real estate, travel, retail & e-commerce, service providers, and logistics & expeditors.
One generic core + a thin industry-template layer (stages, fields, labels, reminders, templates, one small module per sector) — never five separate CRMs.
Every tenant's data is isolated by `organization_id` with Row Level Security.

**Before starting any phase or feature, read [docs/PRODUCT_PLAN.md](docs/PRODUCT_PLAN.md)** — it holds the scope, data model, phases and definition of done.

## Stack & commands
- Next.js 16 (App Router, Turbopack, `cacheComponents`), React 19, TypeScript strict, Tailwind v4, shadcn/ui on Base UI, react-hook-form + zod, Supabase (`@supabase/ssr`).
- Package manager is **pnpm** — never npm/yarn.
- `pnpm dev` · `pnpm build` · `pnpm lint` · `pnpm exec tsc --noEmit`

## Next 16 specifics (differs from older Next)
- Session refresh lives in `src/proxy.ts` (Next 16 renamed middleware → proxy).
- `cacheComponents` is on: anything reading cookies/headers/Supabase must render inside `<Suspense>`. `createClient()` in `src/lib/supabase/server.ts` already calls `connection()`.
- `Button` is Base UI: for links use `<Link className={buttonVariants(...)}>`, not `asChild`.

## Structure
```
src/app/(marketing)  (auth)  (dashboard)   route groups; auth/confirm = email link handler
src/components/ui        shadcn primitives only
src/components/shared    app-wide pieces (logo, theme)
src/features/<domain>/   components/, actions.ts, schemas.ts, queries.ts — one folder per domain
src/lib/supabase/        client.ts (browser) · server.ts (RSC/actions) · proxy.ts (session refresh)
src/types/               database.ts (generated) · index.ts (shared types)
supabase/migrations/     versioned SQL — the only way to change the schema
```

## Coding conventions
- TypeScript strict. **No `any`** — use `unknown` and narrow, or generated `Database` types.
- **Server Components by default.** Add `"use client"` only for state, effects or event handlers; keep client components small and leaf-level.
- Small, reusable components; one component per file; named exports.
- **Tailwind only** — no CSS modules, no inline `style` (except CSS variables). Use design tokens (`bg-primary`, `text-muted-foreground`), not raw colours.
- Validate with zod; share the same schema between the form and the Server Action.
- **Forms (every form, no exceptions):**
  - `useForm({ resolver, ...formBehavior })` from `src/lib/forms.ts` — no errors until submit is pressed, then live while fixing.
  - Submit with `<SubmitButton pending={isSubmitting}>` — never disabled because the form is invalid.
  - Mark required fields with `<Field required>` (red asterisk); drawer forms show `<RequiredLegend />`.
  - Create/edit forms open in `<FormSheet>` — it does not close on outside click (only X / Escape / successful save).
  - Duplicate-value DB errors map to field errors via `dbErrorToResult` (`src/lib/validation.ts`).
- Mutations go through Server Actions returning `ActionResult` (`src/types`). Re-check auth + organization inside every action.
- Handle loading, empty and error states for every data view.
- **Refresh feedback (every screen, no exceptions):** whenever a section fetches new data — paging, filters, tabs, search, ‹ ›, or after add / edit / delete / status changes — that section shows its skeleton until the fresh data is on screen.
  - Wrap each data section *and its controls* in `<PendingRegion>`, and the data part in `<PendingContent fallback={<…Skeleton />}>` (`src/components/shared/pending/`).
  - Same-page navigation uses `<PendingLink>` (not `next/link`); mutations run through `useRegionAction()` (forms: `const result = await run(async () => …)`); URL filters use `usePendingRegion()`.
  - Shared `Pagination`, `OwnerFilter`, `SearchInput`, `EntityActions`, tag links and all list forms already do this — new sections just add the region + skeleton.
  - Only exception: drag-and-drop and reordering stay instant (optimistic).
- **Reuse before you build.** Lists use the shared `DataTable` + `Pagination` (server-side, 10 per page); row actions use `EntityActions`/`CreateButton`; permissions come from `can()`/`permissionsFor()` in `src/lib/permissions.ts`. If a piece of UI appears twice, move it to `src/components/shared`.
- Product copy: simple, friendly, action-oriented.

## Security
- **The Supabase service role key must never be used in client code** or any `NEXT_PUBLIC_*` variable. Server-only, trusted admin tasks only — it bypasses RLS.
- Every table: `organization_id` + RLS enabled + policies in the same migration.
- On the server use `getUser()` / `getClaims()`; never trust `getSession()` for authorization.
- Never read, print or commit `.env*` files (only `.env.example` is allowed). Hooks enforce this.

## Working agreement
1. Work **one phase at a time**, in the order of docs/PRODUCT_PLAN.md §8. Don't start a phase without the user's go-ahead.
2. **Explain the plan before large changes** (new tables, multi-file refactors, new dependencies) and wait for approval.
3. A feature is done only when it meets the plan's Definition of done (§9): real Supabase data, RLS tested with a second organization, loading/empty/error states, types + lint pass.
4. When a feature is done, **tick its checkbox** in docs/PRODUCT_PLAN.md.
5. Deferred integrations in docs/PRODUCT_PLAN.md are built only when I explicitly ask. Do not start them, suggest them, or ask about them unprompted. When I ask, read the steps in the plan, show me a short plan, then do the work and tick the item.

## Git — the user commits, not Claude
- **Never run `git commit`, `git push`, `git merge`, `git rebase`, `git tag`, `git stash`, `git reset` or any other command that changes git history or the remote — unless I explicitly ask for it in that message.**
- Don't offer, suggest or remind me to commit. I commit when I choose.
- A request like "commit this" covers that one commit only; it is not permission for later ones.
- Read-only git is fine: `git status`, `git diff`, `git log`, `git show`.

## Project skills (.claude/skills)
- `supabase-migrations` — writing schema migrations.
- `rls-multitenancy` — organization/members isolation and testing it.
- `nextjs-supabase-patterns` — server vs client, sessions, protected routes, actions, states.
- `crm-ui-conventions` — layout, forms, tables, kanban, empty states, a11y.
- `supabase`, `supabase-postgres-best-practices` — Supabase's official skills for deeper reference.

## Hooks (.claude/settings.json)
- Block `.env*` access and secret commits; ask before destructive commands; lint + type-check each edited file. Details in `.claude/hooks/`.
