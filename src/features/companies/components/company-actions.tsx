"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Option } from "@/components/shared/option-select";
import type { Permissions } from "@/lib/permissions";
import { deleteCompany } from "../actions";
import type { CompanyInput } from "../schemas";
import { CompanyForm } from "./company-form";

/** "Add company" button + side panel. */
export function AddCompanyButton({ ownerOptions, label = "Add company" }: { ownerOptions: Option[]; label?: string }) {
  return (
    <CreateButton
      label={label}
      title="Add company"
      description="Businesses you work with."
      renderForm={(close) => <CompanyForm ownerOptions={ownerOptions} onDone={close} />}
    />
  );
}

/** Edit / delete for one company: icons in tables, buttons on the detail page. */
export function CompanyActions({
  company,
  ownerOptions,
  permissions,
  variant = "icons",
}: {
  company: { id: string; name: string; values: CompanyInput };
  ownerOptions: Option[];
  permissions: Permissions;
  variant?: "icons" | "buttons";
}) {
  return (
    <EntityActions
      name={company.name}
      editTitle="Edit company"
      renderEditForm={(close) => (
        <CompanyForm companyId={company.id} defaultValues={company.values} ownerOptions={ownerOptions} onDone={close} />
      )}
      onDelete={() => deleteCompany(company.id)}
      deleteDescription="The company will be removed. Its contacts stay, but are no longer linked to it. This can't be undone."
      permissions={permissions}
      variant={variant}
    />
  );
}
