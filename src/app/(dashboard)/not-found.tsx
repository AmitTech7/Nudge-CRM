import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

export default function AppNotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="We couldn't find that"
      description="It may have been deleted, or it belongs to another workspace."
      action={
        <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Back to dashboard
        </Link>
      }
    />
  );
}
