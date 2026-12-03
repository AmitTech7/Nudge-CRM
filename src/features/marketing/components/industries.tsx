import { Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { industries } from "@/lib/site-config";
import { SectionHeading } from "./section-heading";

export function Industries() {
  return (
    <section id="industries" className="bg-muted/40 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Industries"
          title="One CRM, tuned to how your business works"
          description="Choose your industry at signup and Nudge sets up the right pipelines, fields and reminders out of the box."
        />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
          {industries.map((industry, idx) => (
            <Card
              key={industry.id}
              className={
                // 3 cards on the first row, 2 centered on the second (lg)
                idx < 3 ? "lg:col-span-2" : idx === 3 ? "lg:col-span-2 lg:col-start-2" : "lg:col-span-2"
              }
            >
              <CardHeader>
                <span className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
                  <industry.icon className="size-5" />
                </span>
                <CardTitle>{industry.name}</CardTitle>
                <CardDescription>{industry.blurb}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {industry.benefits.map((b) => (
                    <li key={b} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
