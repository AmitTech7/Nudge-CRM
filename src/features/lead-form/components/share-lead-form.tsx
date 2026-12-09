"use client";

import { useState } from "react";
import { Code, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyText } from "@/lib/clipboard";
import { newLeadFormLink } from "../actions";

/** The public link, with copy link / copy embed code / open / new link (admins). */
export function ShareLeadForm({ url, enabled, canReplace }: { url: string; enabled: boolean; canReplace: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const run = useRegionAction();
  const embed = `<iframe src="${url}?embed=1" title="Contact form" loading="lazy" style="width:100%;max-width:560px;height:760px;border:0"></iframe>`;

  const replace = async () => {
    const result = await run(() => newLeadFormLink());
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    setConfirming(false);
  };

  return (
    <div className="grid gap-3 rounded-lg border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Your form link</p>
        <span className={enabled ? "text-xs font-medium text-green-700 dark:text-green-400" : "text-xs text-muted-foreground"}>
          {enabled ? "● Live" : "○ Turned off: visitors see “not available”"}
        </span>
      </div>
      <Input readOnly value={url} aria-label="Lead form link" className="h-10 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => copyText(url, "Link copied")}>
          <Copy aria-hidden /> Copy link
        </Button>
        <Button type="button" variant="outline" onClick={() => copyText(embed, "Embed code copied. Paste it into your website.")}>
          <Code aria-hidden /> Copy embed code
        </Button>
        <a href={url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
          <ExternalLink aria-hidden /> Open form
        </a>
        {canReplace ? (
          <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
            <RefreshCw aria-hidden /> New link
          </Button>
        ) : null}
      </div>
      {canReplace ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Make a new link?"
          description="The current link and embed code stop working right away. Use this if the old link is getting spam."
          confirmLabel="Make new link"
          onConfirm={replace}
        />
      ) : null}
    </div>
  );
}
