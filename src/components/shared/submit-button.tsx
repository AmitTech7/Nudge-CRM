import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The submit button for every form. It is never disabled because the form is
 * invalid — pressing it is how users see what's missing. It's disabled only
 * while the request is in flight, with a spinner.
 */
export function SubmitButton({
  pending,
  children,
  className,
}: {
  pending: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Button type="submit" className={cn("h-10 w-full", className)} disabled={pending} aria-busy={pending}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {children}
    </Button>
  );
}
