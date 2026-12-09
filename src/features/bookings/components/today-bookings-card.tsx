import Link from "next/link";
import { ArrowRight, CalendarDays, Coffee } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTimeRange } from "@/lib/dates";
import type { Booking } from "../queries";
import { BookingChip } from "./booking-chip";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { CardListSkeleton } from "@/components/shared/skeletons/card-list-skeleton";

/** Dashboard card: my bookings today, in time order. Needs a <BookingProvider>. */
export function TodayBookingsCard({ rows, timeZone }: { rows: Booking[]; timeZone: string | undefined }) {
  const open = rows.filter((b) => b.status === "scheduled").length;
  return (
    <PendingRegion>
      <Card>
        <CardHeader>
          <span className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
            <CalendarDays className="size-5" />
          </span>
          <CardTitle>Today&apos;s bookings</CardTitle>
          <CardDescription>
            {rows.length ? `${open} still to go${rows.length > open ? `, ${rows.length - open} done` : ""}.` : "Your visits and meetings for today show up here."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PendingContent fallback={<CardListSkeleton rows={Math.max(1, rows.length)} />}>
            {rows.length ? (
              <ul className="grid gap-2">
                {rows.map((b) => (
                  <li key={b.id}>
                    <BookingChip booking={b} className="px-3 py-2 text-sm">
                      <span className="block truncate font-medium">{b.title}</span>
                      <span className="block truncate text-xs opacity-80">
                        {formatTimeRange(b.starts_at, b.ends_at, timeZone)}
                        {b.contact ? ` · ${b.contact.full_name}` : ""}
                        {b.location ? ` · ${b.location}` : ""}
                      </span>
                    </BookingChip>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <Coffee className="size-4" aria-hidden /> Nothing booked today.
              </p>
            )}
          </PendingContent>
          <Link href="/calendar" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Open calendar <ArrowRight />
          </Link>
        </CardContent>
      </Card>
    </PendingRegion>
  );
}
