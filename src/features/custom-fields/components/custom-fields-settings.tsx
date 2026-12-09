import { Lock } from "lucide-react";
import { LinkTabs } from "@/components/shared/link-tabs";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { CardListSkeleton } from "@/components/shared/skeletons/card-list-skeleton";
import { Badge } from "@/components/ui/badge";
import { can } from "@/lib/permissions";
import type { MemberRole } from "@/types";
import { getWords } from "@/features/organizations/queries";
import { listCustomFields } from "../queries";
import { customFieldEntities, fieldTypeLabel, type CustomFieldEntity } from "../schemas";
import { CustomFieldEditor } from "./custom-field-editor";

/** ?fields=company → "company". */
export function parseFieldsTab(sp: Record<string, string | string[] | undefined>): CustomFieldEntity {
  const v = Array.isArray(sp.fields) ? sp.fields[0] : sp.fields;
  return v === "company" || v === "deal" ? v : "contact";
}

/** Settings → Custom fields: one tab per record type. Admins edit; staff see the list. */
export async function CustomFieldsSettings({
  organizationId,
  role,
  entity,
  keepParams,
}: {
  organizationId: string;
  role: MemberRole;
  entity: CustomFieldEntity;
  /** Other settings params to keep when switching tabs (e.g. the templates page). */
  keepParams: Record<string, string | undefined>;
}) {
  const [fields, w] = await Promise.all([listCustomFields(organizationId, entity), getWords()]);
  const tabs = customFieldEntities.map((e) => ({ value: e.value, label: w[e.value].many }));
  const href = (value: string) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(keepParams)) if (v) params.set(k, v);
    if (value !== "contact") params.set("fields", value);
    const qs = params.toString();
    return `/settings${qs ? `?${qs}` : ""}#custom-fields`;
  };

  return (
    <PendingRegion>
      <div className="space-y-4">
        <LinkTabs label="Record type" tabs={tabs} current={entity} href={href} />
        {can(role, "update", "workspace") ? (
          <CustomFieldEditor key={entity} entity={entity} fields={fields} />
        ) : (
          <PendingContent fallback={<CardListSkeleton rows={Math.max(fields.length, 2)} />}>
            <div className="space-y-3 text-sm">
              {fields.length === 0 ? (
                <p className="text-muted-foreground">No custom fields here yet.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {fields.map((f) => (
                    <li key={f.id}>
                      <Badge variant="outline">
                        {f.label} · {fieldTypeLabel(f.type)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              <p className="inline-flex items-center gap-1 text-muted-foreground">
                <Lock className="size-3.5" /> Only admins can change custom fields.
              </p>
            </div>
          </PendingContent>
        )}
      </div>
    </PendingRegion>
  );
}
