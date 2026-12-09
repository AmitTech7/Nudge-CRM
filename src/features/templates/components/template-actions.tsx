"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Permissions } from "@/lib/permissions";
import { deleteTemplate } from "../actions";
import type { TemplateRow } from "../queries";
import { emptyTemplate } from "../schemas";
import { TemplateForm } from "./template-form";

const DESCRIPTION = "Write it once, send it in a click. Details like the client's name fill in automatically.";

export function AddTemplateButton({ label = "Add template", variant = "default" }: { label?: string; variant?: "default" | "outline" }) {
  return (
    <CreateButton
      label={label}
      variant={variant}
      title="New message template"
      description={DESCRIPTION}
      renderForm={(close) => <TemplateForm defaultValues={emptyTemplate} onDone={close} />}
    />
  );
}

export function TemplateActions({ template, permissions }: { template: TemplateRow; permissions: Permissions }) {
  return (
    <EntityActions
      name={template.name}
      editTitle="Edit template"
      renderEditForm={(close) => (
        <TemplateForm
          templateId={template.id}
          defaultValues={{ name: template.name, channel: template.channel, subject: template.subject ?? "", body: template.body }}
          onDone={close}
        />
      )}
      onDelete={() => deleteTemplate(template.id)}
      deleteDescription="Your team won't be able to pick it any more. Messages already sent stay on the timeline."
      permissions={permissions}
    />
  );
}
