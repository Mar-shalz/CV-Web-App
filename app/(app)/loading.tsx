// Shown the moment a link is tapped, while the server reads the next screen. Without it the
// old screen stays frozen until every query returns, which reads as a slow app (round 53).
export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-6" role="status" aria-label="Loading">
      <div className="skeleton h-8 w-2/3" />
      <div className="skeleton h-4 w-1/2" />
      <div className="skeleton h-32 w-full rounded-[var(--radius-card)]" />
      <div className="skeleton h-32 w-full rounded-[var(--radius-card)]" />
    </div>
  );
}
