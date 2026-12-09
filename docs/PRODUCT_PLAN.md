# Nudge — Product Plan

> One CRM for every client, booking and follow-up.
> Built for service businesses — pick your industry and Nudge sets up the right pipelines, fields and reminders.

## 1. Tech stack

- Frontend: Next.js (App Router), TypeScript, Tailwind CSS
- Backend: Supabase (Postgres, Auth, Storage, Edge Functions, Realtime, Cron)
- Security: Row Level Security on every table, multi-tenant by `organization_id`
- Already built: landing page, register, login, basic dashboard shell

## 2. Target sectors

1. Real Estate Agencies
2. Travel Agencies
3. Retail & E-commerce
4. Service Providers
5. Logistics & Expeditors

## 3. Core idea

One generic core plus a thin industry template layer. Do not build five CRMs.
An industry template changes only: pipeline stages, custom fields, labels (terminology), reminder rules, message templates, and one small sector module.

Shared workflow for all sectors:

Capture → Qualify → Quote → Book/Commit → Deliver → Collect payment → Follow up and repeat

## 4. Industry templates

| Sector | Pipeline stages | Key fields | Sector module |
|---|---|---|---|
| Real Estate | New lead → Contacted → Site visit → Negotiation → Offer → Closed | Budget, location, property type, buy/rent | Property listings, visit scheduling, offers list per deal |
| Travel | Inquiry → Itinerary sent → Negotiation → Booked → Traveled → Review | Destination, dates, travelers, budget | Trip details, traveler documents checklist |
| Retail & E-commerce | New customer → Repeat → VIP → At risk → Win-back | Order history, last purchase, total spend | Orders via CSV import, simple segments |
| Service Providers | Inquiry → Quote → Scheduled → Completed → Review → Rebook | Service type, address, recurring | Service catalog, recurring appointments |
| Logistics & Expeditors | Inquiry → Quote → Confirmed → In transit → Delivered → Invoiced | Origin, destination, cargo, weight, mode | Shipment record with status trail and documents |

Other sectors can reuse the same offers pattern later (for example, trips shown to a traveler).

### Real estate deal model (decision: one deal, many offers)

- A **contact** is a person. A **deal** is one client search, for example "Rahul, 2BHK flat in Pune". The deal moves through the pipeline stages.
- Each deal has an **offers list**. Each offer is one property shown to the client, with the date shown, the client's response (interested, rejected, visited, or no response), and an optional note.
- The app must warn before the same property is added twice to the same deal, and ideally before it is offered again to the same contact across their deals.
- A new deal is opened only when a search ends (closed or lost) and the client returns later. A returning client keeps the same contact record and all past deals and offers.
- Contacts do not need a company. Company stays optional, which matters mainly for logistics and B2B.

## 5. MVP must-have features

### A. Core (every sector)

1. Auth, organizations, roles (admin, staff), RLS isolation
2. Contacts and companies (profile, tags, source, owner)
3. Pipeline kanban board (stages, value, owner, drag and drop)
4. Tasks and follow-up reminders (due today, overdue, snooze, auto next follow-up on stage change)
5. Timeline per contact (notes, calls, messages, stage changes)
6. Bookings and calendar (visits, appointments, pickups)
7. Quotes and payment tracking (amount, advance, balance, status). Tracking only, no payment processing.
8. Documents and attachments (Supabase Storage)
9. Message templates with one-click WhatsApp (click-to-chat link) and email
10. Lead capture web form, CSV import and export
11. Dashboard (new leads, follow-ups due, bookings today, revenue won, pipeline by stage)

### B. Template system

12. Industry picker at onboarding that auto-creates stages, fields, reminder rules and templates
13. Custom fields and renamable labels (JSONB `custom_data`)

### C. Thin sector modules

One small module per sector as listed in section 4.

## 6. Out of scope for MVP

Payment gateways, full invoicing and GST, official WhatsApp Business API, email inbox sync, Shopify or marketplace integrations, live GPS tracking, mobile app, advanced reports, integrations marketplace.

## 7. Data model (starting sketch)

- `organizations`, `members` (role)
- `contacts`, `companies`
- `pipelines`, `stages`, `deals` (with JSONB `custom_data`)
- `tasks`, `activities`
- `bookings`, `payments`, `documents`, `templates`
- `items` (generic sector records with `type` and JSONB `data`)
- `offers`: `id` (uuid), `organization_id`, `deal_id`, `property_id` (links to `items` of type `property`), `offered_at`, `response` (interested, rejected, visited, no response), `note`, `created_by`

Rules:
- Every table has `organization_id` and RLS enabled.
- Use `uuid` primary keys with `gen_random_uuid()`.
- All schema changes go through versioned migrations.
- `offers` has RLS like every other table, and a unique constraint on `deal_id` + `property_id`.

## 8. Build phases

Mark each item `[x]` when done.

### Phase 0 — Foundation (done)
- [x] Landing page
- [x] Register and login UI
- [x] Basic dashboard shell

### Phase 1 — Data and security
- [x] Connect Next.js to Supabase (client, server, middleware for sessions)
- [x] Real auth (register, login, logout, protected routes)
- [x] Organizations and members tables
- [x] Multi-tenant RLS policies
- [x] Onboarding: create organization after sign-up
- [x] Forgot and reset password (Supabase Auth, default email sender)

### Phase 2 — Core CRM
- [ ] Contacts and companies (list, create, edit, search, tags) — in progress
  - [x] Contacts and companies lists and forms (create, edit, delete, search, tags, owner)
  - [x] Contact detail page (and company detail page)
  - [ ] Later: the contact detail page shows the contact's deals and, inside each deal, its offers, so the owner never has to remember what was offered (deals part done; offers come with the real estate module)
- [x] Pipelines and stages
- [x] Deals kanban with a default stage set
- [x] Tasks and reminders
- [x] Timeline and notes (manual entries linkable to a deal, automatic stage/task/deal entries, deal filter)
- [x] Workspace branding: theme presets + custom colour (onboarding step 2, Settings → Appearance)
- [x] Workspace branding: business logo (private per organization) + profile menu with Settings and Log out

Note: Phase 2 uses one default stage set. Industry-specific stages arrive with the industry picker in Phase 5.

### Phase 3 — Bookings and money
- [x] Bookings and calendar
- [x] Quotes and payment tracking (line items + tax, accepted quote sets deal value, payments + balance / overdue on the deal, /quotes list, print / save as PDF)
- [x] Documents and attachments (private bucket, contacts / companies / deals, drag-and-drop upload, 10 MB docs + images, signed links, uploader-or-admin delete, timeline entry)

### Phase 4 — Communication and capture
- [x] Message templates with WhatsApp and email links
- [x] Lead capture form
- [x] CSV import and export
- [x] Dashboard with real data

### Phase 5 — Industry layer
- [x] Team: invite members by link (admin), change role, remove member
- [ ] Custom fields and labels
- [ ] Industry picker and template configs
- [ ] Pilot sector module (choose one sector first)
- [ ] Real estate module: property listings, visit scheduling, and the offers list per deal with the duplicate warning
- [ ] Remaining sector modules

### Phase 6 — AI assistance (to be designed)
Candidates: smart follow-up suggestions, message drafting, lead scoring, timeline summaries.

## Deferred integrations

Built only when explicitly requested. The steps are written down so they're ready.

- [ ] Integrate Resend as custom SMTP for Supabase Auth emails (do before real customers sign up)
  1. Create a Resend account.
  2. Verify the sending domain by adding Resend's DNS records (SPF and DKIM) at the domain's DNS provider.
  3. Create a Resend API key.
  4. In Supabase, go to Authentication → SMTP Settings and enable custom SMTP using Resend's SMTP details (host, port, username, API key as the password).
  5. Set the sender name and the sender address on your own domain.
  6. Customize the email templates in Supabase (confirm signup, reset password).
  7. Test the reset flow end to end with a real inbox and check spam placement.

## 9. Definition of done (per feature)

- Works end to end with real Supabase data
- RLS policy written and tested for a second organization
- Loading, empty and error states handled
- Types pass, lint passes
- Plan checkbox updated

## 10. Product name

Nudge. Brand voice: simple, friendly, action-oriented.
