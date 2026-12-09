"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Permissions } from "@/lib/permissions";
import { useWords } from "@/components/shared/words-provider";
import { deleteDeal } from "../actions";
import type { DealFormOptions } from "../options";
import { emptyDeal, type DealInput } from "../schemas";
import { DealForm } from "./deal-form";

/** "New deal" button + side panel. `defaults` pre-fills fields (e.g. the contact on a contact page). */
export function AddDealButton({
  options,
  defaults,
  label,
  variant = "default",
}: {
  options: DealFormOptions;
  defaults?: Partial<DealInput>;
  label?: string;
  variant?: "default" | "outline";
}) {
  const w = useWords();
  // New deals start in the first stage unless told otherwise.
  const initial: DealInput = { ...emptyDeal, stageId: options.stages[0]?.value ?? "", ...defaults };
  return (
    <CreateButton
      label={label ?? `New ${w.deal.oneLower}`}
      variant={variant}
      title={`New ${w.deal.oneLower}`}
      description={`One opportunity with ${w.contact.aOne}, moving through your stages.`}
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
  const w = useWords();
  return (
    <EntityActions
      name={deal.title}
      editTitle={`Edit ${w.deal.oneLower}`}
      renderEditForm={(close) => <DealForm dealId={deal.id} defaultValues={deal.values} options={options} onDone={close} />}
      onDelete={() => deleteDeal(deal.id)}
      deleteDescription={`This ${w.deal.oneLower} will be permanently removed. This can't be undone.`}
      permissions={permissions}
      variant={variant}
    />
  );
}
