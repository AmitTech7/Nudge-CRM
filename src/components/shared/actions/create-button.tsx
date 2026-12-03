"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { FormSheet } from "@/components/shared/form-sheet";
import { Button } from "@/components/ui/button";

/** "+ Label" button that opens a create form in the side panel. `renderForm` gets `close` for after saving. */
export function CreateButton({
  label,
  title,
  description,
  renderForm,
  variant = "default",
}: {
  label: string;
  title: string;
  description?: string;
  renderForm: (close: () => void) => React.ReactNode;
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="lg" variant={variant} className="h-10 px-4" onClick={() => setOpen(true)}>
        <Plus /> {label}
      </Button>
      <FormSheet open={open} onOpenChange={setOpen} title={title} description={description}>
        {open ? renderForm(() => setOpen(false)) : null}
      </FormSheet>
    </>
  );
}
