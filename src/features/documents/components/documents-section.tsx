import Link from "next/link";
import { getWords } from "@/features/organizations/queries";
import { FileImage, FileSpreadsheet, FileText, FileType, FolderOpen, Handshake, type LucideIcon } from "lucide-react";

import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import type { Option } from "@/components/shared/option-select";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { SectionHeader } from "@/components/shared/section-header";
import { loadOwnerOptions } from "@/features/contacts/options";
import { formatDay, zonedParts } from "@/lib/dates";
import { can, canChangeOwn } from "@/lib/permissions";
import type { MemberRole } from "@/types";
import { formatBytes, isPreviewable, kindOfMime, type FileKind } from "../file-types";
import { listDocumentsFor, type DocumentRow } from "../queries";
import type { DocumentLink } from "../schemas";
import { documentHref } from "../links";
import { DocumentActions } from "./document-actions";
import { DocumentDropArea, UploadDocumentsButton } from "./upload-documents";

const kindIcon: Record<FileKind, LucideIcon> = {
  pdf: FileText,
  image: FileImage,
  doc: FileType,
  sheet: FileSpreadsheet,
  text: FileText,
};

const kindLabel: Record<FileKind, string> = { pdf: "PDF", image: "Image", doc: "Word", sheet: "Spreadsheet", text: "Text" };

/**
 * "Documents" block on a contact, company or deal page (`?documentsPage=`, 10 per page).
 * Upload with the button or by dropping files on the section. A contact's list includes
 * files on their deals (tagged with the deal).
 */
export async function DocumentsSection({
  link,
  viewer,
  pathname,
  page,
  params = {},
  dealOptions = [],
}: {
  link: DocumentLink;
  viewer: { userId: string; role: MemberRole; organizationId: string; timeZone: string | undefined };
  pathname: string;
  page: number;
  params?: Record<string, string | undefined>;
  /** Contact page: their deals, to attach a file to one of them. */
  dealOptions?: Option[];
}) {
  const [docs, owners, w] = await Promise.all([listDocumentsFor(link, page), loadOwnerOptions(viewer.organizationId), getWords()]);
  const people = new Map(owners.map((o) => [o.value, o.label]));
  const canUpload = can(viewer.role, "create", "documents");
  const onContact = "contactId" in link;

  const columns: Column<DocumentRow>[] = [
    {
      id: "file",
      header: "File",
      className: "min-w-48",
      cell: (d) => {
        const kind = kindOfMime(d.mime_type);
        const Icon = kindIcon[kind];
        const preview = isPreviewable(d.mime_type);
        return (
          <div className="flex min-w-0 items-start gap-2.5">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <a
                href={documentHref(d.id, !preview)}
                target={preview ? "_blank" : undefined}
                rel={preview ? "noopener" : undefined}
                className="block font-medium break-all whitespace-normal hover:text-primary hover:underline"
              >
                {d.name}
                {preview ? <span className="sr-only"> (opens in a new tab)</span> : null}
              </a>
              <p className="text-xs text-muted-foreground">
                {kindLabel[kind]} · {formatBytes(d.size_bytes)}
              </p>
            </div>
          </div>
        );
      },
    },
    ...(onContact
      ? [
          {
            id: "deal",
            header: w.deal.one,
            hideBelow: "md",
            cell: (d: DocumentRow) =>
              d.deal ? (
                <Link
                  href={`/deals/${d.deal.id}`}
                  className="inline-flex max-w-48 items-center gap-1 truncate rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground hover:text-primary"
                >
                  <Handshake className="size-3 shrink-0" aria-hidden />
                  <span className="truncate">{d.deal.title}</span>
                </Link>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          } satisfies Column<DocumentRow>,
        ]
      : []),
    {
      id: "uploaded",
      header: "Uploaded",
      hideBelow: "sm",
      className: "whitespace-nowrap",
      cell: (d) => (
        <div className="text-sm">
          <p>{formatDay(zonedParts(d.created_at, viewer.timeZone).date, { short: true })}</p>
          <p className="text-xs text-muted-foreground">
            {d.created_by === viewer.userId ? "You" : d.created_by ? (people.get(d.created_by) ?? "Former member") : "—"}
          </p>
        </div>
      ),
    },
  ];

  return (
    <PendingRegion>
      <DocumentDropArea enabled={canUpload} organizationId={viewer.organizationId} link={link} dealOptions={dealOptions}>
        <section className="space-y-4" aria-labelledby="documents-section">
          <SectionHeader
            id="documents-section"
            title="Documents"
            action={canUpload && docs.total ? <UploadDocumentsButton variant="outline" /> : undefined}
          />
          <PendingContent fallback={<TableSkeleton rows={3} columns={3} />}>
            <DataTable
              caption="Documents"
              columns={columns}
              rows={docs.rows}
              rowKey={(d) => d.id}
              actions={(d) => {
                const mine = d.created_by === viewer.userId;
                return (
                  <DocumentActions
                    document={{ id: d.id, name: d.name }}
                    canEdit={canChangeOwn(viewer.role, "update", "documents", mine)}
                    canDelete={canChangeOwn(viewer.role, "delete", "documents", mine)}
                  />
                );
              }}
              pagination={{ pathname, params, page: docs.page, total: docs.total, pageParam: "documentsPage", noun: "files" }}
              empty={
                <EmptyState
                  icon={FolderOpen}
                  title="No documents yet"
                  description={
                    canUpload
                      ? "Upload ID proofs, agreements, invoices or photos, or drop files here. Up to 10 MB each."
                      : "Files your team uploads show up here."
                  }
                  action={canUpload ? <UploadDocumentsButton label="Upload files" /> : undefined}
                />
              }
            />
          </PendingContent>
        </section>
      </DocumentDropArea>
    </PendingRegion>
  );
}
