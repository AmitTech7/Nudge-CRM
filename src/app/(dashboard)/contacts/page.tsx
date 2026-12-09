import { Suspense } from "react";
import type { Metadata } from "next";
import { PendingLink } from "@/components/shared/pending/pending-link";
import { Users } from "lucide-react";

import { ActiveTagFilter } from "@/components/shared/active-tag-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { ListSkeleton } from "@/components/shared/list-skeleton";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { ExportButton } from "@/components/shared/export-button";
import { ImportButton } from "@/features/import/components/import-button";
import { AddContactButton } from "@/features/contacts/components/contact-actions";
import { ContactsTable } from "@/features/contacts/components/contacts-table";
import { loadContactFormOptions } from "@/features/contacts/options";
import { listContacts } from "@/features/contacts/queries";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { parseListParams } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getWords()).contact.many };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Contacts searchParams={searchParams} />
    </Suspense>
  );
}

async function Contacts({ searchParams }: { searchParams: SearchParams }) {
  const params = parseListParams(await searchParams);
  const [{ organization, role }, w] = await Promise.all([requireOrganization(), getWords()]);
  const permissions = permissionsFor(role, "contacts");
  const [{ rows, total, page }, options] = await Promise.all([
    listContacts(organization.id, params),
    loadContactFormOptions(organization.id, organization.currency),
  ]);
  const filtered = Boolean(params.q || params.tag);

  return (
    <PendingRegion>
      <div className="space-y-6">
        <PageHeader
          title={w.contact.many}
          description="Everyone you sell to, book or follow up with."
          action={
            <>
              {role === "admin" && total > 0 ? <ExportButton pathname="/contacts" params={{ q: params.q, tag: params.tag }} /> : null}
              {role === "admin" ? <ImportButton kind="contacts" customFields={options.customFields} /> : null}
              {permissions.canCreate ? <AddContactButton options={options} /> : null}
            </>
          }
        />

        {total > 0 || filtered ? (
          <ListToolbar
            searchPlaceholder="Search name, email or phone"
            filters={<ActiveTagFilter pathname="/contacts" tag={params.tag} q={params.q} />}
            clearHref={filtered ? "/contacts" : null}
          />
        ) : null}

        <PendingContent fallback={<TableSkeleton />}>
          <ContactsTable
            rows={rows}
            options={options}
            permissions={permissions}
            pagination={{ pathname: "/contacts", params: { q: params.q, tag: params.tag }, page, total, noun: w.contact.manyLower }}
            empty={
              filtered ? (
                <EmptyState
                  icon={Users}
                  title={`No ${w.contact.manyLower} match`}
                  description="Try a different search or clear the filters."
                  action={<PendingLink href="/contacts" className={buttonVariants({ variant: "outline", size: "lg" })}>Clear filters</PendingLink>}
                />
              ) : (
                <EmptyState
                  icon={Users}
                  title={`No ${w.contact.manyLower} yet`}
                  description={`Add your first ${w.contact.oneLower} to start tracking follow-ups, ${w.deal.manyLower} and bookings.`}
                  action={permissions.canCreate ? <AddContactButton options={options} label={`Add your first ${w.contact.oneLower}`} /> : undefined}
                />
              )
            }
          />
        </PendingContent>
      </div>
    </PendingRegion>
  );
}
