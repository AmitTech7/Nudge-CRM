"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/types";

/** "Join <business>": runs the (pre-bound) join action, then opens the dashboard. */
export function JoinButton({ join, label }: { join: () => Promise<ActionResult>; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const onClick = () =>
    startTransition(async () => {
      const result = await join();
      if (!result.ok) return void toast.error(result.message);
      toast.success(result.message);
      router.replace(result.redirectTo ?? "/dashboard");
      router.refresh();
    });
  return (
    <Button type="button" size="lg" className="h-10 w-full sm:w-fit sm:px-6" disabled={pending} onClick={onClick}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />} {label}
    </Button>
  );
}
