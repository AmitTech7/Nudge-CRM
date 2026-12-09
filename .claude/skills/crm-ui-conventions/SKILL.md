---
name: crm-ui-conventions
description: UI conventions for Nudge's dashboard — page layout, forms, data tables, kanban boards, empty/loading/error states, toasts and accessibility basics, using Tailwind and shadcn/ui (Base UI). Use when building or changing any dashboard screen, form, list, table, board or dialog.
---

# CRM UI conventions (Nudge)

Tailwind only, shadcn primitives from `@/components/ui`, icons from `lucide-react`. Use theme tokens (`bg-card`, `text-muted-foreground`, `border`, `bg-primary`) so light/dark both work.

**Workspace themes:** each organization picks a brand colour (`src/lib/themes.ts`, applied by `OrgTheme` in the app layout), which overrides `--primary`, `--primary-foreground` and `--ring`. Always use `primary` tokens (`bg-primary`, `text-primary`, `ring-ring`, `bg-primary/10`) for brand accents — never hard-code a brand colour, or it won't follow the workspace theme. Brand voice: simple, friendly, action-oriented ("Add contact", not "Create new contact entity").

## Base UI notes
- `Button` has no `asChild`. For links: `<Link href="…" className={buttonVariants({ variant: "outline" })}>`.
- Triggers that render another component use `render`: `<SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open menu" />}>`.
- Default button height is small (`h-8`); use `className="h-10"` for primary form actions.

## Page layout
- Dashboard shell: left sidebar (nav), top bar (org switcher, search, user menu), content `max-w-6xl` (tables may go full width).
- Every page starts with a **page header**: `h1` title, one-line description, primary action on the right (one primary button per page).
- Spacing: sections `space-y-6`/`space-y-8`; cards `p-4`/`p-6`; page padding `px-4 sm:px-6 py-8`.
- Mobile first: stack columns below `md`; sidebar becomes a `Sheet`.

## Forms
- react-hook-form + zod resolver with `...formBehavior` from `src/lib/forms.ts` (`mode: "onSubmit"`, `reValidateMode: "onChange"`): no errors until the user presses submit (not on blur), then they update live while fixing. The same schema validates in the Server Action.
- Use the `Field` component pattern (`src/features/auth/components/field.tsx`): `Label` + control + error text with `id="<name>-error"`; controls get `aria-invalid` and `aria-describedby`.
- Use `<SubmitButton pending={isSubmitting}>` (`src/components/shared/submit-button.tsx`). **Never disable submit because the form is invalid** — pressing it is how users see what is missing.
- Required fields: `<Field required>` shows a red asterisk (+ "(required)" for screen readers). Drawer forms start with `<RequiredLegend />`.
- Create/edit drawers use `<FormSheet>`: it does **not** close on outside click (`disablePointerDismissal`), only via X, Escape or a successful save — so typed data is never lost by accident.
- Unique fields (e.g. email/phone per workspace) are enforced by DB unique indexes named `<table>_org_<field>_key`; map violations with `dbErrorToResult` so the error shows under the exact field.
- Result feedback with `toast.success` / `toast.error` (sonner). Map server `fieldErrors` back with `setError`.
- Long forms: group with headings; two columns on `sm:` for short fields only.
- Create/edit in a `Sheet` (side panel) for quick records; full page for complex ones.
- Inputs: `h-10`, placeholders as examples ("Priya Sharma"), not instructions.

## Tables (lists)
- **Always use the shared `DataTable`** (`src/components/shared/data-table/`): define `Column<T>[]` (use the helpers in `cells.tsx`), pass `actions`, `empty` and `pagination`. Never hand-write `<Table>` markup for a list.
- Columns: primary identifier first (name, linked to detail), then 3–5 key fields; the **Actions** column (Edit/Delete icon buttons) is last.
- Row actions: a feature wrapper around `EntityActions` (`src/components/shared/actions/`); "Add" buttons wrap `CreateButton`. Destructive actions confirm first.
- Show/hide every control with `permissionsFor(role, resource)` / `can()` from `src/lib/permissions.ts` — never `role === "admin"`. Server Actions check `can()` too.
- Toolbar above: `ListToolbar` (search + filters + clear). **Search, filters and page live in URL search params** so views are shareable and back/forward works.
- **Server-side pagination, 10 rows per page** (`PAGE_SIZE`): queries return `PageResult` via `pageRange` + `toPageResult`; the shared `Pagination` shows "Showing x–y of N" with Previous / pages / Next. A second list on one page uses its own `pageParam`.
- Right-align numbers/money (`MoneyCell`, `formatMoney`); dates via `formatDay`.
- On mobile, hide secondary columns with `hideBelow`.

## Kanban (pipelines)
- One column per stage (from the org's pipeline config, never hard-coded), header shows stage name, count and total value.
- Card: title, contact, value, owner avatar, next follow-up date (red if overdue).
- Drag and drop with an optimistic update, then a Server Action; on failure, revert and toast.
- **Keyboard/a11y alternative:** each card has a "Move to…" menu so stage changes work without dragging.
- Horizontal scroll on small screens with snap; columns `w-72 shrink-0`.

## States
- **Loading:** skeletons shaped like the final content (`animate-pulse rounded bg-muted`), inside `<Suspense>` or `loading.tsx`.
- **Refreshing (required everywhere):** `loading.tsx` only covers the first load. When a section re-fetches on the same page (page 2, filter, tab, search, ‹ ›, or after add / edit / delete / mark done), it must show its skeleton:
  ```tsx
  <PendingRegion>                                   {/* section + its controls */}
    <SectionHeader title="Tasks" action={<AddTaskButton … />} />
    <PendingContent fallback={<TableSkeleton rows={3} />}>
      <TasksTable … />                              {/* pagination, row actions inside */}
    </PendingContent>
  </PendingRegion>
  ```
  - Navigation inside a region: `<PendingLink href=…>`. Mutations: `const run = useRegionAction(); await run(() => action(...))`. URL filters: `usePendingRegion().startTransition`.
  - The content stays mounted (hidden) while pending, so an open edit sheet keeps its values if the server returns field errors.
  - Skeletons: `TableSkeleton`, `TimelineSkeleton`, `CardListSkeleton`, `DetailsSkeleton`, `BoardColumnsSkeleton`, calendar grid skeletons — reuse, or add one the same size as the section.
  - Exception: drag-and-drop / reorder stay optimistic (no skeleton).
- **Empty:** icon in a tinted circle + short title + one sentence + primary action ("No contacts yet — Add your first contact or import a CSV"). Distinguish "nothing yet" from "no results for this filter" (offer "Clear filters").
- **Error:** friendly message, no stack traces, "Try again" button (`error.tsx` calling `retry()` — Next 16 renamed `reset`).
- **Success:** toast; avoid full-page success screens except for flows like "check your inbox".

## Accessibility basics
- Every input has a visible `<Label htmlFor>`; never placeholder-only.
- Icon-only buttons need `aria-label`; decorative icons `aria-hidden`.
- Keep focus rings (`focus-visible:ring`); don't remove outlines.
- Colour is never the only signal (add text/icon for overdue, errors, statuses).
- Text contrast ≥ 4.5:1 — use `text-muted-foreground` only for secondary text.
- Dialogs/sheets trap focus and close on Escape (Base UI handles this — don't override).
- Live updates (checklists, counts) use `aria-live="polite"`.
- One `h1` per page; headings in order.
