import { DEFAULT_WORDS, type LabelEntity, type Words } from "@/lib/labels";
import type { MemberRole } from "@/types";

/**
 * Who can do what — the single place the app decides it.
 * UI uses it to show/hide controls; Server Actions use it to refuse early.
 * Row Level Security in the database stays the final guard, so keep these rules in step
 * with the policies in supabase/migrations (a new role = a new entry here + a migration).
 */
export type Resource =
  | "contacts"
  | "companies"
  | "deals"
  | "tasks"
  | "bookings"
  | "quotes"
  | "payments"
  | "documents"
  | "templates"
  | "activities"
  | "pipeline"
  | "workspace";
export type Action = "view" | "create" | "update" | "delete";

const ALL: readonly Action[] = ["view", "create", "update", "delete"];
const WORK: readonly Action[] = ["view", "create", "update"];
const VIEW: readonly Action[] = ["view"];

const rules: Record<MemberRole, Record<Resource, readonly Action[]>> = {
  admin: {
    contacts: ALL,
    companies: ALL,
    deals: ALL,
    tasks: ALL,
    bookings: ALL,
    quotes: ALL,
    payments: ALL,
    documents: ALL,
    templates: ALL,
    activities: ALL,
    pipeline: ALL,
    workspace: ALL,
  },
  // Tasks and bookings are day-to-day work: anyone in the workspace can manage them (matches their RLS policies).
  // Quotes and payments are money records: staff create and edit them, only admins delete.
  // Timeline entries and documents: staff change only their own (see canChangeOwn), admins anyone's.
  staff: {
    contacts: WORK,
    companies: WORK,
    deals: WORK,
    tasks: ALL,
    bookings: ALL,
    quotes: WORK,
    payments: WORK,
    documents: ALL,
    // Message templates are workspace wording: admins manage them, everyone uses them.
    templates: VIEW,
    activities: ALL,
    pipeline: VIEW,
    workspace: VIEW,
  },
};

export function can(role: MemberRole, action: Action, resource: Resource): boolean {
  return rules[role]?.[resource]?.includes(action) ?? false;
}

/**
 * For records with an author (timeline notes, documents): the author may change their own, admins anyone's.
 * Matches the activities and documents RLS policies.
 */
export function canChangeOwn(role: MemberRole, action: "update" | "delete", resource: Resource, isAuthor: boolean): boolean {
  return can(role, action, resource) && (isAuthor || role === "admin");
}

export type Permissions = { canCreate: boolean; canEdit: boolean; canDelete: boolean };

/** The create/edit/delete flags for one resource — pass these down to tables and action buttons. */
export function permissionsFor(role: MemberRole, resource: Resource): Permissions {
  return {
    canCreate: can(role, "create", resource),
    canEdit: can(role, "update", resource),
    canDelete: can(role, "delete", resource),
  };
}

const resourceNoun: Partial<Record<Resource, string>> = {
  workspace: "workspace settings",
  activities: "this timeline entry",
  bookings: "this booking",
  quotes: "quotes",
  payments: "payments",
  documents: "this document",
  templates: "message templates",
};

const renamable: Partial<Record<Resource, LabelEntity>> = { contacts: "contact", companies: "company", deals: "deal" };

/** Friendly refusal for Server Actions. Pass the workspace's `words` (ctx.words) so renamed things read right. */
export const notAllowed = (action: Action, resource: Resource, words: Words = DEFAULT_WORDS) => {
  const entity = renamable[resource];
  const noun = entity ? words[entity].manyLower : (resourceNoun[resource] ?? resource);
  return `You don't have permission to ${action === "update" ? "change" : action} ${noun}.`;
};
