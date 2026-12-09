import Link from "next/link";
import { ArrowRight, ListChecks, PartyPopper } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Task } from "../queries";
import { CompleteToggle } from "./complete-toggle";
import { DueCell, RelatedCell, TaskTitleCell } from "./task-cells";
import { PendingContent, PendingRegion } from "@/components/shared/pending/pending-region";
import { CardListSkeleton } from "@/components/shared/skeletons/card-list-skeleton";

/** Dashboard card: my overdue + due-today tasks, tick them off in place. */
export function DueTodayCard({ rows, total, today }: { rows: Task[]; total: number; today: string }) {
  return (
    <PendingRegion>
      <Card>
        <CardHeader>
          <span className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
            <ListChecks className="size-5" />
          </span>
          <CardTitle>Due today</CardTitle>
          <CardDescription>
            {total ? `${total} ${total === 1 ? "task needs" : "tasks need"} you today.` : "Your overdue and today's tasks show up here."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PendingContent fallback={<CardListSkeleton rows={Math.max(1, rows.length)} />}>
            {rows.length ? (
              <ul className="divide-y rounded-lg border">
                {rows.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 p-3">
                    <CompleteToggle taskId={t.id} title={t.title} done={Boolean(t.completed_at)} />
                    <div className="min-w-0 flex-1">
                      <TaskTitleCell task={t} />
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <DueCell task={t} today={today} />
                        <RelatedCell task={t} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <PartyPopper className="size-4" aria-hidden /> You&apos;re all caught up 🎉
              </p>
            )}
          </PendingContent>
          <Link href="/tasks" className={buttonVariants({ variant: "outline", size: "lg" })}>
            View all tasks <ArrowRight />
          </Link>
        </CardContent>
      </Card>
    </PendingRegion>
  );
}
