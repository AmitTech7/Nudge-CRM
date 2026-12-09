"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberRegisterSchema } from "@/features/auth/schemas";
import { getOrgContext, listOrgMembers, type OrgContext } from "@/features/organizations/queries";
import { authService } from "@/lib/auth/auth-service";
import { can } from "@/lib/permissions";
import { siteOrigin } from "@/lib/site-origin";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, idSchema } from "@/lib/validation";
import type { ActionResult } from "@/types";
import { getInvitePreview } from "./queries";
import { INVITE_DAYS, inviteSchema, joinPath, TOKEN_RE } from "./schemas";

const INVALID = "Please fix the highlighted fields.";
const SIGNED_OUT = "Your session expired. Please log in again.";
const ADMIN_ONLY = "Only admins can manage the team.";
const LAST_ADMIN = "Your workspace needs at least one admin. Make someone else an admin first.";

async function requireAdmin(): Promise<{ ok: true; ctx: OrgContext } | { ok: false; message: string }> {
  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: SIGNED_OUT };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: ADMIN_ONLY };
  return { ok: true, ctx };
}

/** A fresh link token (shown once) and its hash (stored). */
function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

const expiry = () => new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();

// The member list shows in owner pickers everywhere.
const revalidateTeam = () => revalidatePath("/", "layout");

/** Admins: invite someone by email. Returns the link to send (it's shown only now). */
export async function createInvite(input: unknown): Promise<ActionResult<{ url: string }>> {
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };
  const { ctx } = auth;
  const email = parsed.data.email.toLowerCase();

  const members = await listOrgMembers(ctx.organizationId);
  if (members.some((m) => m.email.toLowerCase() === email)) {
    return { ok: false, message: INVALID, fieldErrors: { email: ["This person is already on your team"] } };
  }

  const supabase = await createClient();
  const { token, hash } = newToken();
  // An open invite for the same email gets a new link and role instead of a second invite.
  const { data: existing } = await supabase
    .from("invites")
    .select("id")
    .eq("organization_id", ctx.organizationId)
    .eq("email", email)
    .is("accepted_at", null)
    .maybeSingle();

  const { error } = existing
    ? await supabase.from("invites").update({ role: parsed.data.role, token_hash: hash, expires_at: expiry() }).eq("id", existing.id)
    : await supabase.from("invites").insert({ organization_id: ctx.organizationId, email, role: parsed.data.role, token_hash: hash });
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't create the invite. Try again.") };

  revalidateTeam();
  return {
    ok: true,
    message: existing ? "New invite link ready. The old one no longer works." : "Invite link ready",
    data: { url: `${await siteOrigin()}${joinPath(token)}` },
  };
}

/** Admins: a new link for an open invite (the old link stops working; 7 more days). */
export async function newInviteLink(id: unknown): Promise<ActionResult<{ url: string }>> {
  const inviteId = idSchema.safeParse(id);
  if (!inviteId.success) return { ok: false, message: "Invite not found." };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const supabase = await createClient();
  const { token, hash } = newToken();
  const { data, error } = await supabase
    .from("invites")
    .update({ token_hash: hash, expires_at: expiry() })
    .eq("id", inviteId.data)
    .eq("organization_id", auth.ctx.organizationId)
    .is("accepted_at", null)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't make a new link. Try again.") };
  if (!data.length) return { ok: false, message: "Invite not found. It may have been used already." };

  revalidateTeam();
  return { ok: true, message: "New link ready. The old one no longer works.", data: { url: `${await siteOrigin()}${joinPath(token)}` } };
}

export async function cancelInvite(id: unknown): Promise<ActionResult> {
  const inviteId = idSchema.safeParse(id);
  if (!inviteId.success) return { ok: false, message: "Invite not found." };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invites")
    .delete()
    .eq("id", inviteId.data)
    .eq("organization_id", auth.ctx.organizationId)
    .is("accepted_at", null)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't cancel the invite. Try again.") };
  if (!data.length) return { ok: false, message: "Invite not found." };

  revalidateTeam();
  return { ok: true, message: "Invite cancelled. The link no longer works." };
}

export async function changeMemberRole(userId: unknown, role: unknown): Promise<ActionResult> {
  const id = idSchema.safeParse(userId);
  const nextRole = z.enum(["admin", "staff"]).safeParse(role);
  if (!id.success || !nextRole.success) return { ok: false, message: "Member not found." };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .update({ role: nextRole.data })
    .eq("organization_id", auth.ctx.organizationId)
    .eq("user_id", id.data)
    .select("user_id");
  if (error) return { ok: false, message: error.code === "NDG04" ? LAST_ADMIN : friendlyDbError(error, "Couldn't change the role. Try again.") };
  if (!data.length) return { ok: false, message: "Member not found." };

  revalidateTeam();
  const self = id.data === auth.ctx.userId;
  return {
    ok: true,
    message: nextRole.data === "admin" ? "Now an admin" : self ? "You're now staff" : "Now staff",
    redirectTo: self && nextRole.data === "staff" ? "/settings" : undefined,
  };
}

/** Removes someone from the workspace. Their records stay; they lose access at once. */
export async function removeMember(userId: unknown): Promise<ActionResult> {
  const id = idSchema.safeParse(userId);
  if (!id.success) return { ok: false, message: "Member not found." };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (id.data === auth.ctx.userId) return { ok: false, message: "You can't remove yourself. Ask another admin." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .delete()
    .eq("organization_id", auth.ctx.organizationId)
    .eq("user_id", id.data)
    .select("user_id");
  if (error) return { ok: false, message: error.code === "NDG04" ? LAST_ADMIN : friendlyDbError(error, "Couldn't remove them. Try again.") };
  if (!data.length) return { ok: false, message: "Member not found." };

  revalidateTeam();
  return { ok: true, message: "Removed from the team" };
}

// ── Joining ──────────────────────────────────────────────────

const joinError = (code: string | undefined): string => {
  switch (code) {
    case "NDG05":
      return "This invite link is no longer valid. Ask your admin for a new one.";
    case "NDG06":
      return "This invite is for a different email address. Log in with the invited email.";
    case "NDG07":
      return "This account already belongs to a workspace. Use a different email for this invite.";
    case "28000":
      return SIGNED_OUT;
    default:
      return "Couldn't join the workspace. Try again.";
  }
};

/** Join with the link's token (signed in, invited email confirmed). */
export async function acceptInvite(token: unknown): Promise<ActionResult> {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return { ok: false, message: joinError("NDG05") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error) return { ok: false, message: joinError(error.code) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Welcome to the team!", redirectTo: "/dashboard" };
}

/** Onboarding: join the open invite for your email (same checks). */
export async function acceptMyInvite(inviteId: unknown): Promise<ActionResult> {
  const id = idSchema.safeParse(inviteId);
  if (!id.success) return { ok: false, message: joinError("NDG05") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_my_invite", { p_invite_id: id.data });
  if (error) return { ok: false, message: joinError(error.code) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Welcome to the team!", redirectTo: "/dashboard" };
}

/** Create an account from an invite. The email must be the invited one. */
export async function registerFromInvite(token: unknown, input: unknown): Promise<ActionResult> {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return { ok: false, message: joinError("NDG05") };
  const parsed = memberRegisterSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const invite = await getInvitePreview(token);
  if (!invite || invite.status !== "valid") return { ok: false, message: joinError("NDG05") };
  if (invite.email !== parsed.data.email.trim().toLowerCase()) {
    return { ok: false, message: INVALID, fieldErrors: { email: ["Use the email this invite was sent to"] } };
  }
  return authService.signUpMember({ ...parsed.data, email: invite.email }, joinPath(token));
}
