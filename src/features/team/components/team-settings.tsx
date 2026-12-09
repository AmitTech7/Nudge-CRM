import { Lock } from "lucide-react";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { CardListSkeleton } from "@/components/shared/skeletons/card-list-skeleton";
import { Badge } from "@/components/ui/badge";
import { can } from "@/lib/permissions";
import type { MemberRole } from "@/types";
import { listPendingInvites, listTeamMembers } from "../queries";
import { roleLabel } from "../schemas";
import { TeamManager } from "./team-manager";

/** Settings → Team. Admins invite and manage people; staff see who's on the team. */
export async function TeamSettings({ organizationId, role, userId }: { organizationId: string; role: MemberRole; userId: string }) {
  const isAdmin = can(role, "update", "workspace");
  const [members, invites] = await Promise.all([
    listTeamMembers(organizationId),
    isAdmin ? listPendingInvites(organizationId) : Promise.resolve([]),
  ]);

  return (
    <PendingRegion>
      {isAdmin ? (
        <TeamManager members={members} invites={invites} currentUserId={userId} />
      ) : (
        <PendingContent fallback={<CardListSkeleton rows={members.length} />}>
          <div className="grid gap-3 text-sm">
            <ul className="divide-y rounded-lg border" aria-label="Team members">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{m.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                  </div>
                  <Badge variant={m.role === "admin" ? "default" : "secondary"}>{roleLabel(m.role)}</Badge>
                </li>
              ))}
            </ul>
            <p className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" /> Only admins can invite or change members.
            </p>
          </div>
        </PendingContent>
      )}
    </PendingRegion>
  );
}
