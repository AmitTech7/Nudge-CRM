import { SectionHeading } from "./section-heading";

const steps = [
  { title: "Create your workspace", text: "Sign up in under two minutes — no credit card needed." },
  { title: "Pick your industry", text: "Nudge loads pipelines, fields and reminders made for your business." },
  { title: "Invite your team", text: "Import contacts, add staff and start following up the same day." },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-muted/40 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow="How it works" title="Up and running in minutes" />
        <ol className="grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-xl border bg-card p-6">
              <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {i + 1}
              </span>
              <h3 className="mt-4 font-medium">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
