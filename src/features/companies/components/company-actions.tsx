"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Permissions } from "@/lib/permissions";
import { useWords } from "@/components/shared/words-provider";
import { deleteCompany } from "../actions";
import type { CompanyInput } from "../schemas";
import type { CompanyFormOptions } from "../options";
import { CompanyForm } from "./company-form";

/** "Add company" button + side panel. */
export function AddCompanyButton({ options, label }: { options: CompanyFormOptions; label?: string }) {
  const w = useWords();
  return (
    <CreateButton
      label={label ?? `Add ${w.company.oneLower}`}
      title={`Add ${w.company.oneLower}`}
      description="Businesses you work with."
      renderForm={(close) => <CompanyForm options={options} onDone={close} />}
    />
  );
}

/** Edit / delete for one company: icons in tables, buttons on the detail page. */
export function CompanyActions({
  company,
  options,
  permissions,
  variant = "icons",
}: {
  company: { id: string; name: string; values: CompanyInput };
  options: CompanyFormOptions;
  permissions: Permissions;
  variant?: "icons" | "buttons";
}) {
  const w = useWords();
  return (
    <EntityActions
      name={company.name}
      editTitle={`Edit ${w.company.oneLower}`}
      renderEditForm={(close) => (
        <CompanyForm companyId={company.id} defaultValues={company.values} options={options} onDone={close} />
      )}
      onDelete={() => deleteCompany(company.id)}
      deleteDescription={`The ${w.company.oneLower} will be removed. Its ${w.contact.manyLower} stay, but are no longer linked to it. This can't be undone.`}
      permissions={permissions}
      variant={variant}
    />
  );
}
