"use client";

import { createContext, useContext } from "react";
import type { Permissions } from "@/lib/permissions";
import type { BookingFormOptions } from "../options";

type BookingContextValue = { options: BookingFormOptions; permissions: Permissions };

const BookingContext = createContext<BookingContextValue | null>(null);

/**
 * Form pickers + permissions for every booking control below it (chips, rows, "Book" buttons),
 * sent to the browser once instead of once per booking.
 */
export function BookingProvider({ options, permissions, children }: BookingContextValue & { children: React.ReactNode }) {
  return <BookingContext.Provider value={{ options, permissions }}>{children}</BookingContext.Provider>;
}

export function useBookingContext() {
  const value = useContext(BookingContext);
  if (!value) throw new Error("Booking controls must be inside <BookingProvider>.");
  return value;
}
