"use client";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import type { Permissions } from "@/lib/permissions";
import { deleteContact } from "../actions";
import { emptyContact, type ContactInput } from "../schemas";
import { ContactForm, type ContactFormOptions } from "./contact-form";

/** "Add contact" button + side panel. `defaults` pre-fills fields (e.g. the company on a company page). */
export function AddContactButton({
  options,
  defaults,
  label = "Add contact",
}: {
  options: ContactFormOptions;
  defaults?: Partial<ContactInput>;
  label?: string;
}) {
  return (
    <CreateButton
      label={label}
      title="Add contact"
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
  return (
    <EntityActions
      name={contact.name}
      editTitle="Edit contact"
      renderEditForm={(close) => (
        <ContactForm contactId={contact.id} defaultValues={contact.values} options={options} onDone={close} />
      )}
      onDelete={() => deleteContact(contact.id)}
      deleteDescription="This contact will be permanently removed. This can't be undone."
      permissions={permissions}
      variant={variant}
    />
  );
}
