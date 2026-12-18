/** Grey bars where a list will be, while it loads: the page keeps its shape. */
export function Skeleton({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <ul aria-busy="true" aria-label={label} className="mt-2 divide-y divide-line border-y border-line">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="py-4">
          <div className="h-3.5 animate-pulse rounded bg-sunken" style={{ width: `${55 - ((i * 13) % 25)}%` }} />
          <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-sunken/70" />
        </li>
      ))}
    </ul>
  )
}
