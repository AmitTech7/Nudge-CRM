"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Permissions } from "@/lib/permissions";
import { useWords } from "@/components/shared/words-provider";
import { deleteContact } from "../actions";
import { emptyContact, type ContactInput } from "../schemas";
import { ContactForm, type ContactFormOptions } from "./contact-form";

/** "Add contact" button + side panel (in the workspace's own word). `defaults` pre-fills fields (e.g. the company on a company page). */
export function AddContactButton({
  options,
  defaults,
  label,
}: {
  options: ContactFormOptions;
  defaults?: Partial<ContactInput>;
  label?: string;
}) {
  const w = useWords();
  return (
    <CreateButton
      label={label ?? `Add ${w.contact.oneLower}`}
      title={`Add ${w.contact.oneLower}`}
      description="People you sell to or work with."
      renderForm={(close) => (
        <ContactForm options={options} defaultValues={{ ...emptyContact, ...defaults }} onDone={close} />
      )}
    />
  );
}

/** Edit / delete for one contact: icons in tables, buttons on the detail page. */
export function ContactActions({
  contact,
  options,
  permissions,
  variant = "icons",
}: {
  contact: { id: string; name: string; values: ContactInput };
  options: ContactFormOptions;
  permissions: Permissions;
  variant?: "icons" | "buttons";
}) {
  const w = useWords();
  return (
    <EntityActions
      name={contact.name}
      editTitle={`Edit ${w.contact.oneLower}`}
      renderEditForm={(close) => (
        <ContactForm contactId={contact.id} defaultValues={contact.values} options={options} onDone={close} />
      )}
      onDelete={() => deleteContact(contact.id)}
      deleteDescription={`This ${w.contact.oneLower} will be permanently removed. This can't be undone.`}
      permissions={permissions}
      variant={variant}
    />
  );
}
