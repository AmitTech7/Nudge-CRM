import { CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeader } from "@/components/shared/section-header";
import type { Permissions } from "@/lib/permissions";
import { loadBookingFormOptions } from "../options";
import { listBookingsFor } from "../queries";
import type { BookingInput } from "../schemas";
import { AddBookingButton } from "./booking-actions";
import { BookingProvider } from "./booking-context";
import { BookingsTable } from "./bookings-table";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { TableSkeleton } from "@/components/shared/data-table/table-skeleton";

/**
 * "Bookings" block on a contact or deal page: upcoming first, then past (`?bookingsPage=`),
 * and "Book a visit" pre-filled with the contact / deal.
 */
export async function BookingsSection({
  link,
  defaults,
  scope,
  permissions,
  pathname,
  page,
  params = {},
  emptyDescription,
}: {
  link: { contactId: string } | { dealId: string };
  defaults: Partial<BookingInput>;
  scope: { organizationId: string; userId: string; today: string; timeZone: string | undefined };
  permissions: Permissions;
  pathname: string;
  page: number;
  /** Other URL params to keep when paging. */
  params?: Record<string, string | undefined>;
  emptyDescription: string;
}) {
  const [bookings, options] = await Promise.all([
    listBookingsFor(link, page),
    loadBookingFormOptions(scope.organizationId, scope.userId, scope.today, scope.timeZone),
  ]);
  const add = (label: string, variant?: "outline") =>
    permissions.canCreate ? <AddBookingButton defaults={defaults} label={label} variant={variant} /> : undefined;

  return (
    <BookingProvider options={options} permissions={permissions}>
      <PendingRegion>
        <section className="space-y-4" aria-labelledby="bookings-section">
          <SectionHeader id="bookings-section" title="Bookings" action={bookings.total ? add("Book", "outline") : undefined} />
          <PendingContent fallback={<TableSkeleton rows={3} columns={5} />}>
            <BookingsTable
              rows={bookings.rows}
              owners={options.owners}
              today={scope.today}
              timeZone={scope.timeZone}
              hideContact={"contactId" in link}
              pagination={{ pathname, params, page: bookings.page, total: bookings.total, pageParam: "bookingsPage", noun: "bookings" }}
              empty={<EmptyState icon={CalendarDays} title="Nothing booked yet" description={emptyDescription} action={add("Book a visit")} />}
            />
          </PendingContent>
        </section>
      </PendingRegion>
    </BookingProvider>
  );
}
