export default function CardPanel({ title, aside, label, children }) {
  return (
    <section
      aria-label={label || title}
      className="rounded-lg border border-outline/30 bg-surface-2/30 p-sm"
    >
      <div className="mb-sm flex items-center justify-between gap-sm">
        <h3 className="flex items-center gap-xs text-label-sm font-semibold uppercase tracking-wide text-accent-gold">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
