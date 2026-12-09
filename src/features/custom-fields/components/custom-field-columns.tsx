import { Muted } from "@/components/shared/data-table/cells";
import type { Column } from "@/components/shared/data-table/data-table";
import type { Json } from "@/types/database";
import { storedValue, type CustomField } from "../schemas";
import { CustomValue } from "./custom-value";

/** One list column per custom field marked "Show in list" (at most 3), shown on wide screens. */
export function customFieldColumns<T>(fields: CustomField[], currency: string, dataOf: (row: T) => Json | undefined): Column<T>[] {
  return fields
    .filter((f) => f.showInList)
    .map((f) => ({
      id: `custom-${f.key}`,
      header: f.label,
      hideBelow: "lg" as const,
      align: f.type === "money" || f.type === "number" ? ("right" as const) : undefined,
      className: "max-w-48",
      cell: (row: T) =>
        storedValue(f, dataOf(row)) === null ? (
          <Muted />
        ) : (
          <span className="block truncate">
            <CustomValue field={f} data={dataOf(row)} currency={currency} compact />
          </span>
        ),
    }));
}
