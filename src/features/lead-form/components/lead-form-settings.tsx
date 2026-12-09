import { Lock } from "lucide-react";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { Skeleton } from "@/components/ui/skeleton";
import { listOrgMembers } from "@/features/organizations/queries";
import { can } from "@/lib/permissions";
import { siteOrigin } from "@/lib/site-origin";
import type { MemberRole } from "@/types";
import { getLeadFormSettings } from "../queries";
import { defaultLeadFormSettings, leadFormPath } from "../schemas";
import { LeadFormEditor } from "./lead-form-editor";
import { ShareLeadForm } from "./share-lead-form";

/** Settings → Lead form: the link to share, and (admins) the form's settings. */
export async function LeadFormSettings({ organizationId, role }: { organizationId: string; role: MemberRole }) {
  const isAdmin = can(role, "update", "workspace");
  const [settings, members, origin] = await Promise.all([
    getLeadFormSettings(organizationId),
    isAdmin ? listOrgMembers(organizationId) : Promise.resolve([]),
    siteOrigin(),
  ]);

  return (
    <PendingRegion>
      <PendingContent fallback={<LeadFormSettingsSkeleton />}>
        <div className="grid gap-6">
          {settings ? (
            <ShareLeadForm url={`${origin}${leadFormPath(settings.publicKey)}`} enabled={settings.enabled} canReplace={isAdmin} />
          ) : isAdmin ? (
            <p className="text-sm text-muted-foreground">Set up your form below and save it to get a link you can share.</p>
          ) : null}

          {isAdmin ? (
            <LeadFormEditor
              defaultValues={
                settings
                  ? {
                      enabled: settings.enabled,
                      heading: settings.heading,
                      intro: settings.intro ?? "",
                      thankYou: settings.thankYou,
                      askMessage: settings.askMessage,
                      ownerId: settings.ownerId,
                    }
                  : defaultLeadFormSettings
              }
              owners={members.map((m) => ({ value: m.userId, label: m.name || m.email }))}
            />
          ) : (
            <p className="inline-flex items-center gap-1 text-sm text-muted-foreground">
              <Lock className="size-3.5" aria-hidden />
              {settings ? "Only admins can change the lead form." : "Your admin hasn't set up a lead form yet."}
            </p>
          )}
        </div>
      </PendingContent>
    </PendingRegion>
  );
}

export function LeadFormSettingsSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-36 w-full rounded-lg" />
      <div className="grid max-w-2xl gap-4">
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-10 w-36" />
      </div>
    </div>
  );
}
