import Link from "next/link";
import { getWords } from "@/features/organizations/queries";
import { OwnerCell, ownerMap } from "@/components/shared/data-table/cells";
import { DataTable, type Column } from "@/components/shared/data-table/data-table";
import type { Option } from "@/components/shared/option-select";
import type { PaginationProps } from "@/components/shared/pagination";
import { formatTimeRange, relativeDay, weekdayShort, zonedParts } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { bookingDotClass } from "../booking-style";
import type { BookingRow } from "../queries";
import { bookingStatusLabel, bookingTypeInfo, type BookingStatus } from "../schemas";
import { BookingActions } from "./booking-actions";

const statusClass: Record<BookingStatus, string> = {
  scheduled: "bg-primary/10 text-primary",
  done: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground line-through",
  no_show: "bg-destructive/10 text-destructive",
};

/** Bookings list for the calendar's List view and the contact / deal pages. Needs a <BookingProvider>. */
export async function BookingsTable({
  rows,
  owners,
  today,
  timeZone,
  pagination,
  empty,
  hideContact = false,
}: {
  rows: BookingRow[];
  owners: Option[];
  today: string;
  timeZone: string | undefined;
  pagination?: PaginationProps;
  empty?: React.ReactNode;
  /** On a contact page the contact column is redundant. */
  hideContact?: boolean;
}) {
  const w = await getWords();
  const people = ownerMap(owners);
  const columns: Column<BookingRow>[] = [
    {
      id: "when",
      header: "When",
      className: "whitespace-nowrap",
      cell: (b) => {
        const day = zonedParts(b.starts_at, timeZone).date;
        return (
          <div className="text-sm">
            <div className="font-medium">
              {weekdayShort(day)}, {relativeDay(day, today)}
            </div>
            <div className="text-muted-foreground tabular-nums">{formatTimeRange(b.starts_at, b.ends_at, timeZone)}</div>
          </div>
        );
      },
    },
    {
      id: "booking",
      header: "Booking",
      className: "min-w-48",
      cell: (b) => (
        <div className="min-w-0">
          <p className={cn("flex items-center gap-2 font-medium whitespace-normal", b.status === "cancelled" && "text-muted-foreground line-through")}>
            <span className={cn("size-2 shrink-0 rounded-full", bookingDotClass(b.type))} aria-hidden />
            {b.title}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {bookingTypeInfo(b.type).label}
            {b.location ? ` · ${b.location}` : ""}
          </p>
        </div>
      ),
    },
    ...(hideContact
      ? []
      : [
          {
            id: "with",
            header: "With",
            hideBelow: "md",
            cell: (b: BookingRow) => (
              <div className="grid text-sm">
                <Link href={`/contacts/${b.contact_id}`} className="truncate hover:text-primary hover:underline">
                  {b.contact?.full_name ?? w.contact.one}
                </Link>
                {b.deal ? (
                  <Link href={`/deals/${b.deal.id}`} className="truncate text-muted-foreground hover:text-primary hover:underline">
                    {b.deal.title}
                  </Link>
                ) : null}
              </div>
            ),
          } satisfies Column<BookingRow>,
        ]),
    {
      id: "who",
      header: "Who's going",
      hideBelow: "lg",
      cell: (b) => <OwnerCell ownerId={b.assignee_id} owners={people} />,
    },
    {
      id: "status",
      header: "Status",
      cell: (b) => (
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", statusClass[b.status])}>
          {bookingStatusLabel(b.status)}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      caption="Bookings"
      columns={columns}
      rows={rows}
      rowKey={(b) => b.id}
      actions={(b) => <BookingActions booking={b} />}
      pagination={pagination}
      empty={empty}
    />
  );
}
