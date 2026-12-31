const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
const DAYS = ['THU', 'FRI', 'SAT', 'SUN', 'MON', 'TUE', 'WED']

// Point at radius r, deg clockwise from the top of a 400 x 400 plate
const at = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return { x: +(200 + r * Math.sin(a)).toFixed(1), y: +(200 - r * Math.cos(a)).toFixed(1) }
}

function Line({ from, to, deg, ...rest }: { from: number; to: number; deg: number } & React.SVGProps<SVGLineElement>) {
  const a = at(from, deg), b = at(to, deg)
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...rest} />
}

// The needle sweeps Thursday to Wednesday. The outer scale turns so this
// week's letter always sits under it. Inner dots: one per member, filled
// as each files. No names, no order. The week's letter sits on the planet.
export default function Dial({ letter, phase, index, keptWeeks, members, filed, label }: {
  letter: string | null; phase: number; index: number; keptWeeks: Set<number>; members: number; filed: number; label: string
}) {
  const needle = phase * 360
  const step = 360 / 26
  const end = at(134, Math.min(needle, 359.9))
  const dot = Math.min(3.2, (528 / Math.max(members, 1)) * 0.36)
  const ink = 'var(--ink)'
  return (
    <svg viewBox="0 0 400 400" role="img" aria-label={label}>
      <circle cx="200" cy="200" r="176" fill="none" stroke={ink} strokeWidth="1.2" />
      <circle cx="200" cy="200" r="150" fill="none" stroke={ink} strokeWidth="0.8" />
      <circle cx="200" cy="200" r="134" fill="none" stroke={ink} strokeWidth="0.8" />
      {LETTERS.map((l, i) => {
        const deg = needle + (i - index) * step
        const p = at(163, deg)
        const now = i === index
        return (
          <g key={l}>
            <Line from={150} to={176} deg={deg - step / 2} stroke={ink} strokeWidth="0.8" />
            <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central"
              fill={now ? 'var(--red)' : keptWeeks.has(i + 1) ? ink : 'var(--soft)'}
              style={now ? { fontSize: 11, fontWeight: 900 } : { fontSize: 9 }}>{l}</text>
          </g>
        )
      })}
      {Array.from({ length: 28 }, (_, i) => (
        <Line key={i} from={134} to={i % 4 ? 130 : 125} deg={(i * 360) / 28} stroke={ink} strokeWidth={i % 4 ? 0.7 : 1} />
      ))}
      {DAYS.map((d, i) => {
        const p = at(112, ((i + 0.5) * 360) / 7)
        return <text key={d} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fill="var(--soft)" style={{ fontSize: 7.5 }}>{d}</text>
      })}
      {needle > 0.5 && (
        <path d={`M200,66 A134,134 0 ${needle > 180 ? 1 : 0} 1 ${end.x},${end.y}`} fill="none" stroke="var(--red)" strokeWidth="3" />
      )}
      {Array.from({ length: members }, (_, i) => {
        const p = at(84, (i * 360) / members)
        return i < filed
          ? <circle key={i} cx={p.x} cy={p.y} r={dot} fill={ink} />
          : <circle key={i} cx={p.x} cy={p.y} r={dot * 0.81} fill="none" stroke={ink} strokeWidth="0.9" opacity="0.6" />
      })}
      <circle cx="200" cy="200" r="60" fill="var(--reo)" />
      {letter && (
        <text x="200" y="200" dy="0.31em" textAnchor="middle" fill="#171614"
          style={{ fontSize: 100, fontWeight: 900, letterSpacing: 0 }}>{letter}</text>
      )}
      {/* Broken across the letter ring so it points at the letter without covering it */}
      <Line from={64} to={index % 1 ? 188 : 153} deg={needle} stroke="var(--red)" strokeWidth="1.6" />
      <Line from={173} to={188} deg={needle} stroke="var(--red)" strokeWidth="1.6" />
      <Line from={64} to={120} deg={needle + 180} stroke="var(--red)" strokeWidth="1" opacity="0.5" />
    </svg>
  )
}
