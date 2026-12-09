"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { FormSheet } from "@/components/shared/form-sheet";
import { Button } from "@/components/ui/button";
import { useWords } from "@/components/shared/words-provider";
import { importNoun, type ImportKind } from "../fields";
import type { CustomField } from "@/features/custom-fields/schemas";
import { ImportWizard } from "./import-wizard";

/** "Import" on the contacts / companies page (admins). Opens the CSV import drawer, worded with the workspace's words. */
export function ImportButton({ kind, customFields }: { kind: ImportKind; customFields: CustomField[] }) {
  const [open, setOpen] = useState(false);
  const noun = importNoun(kind, useWords());
  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setOpen(true)}>
        <Upload aria-hidden /> Import
      </Button>
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={`Import ${noun.many}`}
        description={`Add ${noun.many} from a CSV file. Existing ${noun.many} (same email or phone) are skipped, never changed.`}
      >
        {open ? <ImportWizard kind={kind} customFields={customFields} onDone={() => setOpen(false)} /> : null}
      </FormSheet>
    </>
  );
}
