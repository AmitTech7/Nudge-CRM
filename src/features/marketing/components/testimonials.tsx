import { SectionHeading } from "./section-heading";

// Placeholder quotes — replace with real customer testimonials before launch.
const testimonials = [
  {
    quote: "We stopped losing buyer leads between site visits. Follow-ups just happen now.",
    name: "Example customer",
    role: "Real estate agency",
  },
  {
    quote: "Passport and visa reminders alone saved us hours every week.",
    name: "Example customer",
    role: "Travel agency",
  },
  {
    quote: "Our clients get shipment updates automatically, so our phones finally went quiet.",
    name: "Example customer",
    role: "Freight forwarder",
  },
];

export function Testimonials() {
  return (
    <section className="bg-muted/40 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow="Testimonials" title="Teams that never forget a follow-up" />
        <div className="grid gap-6 md:grid-cols-3">
          {testimonials.map((t) => (
            <figure key={t.quote} className="rounded-xl border bg-card p-6">
              <blockquote className="text-pretty">“{t.quote}”</blockquote>
              <figcaption className="mt-4 text-sm">
                <span className="font-medium">{t.name}</span>
                <span className="text-muted-foreground"> · {t.role}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
