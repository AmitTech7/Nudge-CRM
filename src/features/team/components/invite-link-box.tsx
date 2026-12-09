"use client";

import { Copy, MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyText } from "@/lib/clipboard";
import { INVITE_DAYS } from "../schemas";

/** The invite link, shown once after creating it: copy it or send it on WhatsApp. */
export function InviteLinkBox({ url, email, onDone }: { url: string; email: string; onDone: () => void }) {
  const message = `You're invited to join our team on Nudge. Sign up or log in with ${email} using this link: ${url}`;
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Send this link to <span className="font-medium text-foreground">{email}</span>. It works once and expires in {INVITE_DAYS} days.
        Copy it now: for safety, Nudge doesn&apos;t show it again (you can always make a new one).
      </p>
      <Input readOnly value={url} aria-label="Invite link" className="h-10 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => copyText(url, "Invite link copied")}>
          <Copy aria-hidden /> Copy link
        </Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline" })}
        >
          <MessageCircle aria-hidden /> Send on WhatsApp
        </a>
        <a
          href={`mailto:${email}?subject=${encodeURIComponent("Join our team on Nudge")}&body=${encodeURIComponent(message)}`}
          className={buttonVariants({ variant: "outline" })}
        >
          Email it
        </a>
      </div>
      <Button type="button" variant="ghost" className="w-fit" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
