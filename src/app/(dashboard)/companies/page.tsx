import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";

import { ActiveTagFilter } from "@/components/shared/active-tag-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { ListSkeleton } from "@/components/shared/list-skeleton";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { CompaniesTable } from "@/features/companies/components/companies-table";
import { AddCompanyButton } from "@/features/companies/components/company-actions";
import { listCompanies } from "@/features/companies/queries";
import { loadOwnerOptions } from "@/features/contacts/options";
import { requireOrganization } from "@/features/organizations/queries";
import { parseListParams } from "@/lib/list-params";
import { permissionsFor } from "@/lib/permissions";

export const metadata: Metadata = { title: "Companies" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CompaniesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ListSkeleton title="Companies" />}>
      <Companies searchParams={searchParams} />
    </Suspense>
  );
}

async function Companies({ searchParams }: { searchParams: SearchParams }) {
  const params = parseListParams(await searchParams);
  const { organization, role } = await requireOrganization();
  const permissions = permissionsFor(role, "companies");
  const [{ rows, total, page }, ownerOptions] = await Promise.all([
    listCompanies(organization.id, params),
    loadOwnerOptions(organization.id),
  ]);
  const filtered = Boolean(params.q || params.tag);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Companies"
        description="Businesses and accounts you work with."
        action={permissions.canCreate ? <AddCompanyButton ownerOptions={ownerOptions} /> : null}
      />

      {total > 0 || filtered ? (
        <ListToolbar
          searchPlaceholder="Search name, email, phone or website"
          filters={<ActiveTagFilter pathname="/companies" tag={params.tag} q={params.q} />}
          clearHref={filtered ? "/companies" : null}
        />
      ) : null}

      <CompaniesTable
        rows={rows}
        ownerOptions={ownerOptions}
        permissions={permissions}
        pagination={{ pathname: "/companies", params: { q: params.q, tag: params.tag }, page, total, noun: "companies" }}
        empty={
          filtered ? (
            <EmptyState
              icon={Building2}
              title="No companies match"
              description="Try a different search or clear the filters."
              action={<Link href="/companies" className={buttonVariants({ variant: "outline", size: "lg" })}>Clear filters</Link>}
            />
          ) : (
            <EmptyState
              icon={Building2}
              title="No companies yet"
              description="Add the businesses you work with, then link your contacts to them."
              action={permissions.canCreate ? <AddCompanyButton ownerOptions={ownerOptions} /> : undefined}
            />
          )
        }
      />
    </div>
  );
}
