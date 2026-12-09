"use client";

import { useState } from "react";
import { CalendarCheck2, CalendarX2, CircleCheck, Plus, RotateCcw, UserX } from "lucide-react";
import { toast } from "sonner";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import { FormSheet } from "@/components/shared/form-sheet";
import { usePendingRegion } from "@/components/shared/pending/pending-region";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteBooking, setBookingStatus } from "../actions";
import type { BookingRow } from "../queries";
import { emptyBooking, type BookingInput, type BookingStatus } from "../schemas";
import { bookingToInput } from "../to-input";
import { useBookingContext } from "./booking-context";
import { BookingForm } from "./booking-form";

/** "+ Book" button. `defaults` pre-fills fields (e.g. the contact on a contact page, the date on the calendar). */
export function AddBookingButton({
  defaults,
  label = "Book",
  variant = "default",
}: {
  defaults?: Partial<BookingInput>;
  label?: string;
  variant?: "default" | "outline";
}) {
  const { options } = useBookingContext();
  const initial: BookingInput = { ...emptyBooking(options.today, options.currentUserId), ...defaults };
  return (
    <CreateButton
      label={label}
      variant={variant}
      title="New booking"
      description="A visit, meeting or appointment with a client, on the calendar."
      renderForm={(close) => <BookingForm options={options} defaultValues={initial} onDone={close} />}
    />
  );
}

/** Small "+" on a calendar day: book on that date. */
export function AddBookingIconButton({ date, label }: { date: string; label: string }) {
  const { options, permissions } = useBookingContext();
  const [open, setOpen] = useState(false);
  if (!permissions.canCreate) return null;
  return (
    <>
      <Button variant="ghost" size="icon-xs" aria-label={label} title={label} className="text-muted-foreground hover:text-foreground" onClick={() => setOpen(true)}>
        <Plus aria-hidden />
      </Button>
      <FormSheet open={open} onOpenChange={setOpen} title="New booking" description="A visit, meeting or appointment with a client, on the calendar.">
        {open ? (
          <BookingForm options={options} defaultValues={emptyBooking(date, options.currentUserId)} onDone={() => setOpen(false)} />
        ) : null}
      </FormSheet>
    </>
  );
}

/** Run a status change with a toast. */
export function useSetStatus(bookingId: string) {
  const { isPending: pending, startTransition } = usePendingRegion();
  const set = (status: BookingStatus, after?: () => void) =>
    startTransition(async () => {
      const result = await setBookingStatus(bookingId, status);
      if (!result.ok) return void toast.error(result.message);
      toast.success(result.message);
      after?.();
    });
  return { pending, set };
}

export const outcomeActions = [
  { status: "done", label: "Mark as done", icon: CircleCheck },
  { status: "no_show", label: "No-show", icon: UserX },
  { status: "cancelled", label: "Cancel booking", icon: CalendarX2 },
] as const satisfies readonly { status: BookingStatus; label: string; icon: typeof CircleCheck }[];

/** Done / no-show / cancel for a scheduled booking, or "Undo" for a closed one. */
export function BookingStatusMenu({ booking }: { booking: Pick<BookingRow, "id" | "title" | "status"> }) {
  const { pending, set } = useSetStatus(booking.id);
  if (booking.status !== "scheduled") {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={pending}
        aria-label={`Undo: put ${booking.title} back on the calendar`}
        title="Undo"
        className="text-muted-foreground hover:text-foreground"
        onClick={() => set("scheduled")}
      >
        <RotateCcw aria-hidden />
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        render={<Button variant="ghost" size="icon-sm" aria-label={`Outcome of ${booking.title}`} className="text-muted-foreground hover:text-foreground" />}
      >
        <CalendarCheck2 aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>How did it go?</DropdownMenuLabel>
          {outcomeActions.map(({ status, label, icon: Icon }) => (
            <DropdownMenuItem key={status} onClick={() => set(status)}>
              <Icon aria-hidden /> {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Row actions in booking tables: outcome, edit, delete. */
export function BookingActions({ booking }: { booking: BookingRow }) {
  const { options, permissions } = useBookingContext();
  return (
    <EntityActions
      name={booking.title}
      editTitle="Edit booking"
      renderEditForm={(close) => (
        <BookingForm bookingId={booking.id} defaultValues={bookingToInput(booking, options.timeZone)} options={options} onDone={close} />
      )}
      onDelete={() => deleteBooking(booking.id)}
      deleteDescription="It will be removed from the calendar. Its timeline history stays."
      permissions={permissions}
      extra={permissions.canEdit ? <BookingStatusMenu booking={booking} /> : null}
    />
  );
}
