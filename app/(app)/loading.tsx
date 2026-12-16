// Shown while a page's data loads. It stays invisible for the first moment: most pages are
// ready by then, and flashing a placeholder (with its own entrance) before the real page
// cascades in looks like everything animating twice. Only slow loads ever see it.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-fade-in" style={{ animationDelay: "400ms" }}>
      <div className="mb-6 grid gap-2">
        <div className="skeleton h-7 w-48 rounded-lg" />
        <div className="skeleton h-4 w-72 rounded-md" />
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="border-border bg-surface grid gap-3 rounded-2xl border p-4">
            <div className="skeleton h-3 w-24 rounded" />
            <div className="skeleton h-7 w-32 rounded-md" />
            <div className="skeleton h-3 w-20 rounded" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="border-border bg-surface grid gap-3 rounded-2xl border p-5 lg:col-span-2">
          <div className="skeleton h-4 w-32 rounded" />
          <div className="skeleton h-56 w-full rounded-xl" />
        </div>
        <div className="border-border bg-surface grid content-start gap-3 rounded-2xl border p-5">
          <div className="skeleton h-4 w-28 rounded" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="skeleton h-9 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  )
}
