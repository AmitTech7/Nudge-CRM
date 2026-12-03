import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";

import { ActiveTagFilter } from "@/components/shared/active-tag-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { ListSkeleton } from "@/components/shared/list-skeleton";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { AddContactButton } from "@/features/contacts/components/contact-actions";
import { ContactsTable } from "@/features/contacts/components/contacts-table";
import { loadContactFormOptions } from "@/features/contacts/options";
import { listContacts } from "@/features/contacts/queries";
import { requireOrganization } from "@/features/organizations/queries";
import { parseListParams } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";

export const metadata: Metadata = { title: "Contacts" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ListSkeleton title="Contacts" />}>
      <Contacts searchParams={searchParams} />
    </Suspense>
  );
}

async function Contacts({ searchParams }: { searchParams: SearchParams }) {
  const params = parseListParams(await searchParams);
  const { organization, role } = await requireOrganization();
  const permissions = permissionsFor(role, "contacts");
  const [{ rows, total, page }, options] = await Promise.all([
    listContacts(organization.id, params),
    loadContactFormOptions(organization.id),
  ]);
  const filtered = Boolean(params.q || params.tag);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contacts"
        description="Everyone you sell to, book or follow up with."
        action={permissions.canCreate ? <AddContactButton options={options} /> : null}
      />

      {total > 0 || filtered ? (
        <ListToolbar
          searchPlaceholder="Search name, email or phone"
          filters={<ActiveTagFilter pathname="/contacts" tag={params.tag} q={params.q} />}
          clearHref={filtered ? "/contacts" : null}
        />
      ) : null}

      <ContactsTable
        rows={rows}
        options={options}
        permissions={permissions}
        pagination={{ pathname: "/contacts", params: { q: params.q, tag: params.tag }, page, total, noun: "contacts" }}
        empty={
          filtered ? (
            <EmptyState
              icon={Users}
              title="No contacts match"
              description="Try a different search or clear the filters."
              action={<Link href="/contacts" className={buttonVariants({ variant: "outline", size: "lg" })}>Clear filters</Link>}
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No contacts yet"
              description="Add your first contact to start tracking follow-ups, deals and bookings."
              action={permissions.canCreate ? <AddContactButton options={options} label="Add your first contact" /> : undefined}
            />
          )
        }
      />
    </div>
  );
}
