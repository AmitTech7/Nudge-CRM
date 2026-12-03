"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto grid max-w-md place-items-center gap-4 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="size-6" />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">We couldn&apos;t load this page</h1>
        <p className="text-sm text-muted-foreground">
          Something went wrong on our side. Please try again in a moment.
        </p>
      </div>
      <Button size="lg" onClick={() => retry()}>
        <RotateCcw />
        Try again
      </Button>
    </div>
  );
}
