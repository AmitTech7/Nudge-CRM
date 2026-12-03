import type { MemberRole } from "@/types";

/**
 * Who can do what — the single place the app decides it.
 * UI uses it to show/hide controls; Server Actions use it to refuse early.
 * Row Level Security in the database stays the final guard, so keep these rules in step
 * with the policies in supabase/migrations (a new role = a new entry here + a migration).
 */
export type Resource = "contacts" | "companies" | "deals" | "tasks" | "activities" | "pipeline" | "workspace";
export type Action = "view" | "create" | "update" | "delete";

const ALL: readonly Action[] = ["view", "create", "update", "delete"];
const WORK: readonly Action[] = ["view", "create", "update"];
const VIEW: readonly Action[] = ["view"];

const rules: Record<MemberRole, Record<Resource, readonly Action[]>> = {
  admin: { contacts: ALL, companies: ALL, deals: ALL, tasks: ALL, activities: ALL, pipeline: ALL, workspace: ALL },
  // Tasks are lightweight: anyone in the workspace can tidy them up (matches the tasks RLS policies).
  // Timeline entries: staff change only their own (see canChangeOwn), admins anyone's.
  staff: { contacts: WORK, companies: WORK, deals: WORK, tasks: ALL, activities: ALL, pipeline: VIEW, workspace: VIEW },
};

export function can(role: MemberRole, action: Action, resource: Resource): boolean {
  return rules[role]?.[resource]?.includes(action) ?? false;
}

/**
 * For records with an author (timeline notes): the author may change their own, admins anyone's.
 * Matches the activities RLS policies.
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

/** Friendly refusal for Server Actions. */
export const notAllowed = (action: Action, resource: Resource) =>
  `You don't have permission to ${action === "update" ? "change" : action} ${resource === "workspace" ? "workspace settings" : resource === "activities" ? "this timeline entry" : resource}.`;
