import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Cta() {
  return (
    <section className="px-4 pb-20 sm:px-6">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-2xl bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12">
        <div aria-hidden className="absolute -bottom-24 -left-24 size-80 rounded-full bg-white/10 blur-3xl" />
        <h2 className="relative text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Ready to give your clients a better experience?
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-primary-foreground/80">
          Join service businesses using Nudge to follow up faster and grow repeat business.
        </p>
        <Link
          href="/register"
          className={cn(
            buttonVariants({ variant: "secondary" }),
            "relative mt-8 h-11 px-6 text-base"
          )}
        >
          Start your free trial
          <ArrowRight />
        </Link>
      </div>
    </section>
  );
}
