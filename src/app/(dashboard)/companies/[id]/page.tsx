import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Building2, Globe, Handshake, Mail, MapPin, Phone, UserRound, Users } from "lucide-react";

import { BackLink } from "@/components/shared/back-link";
import { DetailRow } from "@/components/shared/detail-row";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeader } from "@/components/shared/section-header";
import { TagBadges } from "@/components/shared/tag-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CompanyActions } from "@/features/companies/components/company-actions";
import { getCompany } from "@/features/companies/queries";
import { companyToInput } from "@/features/companies/to-input";
import { AddContactButton } from "@/features/contacts/components/contact-actions";
import { ContactsTable } from "@/features/contacts/components/contacts-table";
import { loadContactFormOptions } from "@/features/contacts/options";
import { listContactsForCompany } from "@/features/contacts/queries";
import { AddDealButton } from "@/features/deals/components/deal-actions";
import { DealsTable } from "@/features/deals/components/deals-table";
import { loadDealFormOptions } from "@/features/deals/options";
import { listDealsFor } from "@/features/deals/queries";
import { requireOrganization } from "@/features/organizations/queries";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { parsePage } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CompanyPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <BackLink href="/companies" label="All companies" />
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <CompanyDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CompanyDetail({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const contactsPage = parsePage(sp, "contactsPage");
  const dealsPage = parsePage(sp, "dealsPage");
  const { organization, role } = await requireOrganization();
  const company = await getCompany(id);
  if (!company) notFound();

  const [contacts, options, deals, pipeline] = await Promise.all([
    listContactsForCompany(company.id, contactsPage),
    loadContactFormOptions(organization.id),
    listDealsFor({ companyId: company.id }, dealsPage),
    getDefaultPipeline(organization.id),
  ]);
  const dealOptions = await loadDealFormOptions(organization.id, pipeline?.stages ?? [], organization.currency);

  const companyPermissions = permissionsFor(role, "companies");
  const contactPermissions = permissionsFor(role, "contacts");
  const dealPermissions = permissionsFor(role, "deals");

  // Keep the other list's page when paging one of them.
  const pathname = `/companies/${company.id}`;
  const keep = (param: string, page: number) => (page > 1 ? { [param]: String(page) } : {});

  const addContact = (label?: string) =>
    contactPermissions.canCreate ? <AddContactButton options={options} defaults={{ companyId: company.id }} label={label} /> : undefined;

  // A deal needs a contact, so only offer it when someone works here.
  const canAddDeal = dealPermissions.canCreate && dealOptions.stages.length > 0 && contacts.total > 0;
  const onlyContact = contacts.total === 1 ? contacts.rows[0]?.id ?? "" : "";
  const addDeal = (label?: string, variant?: "outline") =>
    canAddDeal ? (
      <AddDealButton options={dealOptions} defaults={{ companyId: company.id, contactId: onlyContact }} label={label} variant={variant} />
    ) : undefined;

  const owner = options.owners.find((o) => o.value === company.owner_id)?.label;
  const website = company.website
    ? company.website.startsWith("http") ? company.website : `https://${company.website}`
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden>
            <Building2 className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{company.name}</h1>
            <p className="text-sm text-muted-foreground">
              {contacts.total} {contacts.total === 1 ? "contact" : "contacts"} · {deals.total} {deals.total === 1 ? "deal" : "deals"}
            </p>
          </div>
        </div>
        <CompanyActions
          variant="buttons"
          company={{ id: company.id, name: company.name, values: companyToInput(company) }}
          ownerOptions={options.owners}
          permissions={companyPermissions}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <DetailRow icon={Mail} label="Email">
                {company.email ? <a href={`mailto:${company.email}`} className="hover:underline">{company.email}</a> : null}
              </DetailRow>
              <DetailRow icon={Phone} label="Phone">
                {company.phone ? <a href={`tel:${company.phone}`} className="hover:underline">{company.phone}</a> : null}
              </DetailRow>
              <DetailRow icon={Globe} label="Website">
                {website ? <a href={website} target="_blank" rel="noopener noreferrer" className="hover:underline">{company.website}</a> : null}
              </DetailRow>
              <DetailRow icon={MapPin} label="Address">{company.address}</DetailRow>
              <DetailRow icon={UserRound} label="Owner">{owner}</DetailRow>
              <div>
                <dt className="mb-1 text-muted-foreground">Tags</dt>
                <dd><TagBadges tags={company.tags} filterHref="/companies" /></dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-8 lg:col-span-2">
          <section className="space-y-4" aria-labelledby="company-contacts">
            <SectionHeader id="company-contacts" title="Contacts" action={contacts.total ? addContact() : undefined} />
            <ContactsTable
              rows={contacts.rows}
              options={options}
              permissions={contactPermissions}
              hideCompany
              pagination={{
                pathname,
                params: keep("dealsPage", deals.page),
                page: contacts.page,
                total: contacts.total,
                pageParam: "contactsPage",
                noun: "contacts",
              }}
              empty={
                <EmptyState
                  icon={Users}
                  title="No contacts at this company"
                  description="Add the people you deal with here."
                  action={addContact()}
                />
              }
            />
          </section>

          <section className="space-y-4" aria-labelledby="company-deals">
            <SectionHeader id="company-deals" title="Deals" action={deals.total ? addDeal(undefined, "outline") : undefined} />
            <DealsTable
              rows={deals.rows}
              options={dealOptions}
              permissions={dealPermissions}
              showContact
              pagination={{
                pathname,
                params: keep("contactsPage", contacts.page),
                page: deals.page,
                total: deals.total,
                pageParam: "dealsPage",
                noun: "deals",
              }}
              empty={
                <EmptyState
                  icon={Handshake}
                  title="No deals with this company"
                  description={contacts.total ? "Deals for anyone at this company show up here." : "Add a contact first, then create a deal for them."}
                  action={addDeal("Add a deal")}
                />
              }
            />
          </section>
        </div>
      </div>
    </div>
  );
}
