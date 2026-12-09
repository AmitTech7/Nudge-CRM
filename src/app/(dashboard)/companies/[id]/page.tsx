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
import { loadCompanyFormOptions } from "@/features/companies/options";
import { CustomFieldValues } from "@/features/custom-fields/components/custom-value";
import { AddContactButton } from "@/features/contacts/components/contact-actions";
import { ContactsTable } from "@/features/contacts/components/contacts-table";
import { loadContactFormOptions } from "@/features/contacts/options";
import { listContactsForCompany } from "@/features/contacts/queries";
import { AddDealButton } from "@/features/deals/components/deal-actions";
import { DealsTable } from "@/features/deals/components/deals-table";
import { loadDealFormOptions } from "@/features/deals/options";
import { listDealsFor } from "@/features/deals/queries";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { getDefaultPipeline } from "@/features/pipelines/queries";
import { parsePage } from "@/lib/list-params";
import { getUserTimeZone } from "@/lib/user-today";
import { DocumentsSection } from "@/features/documents/components/documents-section";
import { countOf } from "@/lib/labels";
import { permissionsFor } from "@/lib/permissions";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { DetailsSkeleton } from "@/components/shared/skeletons/details-skeleton";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CompanyPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<Skeleton className="h-5 w-28" />}>
        <AllCompaniesLink />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <CompanyDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AllCompaniesLink() {
  const w = await getWords();
  return <BackLink href="/companies" label={`All ${w.company.manyLower}`} />;
}

async function CompanyDetail({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const contactsPage = parsePage(sp, "contactsPage");
  const dealsPage = parsePage(sp, "dealsPage");
  const documentsPage = parsePage(sp, "documentsPage");
  const [{ user, organization, role }, timeZone, w] = await Promise.all([requireOrganization(), getUserTimeZone(), getWords()]);
  const company = await getCompany(id);
  if (!company) notFound();

  const [contacts, options, deals, pipeline, companyOptions] = await Promise.all([
    listContactsForCompany(company.id, contactsPage),
    loadContactFormOptions(organization.id, organization.currency),
    listDealsFor({ companyId: company.id }, dealsPage),
    getDefaultPipeline(organization.id),
    loadCompanyFormOptions(organization.id, organization.currency),
  ]);
  const dealOptions = await loadDealFormOptions(organization.id, pipeline?.stages ?? [], organization.currency);

  const companyPermissions = permissionsFor(role, "companies");
  const contactPermissions = permissionsFor(role, "contacts");
  const dealPermissions = permissionsFor(role, "deals");

  // Keep the other lists' pages when paging one of them.
  const pathname = `/companies/${company.id}`;
  const keep = (param: string, page: number) => (page > 1 ? { [param]: String(page) } : {});
  const keepDocuments = keep("documentsPage", documentsPage);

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
    <PendingRegion>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden>
              <Building2 className="size-6" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{company.name}</h1>
              <p className="text-sm text-muted-foreground">
                {countOf(contacts.total, w.contact)} · {countOf(deals.total, w.deal)}
              </p>
            </div>
          </div>
          <CompanyActions
            variant="buttons"
            company={{ id: company.id, name: company.name, values: companyToInput(company, companyOptions.customFields) }}
            options={companyOptions}
            permissions={companyPermissions}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <PendingContent fallback={<DetailsSkeleton />}>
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
                <div className="mt-4">
                  <CustomFieldValues fields={companyOptions.customFields} data={company.custom_data} currency={organization.currency} />
                </div>
              </CardContent>
            </PendingContent>
          </Card>

          <div className="space-y-8 lg:col-span-2">
            <PendingRegion>
              <section className="space-y-4" aria-labelledby="company-contacts">
                <SectionHeader id="company-contacts" title={w.contact.many} action={contacts.total ? addContact() : undefined} />
                <PendingContent fallback={<TableSkeleton rows={3} />}>
                  <ContactsTable
                    rows={contacts.rows}
                    options={options}
                    permissions={contactPermissions}
                    hideCompany
                    pagination={{
                      pathname,
                      params: { ...keep("dealsPage", deals.page), ...keepDocuments },
                      page: contacts.page,
                      total: contacts.total,
                      pageParam: "contactsPage",
                      noun: w.contact.manyLower,
                    }}
                    empty={
                      <EmptyState
                        icon={Users}
                        title={`No ${w.contact.manyLower} at this ${w.company.oneLower}`}
                        description="Add the people you deal with here."
                        action={addContact()}
                      />
                    }
                  />
                </PendingContent>
              </section>
            </PendingRegion>

            <PendingRegion>
              <section className="space-y-4" aria-labelledby="company-deals">
                <SectionHeader id="company-deals" title={w.deal.many} action={deals.total ? addDeal(undefined, "outline") : undefined} />
                <PendingContent fallback={<TableSkeleton rows={3} />}>
                  <DealsTable
                    rows={deals.rows}
                    options={dealOptions}
                    permissions={dealPermissions}
                    showContact
                    pagination={{
                      pathname,
                      params: { ...keep("contactsPage", contacts.page), ...keepDocuments },
                      page: deals.page,
                      total: deals.total,
                      pageParam: "dealsPage",
                      noun: w.deal.manyLower,
                    }}
                    empty={
                      <EmptyState
                        icon={Handshake}
                        title={`No ${w.deal.manyLower} with this ${w.company.oneLower}`}
                        description={
                          contacts.total
                            ? `${w.deal.many} for anyone at this ${w.company.oneLower} show up here.`
                            : `Add ${w.contact.aOne} first, then create ${w.deal.aOne} for them.`
                        }
                        action={addDeal(`Add ${w.deal.aOne}`)}
                      />
                    }
                  />
                </PendingContent>
              </section>
            </PendingRegion>

            <DocumentsSection
              link={{ companyId: company.id }}
              viewer={{ userId: user.id, role, organizationId: organization.id, timeZone }}
              pathname={pathname}
              page={documentsPage}
              params={{ ...keep("contactsPage", contacts.page), ...keep("dealsPage", deals.page) }}
            />
          </div>
        </div>
      </div>
    </PendingRegion>
  );
}
