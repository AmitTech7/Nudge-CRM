"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog (where "Save as PDF" lives). */
export function PrintButton() {
  return (
    <Button size="lg" onClick={() => window.print()}>
      <Printer aria-hidden /> Print / Save as PDF
    </Button>
  );
}
