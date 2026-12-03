import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { industries } from "@/lib/site-config";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-svh flex-1 lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-primary p-10 text-primary-foreground lg:flex lg:flex-col">
        <div
          aria-hidden
          className="absolute -top-24 -right-24 size-96 rounded-full bg-white/10 blur-3xl"
        />
        <Logo className="relative [&>span:first-child]:bg-white [&>span:first-child]:text-primary" />
        <div className="relative mt-auto max-w-md space-y-6">
          <h2 className="text-3xl font-semibold leading-tight">
            One CRM for every client, booking and follow-up.
          </h2>
          <p className="text-primary-foreground/80">
            Built for service businesses — pick your industry and Nudge sets up
            the right pipelines, fields and reminders for you.
          </p>
          <ul className="space-y-2 text-sm">
            {industries.map((i) => (
              <li key={i.id} className="flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" />
                {i.name}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="flex flex-col p-6 sm:p-10">
        <Logo className="lg:hidden" />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
