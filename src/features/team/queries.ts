import { createClient } from "@/lib/supabase/server";
import { listOrgMembers } from "@/features/organizations/queries";
import type { PendingInvite, TeamMember } from "./schemas";

/** Everyone in the workspace with their role and join date, admins first. */
export async function listTeamMembers(organizationId: string): Promise<TeamMember[]> {
  const supabase = await createClient();
  const [people, { data, error }] = await Promise.all([
    listOrgMembers(organizationId),
    supabase.from("members").select("user_id, created_at").eq("organization_id", organizationId),
  ]);
  if (error) throw new Error(`Could not load the team: ${error.message}`);
  const joined = new Map((data ?? []).map((m) => [m.user_id, m.created_at]));
  return people
    .map((p) => ({ userId: p.userId, name: p.name, email: p.email, role: p.role, joinedAt: joined.get(p.userId) ?? "" }))
    .sort((a, b) => (a.role === b.role ? a.joinedAt.localeCompare(b.joinedAt) : a.role === "admin" ? -1 : 1));
}

/** Open invites (admins only, by RLS), newest first. Expired ones are listed so they can be renewed. */
export async function listPendingInvites(organizationId: string): Promise<PendingInvite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invites")
    .select("id, email, role, created_at, expires_at")
    .eq("organization_id", organizationId)
    .is("accepted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load invites: ${error.message}`);
  const now = Date.now();
  return (data ?? []).map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role === "admin" ? "admin" : "staff",
    createdAt: i.created_at,
    expiresAt: i.expires_at,
    expired: new Date(i.expires_at).getTime() <= now,
  }));
}

export type InvitePreview = { businessName: string; email: string; role: "admin" | "staff"; status: "valid" | "expired" | "used" };

/** What a join link points to (works before login). Null = unknown link. */
export async function getInvitePreview(token: string): Promise<InvitePreview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invite_preview", { p_token: token });
  if (error) throw new Error(`Could not load the invite: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : undefined;
  if (!row) return null;
  return {
    businessName: row.business_name,
    email: row.email,
    role: row.role === "admin" ? "admin" : "staff",
    status: row.status === "used" ? "used" : row.status === "expired" ? "expired" : "valid",
  };
}

/** Onboarding: an open invite for the signed-in user's confirmed email. */
export async function getMyPendingInvite(): Promise<{ id: string; businessName: string; role: "admin" | "staff" } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_pending_invite");
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : undefined;
  return row ? { id: row.invite_id, businessName: row.business_name, role: row.role === "admin" ? "admin" : "staff" } : null;
}
