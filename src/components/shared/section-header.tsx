/** Heading for a section inside a page (e.g. "Deals" on a contact), with an optional action on the right. */
export function SectionHeader({ id, title, action }: { id?: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      {action ?? null}
    </div>
  );
}
