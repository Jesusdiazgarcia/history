export default function PageSkeleton({ label = 'Cargando pantalla…' }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="mx-auto w-full max-w-[1440px] px-md py-lg sm:px-lg"
    >
      <span className="sr-only">{label}</span>
      <div className="h-6 w-36 rounded bg-surface-2 motion-safe:animate-pulse" />
      <div className="mt-sm h-9 w-3/4 max-w-[32rem] rounded bg-surface-2 motion-safe:animate-pulse" />
      <div className="mt-xs h-4 w-2/3 max-w-[24rem] rounded bg-surface-2 motion-safe:animate-pulse" />
      <div className="mt-lg grid gap-md sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-32 rounded-lg border border-outline/30 bg-surface-1 motion-safe:animate-pulse"
          />
        ))}
      </div>
      <div className="mt-md h-52 rounded-lg border border-outline/30 bg-surface-1 motion-safe:animate-pulse" />
    </div>
  );
}
