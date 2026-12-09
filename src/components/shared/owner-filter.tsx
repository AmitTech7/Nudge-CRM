"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { OptionSelect, type Option } from "@/components/shared/option-select";
import { usePendingRegion } from "@/components/shared/pending/pending-region";
import { cn } from "@/lib/utils";

/**
 * Person filter kept in a URL param (`?owner=` on deals, `?assignee=` on tasks).
 * `noneLabel` is what "no param" means (e.g. "All owners", or "Assigned to me").
 * Needs a <Suspense> parent.
 */
export function OwnerFilter({
  options,
  param = "owner",
  noneLabel = "All owners",
  label = "Filter by owner",
}: {
  options: Option[];
  param?: string;
  noneLabel?: string;
  label?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Runs in the surrounding section's transition, so the section shows its skeleton meanwhile.
  const { isPending: pending, startTransition } = usePendingRegion();
  const id = `${param}-filter`;

  const onChange = (value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(param, value);
    else params.delete(param);
    // Results change, so go back to the first page.
    params.delete("page");
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname));
  };

  return (
    <div className={cn("w-full sm:w-56", pending && "opacity-70")}>
      <span id={`${id}-label`} className="sr-only">{label}</span>
      <OptionSelect
        id={id}
        value={searchParams.get(param)}
        onChange={onChange}
        options={options}
        noneLabel={noneLabel}
        placeholder={noneLabel}
        describedBy={`${id}-label`}
      />
    </div>
  );
}
