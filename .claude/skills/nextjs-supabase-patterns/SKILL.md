---
name: nextjs-supabase-patterns
description: How Nudge uses Next.js 16 (App Router, cacheComponents) with Supabase — choosing server vs client components, which Supabase client to use, session handling, protected routes, Server Actions, data fetching, and loading/error/empty states. Use when building any page, data fetch, form submission or auth-dependent UI.
---

# Next.js 16 + Supabase patterns (Nudge)

Next 16 differs from older versions — check `node_modules/next/dist/docs/` before using an API you're unsure of.

## Which Supabase client
| Where | Import | Notes |
|---|---|---|
| Server Components, Server Actions, Route Handlers | `createClient` from `@/lib/supabase/server` | `async`; reads cookies; calls `connection()` so it never runs during prerender |
| Client Components (realtime, browser-only) | `createClient` from `@/lib/supabase/client` | Use sparingly — prefer server fetching |
| `src/proxy.ts` | `updateSession` from `@/lib/supabase/proxy` | Only refreshes the session + optimistic redirects |

Never import `@/lib/supabase/server` into a `"use client"` file. Never use the service role key outside trusted server-only code.

## Server vs client components
- Default to **Server Components** for pages, layouts and data display.
- Use `"use client"` only for interactivity (forms, menus, drag and drop, toasts). Push it to the smallest leaf; pass server data down as props.
- Server-only modules (queries, auth helpers) must not be imported by client components.

## Sessions and auth
- On the server, identify the user with `supabase.auth.getUser()` (hits Auth server) or `getClaims()` (verifies JWT). **Never authorize with `getSession()`.**
- `requireUser()` in `src/features/auth/get-current-user.ts` verifies the user and redirects to `/login` — call it in every protected page/layout segment that reads user data.
- `src/proxy.ts` redirects signed-out users away from `/dashboard` and signed-in users away from `/login`/`/register`. This is **optimistic only**; the real check is `requireUser()` + RLS.
- Add new protected route prefixes to `PROTECTED_PREFIXES` in `src/lib/supabase/proxy.ts`.

## cacheComponents rules
- Anything that reads cookies, headers, or calls Supabase is request-time data → wrap the component that does it in `<Suspense fallback={…}>`. Keep the static shell (headers, titles, layout) outside the boundary.
- `useSearchParams()` and `usePathname()` in a client component need a `<Suspense>` parent (on dynamic routes like `/contacts/[id]` the build fails otherwise). See `AppNav` in `src/components/shared/app-nav.tsx`: highlighted nav inside Suspense, plain links as fallback.
- Dynamic `params` / `searchParams` are Promises — `await` them inside the Suspense child, not in the page itself.
- Don't put `cookies()` inside `"use cache"` functions.

```tsx
// src/app/(dashboard)/contacts/page.tsx
export default function ContactsPage() {
  return (
    <>
      <PageHeader title="Contacts" action={<NewContactButton />} />
      <Suspense fallback={<TableSkeleton />}>
        <ContactsTable />
      </Suspense>
    </>
  );
}

async function ContactsTable() {
  await requireUser();
  const contacts = await listContacts(); // src/features/contacts/queries.ts
  if (contacts.length === 0) return <EmptyState … />;
  return <DataTable rows={contacts} />;
}
```

## Data access
- Reads: `src/features/<domain>/queries.ts` — async functions using the server client, returning typed rows (`Database` types). Select only needed columns.
- Writes: `src/features/<domain>/actions.ts` with `"use server"`.
- Handle `{ data, error }` from every Supabase call; never ignore `error`.

## Server Actions
```ts
"use server";
export async function createContact(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = contactSchema.safeParse(input);          // 1. validate (shared zod schema)
  if (!parsed.success)
    return { ok: false, message: "Please fix the highlighted fields.",
             fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();                  // 2. authenticate
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in again." };

  const orgId = await getActiveOrganizationId();          // 3. authorize (server-derived org)
  const { data, error } = await supabase                  // 4. mutate (RLS still applies)
    .from("contacts").insert({ ...parsed.data, organization_id: orgId })
    .select("id").single();
  if (error) return { ok: false, message: "Couldn't save the contact. Try again." };

  revalidatePath("/contacts");                            // 5. refresh affected UI
  return { ok: true, message: "Contact added", data: { id: data.id } };
}
```
- Return `ActionResult` (`src/types`) — never throw for expected failures, never return raw DB rows or error internals.
- Call from client forms with react-hook-form (`handleSubmit` → `await action(values)`), show `toast` on result.
- Use `redirect()` only after all other work; it throws.

## Loading, error, empty states
- `loading.tsx` or a `<Suspense>` skeleton for every data view; skeletons match the final layout.
- `error.tsx` (client component) per route segment with a friendly message + "Try again". **Next 16 passes `{ error, retry }`** (not `reset`).
- `not-found.tsx` + `notFound()` when a record doesn't exist or isn't visible (RLS returns no row).
- Empty states are designed, not blank (see `crm-ui-conventions`).

## Env vars
- `NEXT_PUBLIC_*` are exposed to the browser — only the Supabase URL, publishable key, and site URL belong there.
- Server secrets (service role key) have no `NEXT_PUBLIC_` prefix and are only read in server files.

## Files (Supabase Storage) — private per organization
Reference implementation: workspace logos (`supabase/migrations/20261206090000_org_logos.sql`, `src/features/organizations/components/logo-uploader.tsx`). Reuse it for documents/attachments.
- **Private bucket**, `allowed_mime_types` + `file_size_limit` set on the bucket (no SVG for images).
- Path = `<organization_id>/<file>`; Storage RLS on `storage.objects` uses `private.org_id_from_path(name)` with `is_org_member` (select) / `has_org_role(…,'admin')` (write).
- Upload **from the browser** with `@/lib/supabase/client` (Server Actions cap request bodies at 1 MB), then a Server Action validates the path (must start with the caller's org id) and stores it.
- Display with **signed URLs** created by the user's server client (`createSignedUrl`, ~1 h) and `next/image` with `unoptimized` so private files are never cached by the image optimizer.
- Test isolation with a second organization (see `supabase/tests/org_logos_test.sql`).
- Supabase blocks direct SQL `DELETE` on storage tables (`storage.protect_delete`). In SQL tests, catch that error and check the delete policy's rule (`pg_policies` + the helper function) instead; in app code always delete through the Storage API (`storage.from(bucket).remove([...])`).
