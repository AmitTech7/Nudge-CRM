import { stageBadgeClass, stageDotClass } from "@/features/pipelines/stage-colors";
import { cn } from "@/lib/utils";
import { bookingTypeInfo, type BookingStatus, type BookingType } from "./schemas";

/** Chip / block colours: the type's colour, dimmed and struck through when cancelled, red ring for no-show. */
export function bookingChipClass(type: BookingType, status: BookingStatus) {
  const color = bookingTypeInfo(type).color;
  return cn(
    stageBadgeClass[color],
    status === "done" && "opacity-70",
    status === "cancelled" && "line-through opacity-50",
    status === "no_show" && "ring-1 ring-destructive/60"
  );
}

export const bookingDotClass = (type: BookingType) => stageDotClass[bookingTypeInfo(type).color];
