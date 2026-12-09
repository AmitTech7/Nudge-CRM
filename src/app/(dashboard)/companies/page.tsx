import { Suspense } from "react";
import type { Metadata } from "next";
import { PendingLink } from "@/components/shared/pending/pending-link";
import { Building2 } from "lucide-react";

import { ActiveTagFilter } from "@/components/shared/active-tag-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { ListSkeleton } from "@/components/shared/list-skeleton";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { CompaniesTable } from "@/features/companies/components/companies-table";
import { ExportButton } from "@/components/shared/export-button";
import { ImportButton } from "@/features/import/components/import-button";
import { AddCompanyButton } from "@/features/companies/components/company-actions";
import { listCompanies } from "@/features/companies/queries";
import { loadCompanyFormOptions } from "@/features/companies/options";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { parseListParams } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getWords()).company.many };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CompaniesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Companies searchParams={searchParams} />
    </Suspense>
  );
}

async function Companies({ searchParams }: { searchParams: SearchParams }) {
  const params = parseListParams(await searchParams);
  const [{ organization, role }, w] = await Promise.all([requireOrganization(), getWords()]);
  const permissions = permissionsFor(role, "companies");
  const [{ rows, total, page }, companyOptions] = await Promise.all([
    listCompanies(organization.id, params),
    loadCompanyFormOptions(organization.id, organization.currency),
  ]);
  const filtered = Boolean(params.q || params.tag);

  return (
    <PendingRegion>
      <div className="space-y-6">
        <PageHeader
          title={w.company.many}
          description="Businesses and accounts you work with."
          action={
            <>
              {role === "admin" && total > 0 ? <ExportButton pathname="/companies" params={{ q: params.q, tag: params.tag }} /> : null}
              {role === "admin" ? <ImportButton kind="companies" customFields={companyOptions.customFields} /> : null}
              {permissions.canCreate ? <AddCompanyButton options={companyOptions} /> : null}
            </>
          }
        />

        {total > 0 || filtered ? (
          <ListToolbar
            searchPlaceholder="Search name, email, phone or website"
            filters={<ActiveTagFilter pathname="/companies" tag={params.tag} q={params.q} />}
            clearHref={filtered ? "/companies" : null}
          />
        ) : null}

        <PendingContent fallback={<TableSkeleton />}>
          <CompaniesTable
            rows={rows}
            options={companyOptions}
            permissions={permissions}
            pagination={{ pathname: "/companies", params: { q: params.q, tag: params.tag }, page, total, noun: w.company.manyLower }}
            empty={
              filtered ? (
                <EmptyState
                  icon={Building2}
                  title={`No ${w.company.manyLower} match`}
                  description="Try a different search or clear the filters."
                  action={<PendingLink href="/companies" className={buttonVariants({ variant: "outline", size: "lg" })}>Clear filters</PendingLink>}
                />
              ) : (
                <EmptyState
                  icon={Building2}
                  title={`No ${w.company.manyLower} yet`}
                  description={`Add the businesses you work with, then link your ${w.contact.manyLower} to them.`}
                  action={permissions.canCreate ? <AddCompanyButton options={companyOptions} /> : undefined}
                />
              )
            }
          />
        </PendingContent>
      </div>
    </PendingRegion>
  );
}
