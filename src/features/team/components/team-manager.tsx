"use client";

import { useState } from "react";
import { useWords } from "@/components/shared/words-provider";
import { Clock, Link2, ShieldCheck, UserMinus, UserPlus, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormSheet } from "@/components/shared/form-sheet";
import { PendingContent, useRegionAction } from "@/components/shared/pending/pending-region";
import { CardListSkeleton } from "@/components/shared/skeletons/card-list-skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/dates";
import type { MemberRole } from "@/types";
import { cancelInvite, changeMemberRole, newInviteLink, removeMember } from "../actions";
import { roleLabel, type PendingInvite, type TeamMember } from "../schemas";
import { InviteForm } from "./invite-form";
import { InviteLinkBox } from "./invite-link-box";

type Confirm =
  | { kind: "role"; member: TeamMember; role: MemberRole }
  | { kind: "remove"; member: TeamMember }
  | { kind: "cancel"; invite: PendingInvite }
  | null;

const day = (iso: string) => (iso ? formatDay(iso.slice(0, 10)) : "");

/** Admins: invite people, change roles, remove members, manage open invites. Render inside a PendingRegion. */
export function TeamManager({ members, invites, currentUserId }: { members: TeamMember[]; invites: PendingInvite[]; currentUserId: string }) {
  const run = useRegionAction();
  const router = useRouter();
  const w = useWords();
  const [inviting, setInviting] = useState(false);
  const [link, setLink] = useState<{ url: string; email: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const adminCount = members.filter((m) => m.role === "admin").length;

  const closeInvite = () => {
    setInviting(false);
    setLink(null);
  };

  const renew = async (invite: PendingInvite) => {
    const result = await run(() => newInviteLink(invite.id));
    if (!result.ok || !result.data) return void toast.error(result.message);
    toast.success(result.message);
    setLink({ url: result.data.url, email: invite.email });
    setInviting(true);
  };

  const onConfirm = async () => {
    if (!confirm) return;
    const result = await run(() =>
      confirm.kind === "role"
        ? changeMemberRole(confirm.member.userId, confirm.role)
        : confirm.kind === "remove"
          ? removeMember(confirm.member.userId)
          : cancelInvite(confirm.invite.id)
    );
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    setConfirm(null);
    if (result.redirectTo) router.refresh();
  };

  const confirmText = (): { title: string; description: string; label: string } => {
    if (confirm?.kind === "role") {
      const self = confirm.member.userId === currentUserId;
      return confirm.role === "admin"
        ? {
            title: `Make ${confirm.member.name} an admin?`,
            description: "Admins can change settings, manage the team, delete records, and import or export data.",
            label: "Make admin",
          }
        : {
            title: self ? "Make yourself staff?" : `Make ${confirm.member.name} staff?`,
            description: self
              ? "You'll lose access to settings, the team and deleting records. Another admin can change this back."
              : "They keep their day-to-day work but can't change settings, manage the team or delete records.",
            label: "Make staff",
          };
    }
    if (confirm?.kind === "remove") {
      return {
        title: `Remove ${confirm.member.name} from the team?`,
        description: `They lose access right away. Their ${w.contact.manyLower}, ${w.deal.manyLower} and notes stay in the workspace.`,
        label: "Remove",
      };
    }
    if (confirm?.kind === "cancel") {
      return { title: `Cancel the invite for ${confirm.invite.email}?`, description: "The link stops working right away.", label: "Cancel invite" };
    }
    return { title: "", description: "", label: "" };
  };
  const text = confirmText();

  return (
    <div className="grid gap-6">
      <PendingContent fallback={<CardListSkeleton rows={members.length + invites.length} />}>
        <div className="grid gap-6">
          <ul className="divide-y rounded-lg border" aria-label="Team members">
            {members.map((m) => {
              const self = m.userId === currentUserId;
              const lastAdmin = m.role === "admin" && adminCount <= 1;
              return (
                <li key={m.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden>
                    {m.role === "admin" ? <ShieldCheck className="size-4" /> : <UserRound className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {m.name}
                      {self ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.email}
                      {m.joinedAt ? ` · joined ${day(m.joinedAt)}` : ""}
                    </p>
                  </div>
                  <Badge variant={m.role === "admin" ? "default" : "secondary"}>{roleLabel(m.role)}</Badge>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={lastAdmin}
                      title={lastAdmin ? "Your workspace needs at least one admin" : undefined}
                      onClick={() => setConfirm({ kind: "role", member: m, role: m.role === "admin" ? "staff" : "admin" })}
                    >
                      {m.role === "admin" ? "Make staff" : "Make admin"}
                    </Button>
                    {self ? null : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        disabled={lastAdmin}
                        onClick={() => setConfirm({ kind: "remove", member: m })}
                      >
                        <UserMinus aria-hidden /> Remove
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {invites.length ? (
            <section aria-labelledby="pending-invites" className="grid gap-2">
              <h3 id="pending-invites" className="text-sm font-medium">
                Waiting to join
              </h3>
              <ul className="divide-y rounded-lg border border-dashed">
                {invites.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                    <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{inv.email}</p>
                      <p className={inv.expired ? "text-xs font-medium text-destructive" : "text-xs text-muted-foreground"}>
                        {roleLabel(inv.role)} · {inv.expired ? `link expired ${day(inv.expiresAt)}` : `link works until ${day(inv.expiresAt)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button type="button" variant="ghost" size="sm" onClick={() => void renew(inv)}>
                        <Link2 aria-hidden /> New link
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm({ kind: "cancel", invite: inv })}>
                        <X aria-hidden /> Cancel
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </PendingContent>

      <Button type="button" variant="outline" size="lg" className="h-10 w-fit px-4" onClick={() => setInviting(true)}>
        <UserPlus aria-hidden /> Invite member
      </Button>

      <FormSheet
        open={inviting}
        onOpenChange={(open) => (open ? setInviting(true) : closeInvite())}
        title={link ? "Send this invite link" : "Invite a team member"}
        description={link ? undefined : "Nudge makes a link you send them on WhatsApp or by email."}
      >
        {inviting ? (
          link ? (
            <InviteLinkBox url={link.url} email={link.email} onDone={closeInvite} />
          ) : (
            <InviteForm onCreated={(url, email) => setLink({ url, email })} />
          )
        ) : null}
      </FormSheet>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={text.title}
        description={text.description}
        confirmLabel={text.label}
        onConfirm={onConfirm}
      />
    </div>
  );
}
