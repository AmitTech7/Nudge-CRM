"use client";

import { useState } from "react";
import { useWords } from "@/components/shared/words-provider";
import Link from "next/link";
import { CalendarClock, Handshake, MapPin, Pencil, RotateCcw, StickyNote, Trash2, UserRound, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DetailRow } from "@/components/shared/detail-row";
import { FormSheet } from "@/components/shared/form-sheet";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { Button } from "@/components/ui/button";
import { formatDay, formatTimeRange, weekdayShort, zonedParts } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { deleteBooking } from "../actions";
import { bookingChipClass } from "../booking-style";
import type { BookingRow } from "../queries";
import { bookingStatusLabel, bookingTypeInfo } from "../schemas";
import { bookingToInput } from "../to-input";
import { outcomeActions, useSetStatus } from "./booking-actions";
import { useBookingContext } from "./booking-context";
import { BookingForm } from "./booking-form";

/**
 * A booking on the calendar. Clicking it opens a panel with the details, the outcome buttons
 * (done / no-show / cancel, or Undo) and Edit / Delete.
 */
export function BookingChip({
  booking,
  className,
  children,
}: {
  booking: BookingRow;
  className?: string;
  /** What the chip shows (time + title by default). */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { options } = useBookingContext();
  const label = `${booking.title}, ${formatTimeRange(booking.starts_at, booking.ends_at, options.timeZone)}, ${bookingStatusLabel(booking.status)}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title={label}
        className={cn(
          "w-full min-w-0 rounded-md px-1.5 py-0.5 text-left text-xs transition-colors hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          bookingChipClass(booking.type, booking.status),
          className
        )}
      >
        {children ?? (
          <span className="flex min-w-0 items-center gap-1">
            <span className="shrink-0 tabular-nums opacity-80">{zonedParts(booking.starts_at, options.timeZone).time}</span>
            <span className="truncate font-medium">{booking.title}</span>
          </span>
        )}
      </button>
      <BookingSheet booking={booking} open={open} onOpenChange={setOpen} />
    </>
  );
}

function BookingSheet({ booking: b, open, onOpenChange }: { booking: BookingRow; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { options, permissions } = useBookingContext();
  const w = useWords();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { pending, set } = useSetStatus(b.id);
  const run = useRegionAction();

  const day = zonedParts(b.starts_at, options.timeZone).date;
  const assignee = b.assignee_id ? (options.owners.find((o) => o.value === b.assignee_id)?.label ?? "Former member") : "Unassigned";
  const close = () => {
    setEditing(false);
    onOpenChange(false);
  };

  const remove = async () => {
    const result = await run(() => deleteBooking(b.id));
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    setConfirmDelete(false);
    close();
  };

  return (
    <>
      <FormSheet
        open={open}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
        title={editing ? "Edit booking" : b.title}
        description={editing ? undefined : `${bookingTypeInfo(b.type).label} · ${bookingStatusLabel(b.status)}`}
      >
        {!open ? null : editing ? (
          <BookingForm bookingId={b.id} defaultValues={bookingToInput(b, options.timeZone)} options={options} onDone={close} />
        ) : (
          <div className="grid gap-6">
            <dl className="grid gap-3 text-sm">
              <DetailRow icon={CalendarClock} label="When">
                {weekdayShort(day)} {formatDay(day)} · {formatTimeRange(b.starts_at, b.ends_at, options.timeZone)}
              </DetailRow>
              <DetailRow icon={MapPin} label="Where">{b.location}</DetailRow>
              <DetailRow icon={UserRound} label="With">
                {b.contact ? (
                  <Link href={`/contacts/${b.contact.id}`} className="hover:text-primary hover:underline" onClick={close}>
                    {b.contact.full_name}
                  </Link>
                ) : null}
              </DetailRow>
              <DetailRow icon={Handshake} label={w.deal.one}>
                {b.deal ? (
                  <Link href={`/deals/${b.deal.id}`} className="hover:text-primary hover:underline" onClick={close}>
                    {b.deal.title}
                  </Link>
                ) : null}
              </DetailRow>
              <DetailRow icon={UsersRound} label="Who's going">{assignee}</DetailRow>
              <DetailRow icon={StickyNote} label="Notes">
                {b.notes ? <span className="whitespace-pre-wrap">{b.notes}</span> : null}
              </DetailRow>
            </dl>

            {permissions.canEdit ? (
              <div className="grid gap-2">
                <p className="text-sm font-medium">{b.status === "scheduled" ? "How did it go?" : `Marked as ${bookingStatusLabel(b.status).toLowerCase()}`}</p>
                <div className="flex flex-wrap gap-2">
                  {b.status === "scheduled" ? (
                    outcomeActions.map(({ status, label, icon: Icon }) => (
                      <Button key={status} variant="outline" size="lg" disabled={pending} onClick={() => set(status, close)}>
                        <Icon aria-hidden /> {label}
                      </Button>
                    ))
                  ) : (
                    <Button variant="outline" size="lg" disabled={pending} onClick={() => set("scheduled", close)}>
                      <RotateCcw aria-hidden /> Undo — back to scheduled
                    </Button>
                  )}
                </div>
              </div>
            ) : null}

            {permissions.canEdit || permissions.canDelete ? (
              <div className="flex flex-wrap gap-2 border-t pt-4">
                {permissions.canEdit ? (
                  <Button size="lg" onClick={() => setEditing(true)}>
                    <Pencil aria-hidden /> Edit or reschedule
                  </Button>
                ) : null}
                {permissions.canDelete ? (
                  <Button variant="destructive" size="lg" onClick={() => setConfirmDelete(true)}>
                    <Trash2 aria-hidden /> Delete
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </FormSheet>
      {permissions.canDelete ? (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Delete ${b.title}?`}
          description="It will be removed from the calendar. Its timeline history stays."
          onConfirm={remove}
        />
      ) : null}
    </>
  );
}

