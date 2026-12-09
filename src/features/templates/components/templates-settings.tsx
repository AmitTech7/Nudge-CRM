import { Lock, MessageSquareText } from "lucide-react";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { permissionsFor } from "@/lib/permissions";
import type { MemberRole } from "@/types";
import { getWords } from "@/features/organizations/queries";
import { listTemplates, type TemplateRow } from "../queries";
import { channelLabel } from "../schemas";
import { AddTemplateButton, TemplateActions } from "./template-actions";

/** Settings → Message templates: the list (`?templatesPage=`), admins add / edit / delete. */
export async function TemplatesSettings({ organizationId, role, page }: { organizationId: string; role: MemberRole; page: number }) {
  const [templates, w] = await Promise.all([listTemplates(organizationId, page), getWords()]);
  const permissions = permissionsFor(role, "templates");

  const columns: Column<TemplateRow>[] = [
    {
      id: "name",
      header: "Template",
      className: "min-w-40",
      cell: (t) => (
        <div>
          <p className="font-medium">{t.name}</p>
          <p className="text-xs text-muted-foreground">{channelLabel(t.channel)}</p>
        </div>
      ),
    },
    {
      id: "body",
      header: "Message",
      hideBelow: "md",
      className: "max-w-md",
      cell: (t) => <p className="line-clamp-2 text-sm whitespace-normal text-muted-foreground">{t.body}</p>,
    },
  ];

  return (
    <PendingRegion>
      <div className="space-y-4">
        {permissions.canCreate ? (
          templates.total ? <AddTemplateButton variant="outline" /> : null
        ) : (
          <p className="inline-flex items-center gap-1 text-sm text-muted-foreground">
            <Lock className="size-3.5" aria-hidden /> Only admins can change templates. Use them from the Message button on {w.contact.aOne} or {w.deal.oneLower}.
          </p>
        )}
        <PendingContent fallback={<TableSkeleton rows={5} columns={2} />}>
          <DataTable
            caption="Message templates"
            columns={columns}
            rows={templates.rows}
            rowKey={(t) => t.id}
            actions={permissions.canEdit || permissions.canDelete ? (t) => <TemplateActions template={t} permissions={permissions} /> : undefined}
            pagination={{ pathname: "/settings", params: {}, page: templates.page, total: templates.total, pageParam: "templatesPage", noun: "templates" }}
            empty={
              <EmptyState
                icon={MessageSquareText}
                title="No templates yet"
                description="Save messages you send often, like a welcome note or a visit reminder. Your team can send them in a click."
                action={permissions.canCreate ? <AddTemplateButton label="Add a template" /> : undefined}
              />
            }
          />
        </PendingContent>
      </div>
    </PendingRegion>
  );
}
