"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Permissions } from "@/lib/permissions";
import { deleteDeal } from "../actions";
import type { DealFormOptions } from "../options";
import { emptyDeal, type DealInput } from "../schemas";
import { DealForm } from "./deal-form";

/** "New deal" button + side panel. `defaults` pre-fills fields (e.g. the contact on a contact page). */
export function AddDealButton({
  options,
  defaults,
  label = "New deal",
  variant = "default",
}: {
  options: DealFormOptions;
  defaults?: Partial<DealInput>;
  label?: string;
  variant?: "default" | "outline";
}) {
  // New deals start in the first stage unless told otherwise.
  const initial: DealInput = { ...emptyDeal, stageId: options.stages[0]?.value ?? "", ...defaults };
  return (
    <CreateButton
      label={label}
      variant={variant}
      title="New deal"
      description="One opportunity with a client, moving through your stages."
      renderForm={(close) => <DealForm options={options} defaultValues={initial} onDone={close} />}
    />
  );
}

/** Edit / delete for one deal: icons in tables, buttons on the deal page. */
export function DealActions({
  deal,
  options,
  permissions,
  variant = "icons",
}: {
  deal: { id: string; title: string; values: DealInput };
  options: DealFormOptions;
  permissions: Permissions;
  variant?: "icons" | "buttons";
}) {
  return (
    <EntityActions
      name={deal.title}
      editTitle="Edit deal"
      renderEditForm={(close) => <DealForm dealId={deal.id} defaultValues={deal.values} options={options} onDone={close} />}
      onDelete={() => deleteDeal(deal.id)}
      deleteDescription="This deal will be permanently removed. This can't be undone."
      permissions={permissions}
      variant={variant}
    />
  );
}
