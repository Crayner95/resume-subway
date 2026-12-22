import { LINES, type LineId } from '../data/journey'

export function LineBadge({ id, size = 28 }: { id: LineId; size?: number }) {
  const l = LINES[id]
  return (
    <span
      className="inline-flex flex-none items-center justify-center rounded-full font-black"
      style={{ width: size, height: size, background: l.badgeBg, color: l.badgeFg, fontSize: size * 0.48 }}
      aria-label={`${l.name} line`}
    >
      {id}
    </span>
  )
}
