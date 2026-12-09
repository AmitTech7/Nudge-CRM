import { z } from "zod";
import type { MemberRole } from "@/types";
import { DEFAULT_WORDS, type Words } from "@/lib/labels";

export const memberRoles = [
  { value: "staff", label: "Staff", hint: "Day-to-day work: contacts, deals, tasks, bookings. Can't delete records or change settings." },
  { value: "admin", label: "Admin", hint: "Everything, including settings, the team, deleting records, import and export." },
] as const;

/** Role hint with the workspace's words ("Day-to-day work: clients, trips, …"). */
export const roleHint = (role: MemberRole, w: Words = DEFAULT_WORDS) =>
  role === "staff"
    ? `Day-to-day work: ${w.contact.manyLower}, ${w.deal.manyLower}, tasks, bookings. Can't delete records or change settings.`
    : memberRoles.find((r) => r.value === role)?.hint;

export const roleLabel = (role: MemberRole) => (role === "admin" ? "Admin" : "Staff");

export const inviteSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: "Enter their email address" })
    .max(255, { error: "Keep it under 255 characters" })
    .pipe(z.email({ error: "Enter a valid email address" })),
  role: z.enum(["staff", "admin"], { error: "Choose a role" }),
});

export type InviteInput = z.infer<typeof inviteSchema>;

export const emptyInvite: InviteInput = { email: "", role: "staff" };

/** Invite links are /join/<token>: 32 random bytes, base64url. */
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const joinPath = (token: string) => `/join/${token}`;

export const INVITE_DAYS = 7;

export type TeamMember = { userId: string; name: string; email: string; role: MemberRole; joinedAt: string };

export type PendingInvite = { id: string; email: string; role: MemberRole; createdAt: string; expiresAt: string; expired: boolean };
