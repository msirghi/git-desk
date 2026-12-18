// One row of the commit graph, drawn to the row's full height (rows open to details).
import type { GraphRow } from '../../../../../lib/graph'

const W = 14
const NODE = 22
const COLORS = ['var(--color-acc)', '#0ea5e9', '#16a34a', '#d97706', '#db2777', '#7c3aed', '#0d9488']
const x = (i: number) => 7 + i * W
const color = (i: number) => COLORS[i % COLORS.length]

export function GraphCell({ row, width, head }: { row: GraphRow; width: number; head: boolean }) {
  return (
    <div className="relative shrink-0 self-stretch" style={{ width: x(width - 1) + 9, minHeight: 48 }}>
      <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        {row.through.map(([a, b], k) =>
          a === b ? (
            <line key={`t${k}`} x1={x(a)} y1="0" x2={x(a)} y2="100%" stroke={color(a)} strokeWidth="2" />
          ) : (
            <g key={`t${k}`}>
              <line x1={x(a)} y1="0" x2={x(a)} y2={NODE} stroke={color(a)} strokeWidth="2" />
              <line x1={x(a)} y1={NODE} x2={x(b)} y2={NODE + 18} stroke={color(a)} strokeWidth="2" />
              <line x1={x(b)} y1={NODE + 18} x2={x(b)} y2="100%" stroke={color(a)} strokeWidth="2" />
            </g>
          ),
        )}
        {row.into.map((i) => (
          <line key={`i${i}`} x1={x(i)} y1="0" x2={x(row.col)} y2={NODE} stroke={color(i)} strokeWidth="2" />
        ))}
        {row.out.map((j) => (
          <g key={`o${j}`}>
            <line x1={x(row.col)} y1={NODE} x2={x(j)} y2={NODE + 18} stroke={color(j)} strokeWidth="2" />
            <line x1={x(j)} y1={NODE + 18} x2={x(j)} y2="100%" stroke={color(j)} strokeWidth="2" />
          </g>
        ))}
        <circle
          cx={x(row.col)}
          cy={NODE}
          r={head ? 5.5 : 4.5}
          fill={head ? color(row.col) : 'var(--color-bg)'}
          stroke={color(row.col)}
          strokeWidth="2"
        />
      </svg>
    </div>
  )
}
