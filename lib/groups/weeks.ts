// Week state, worked out from the clock alone. There is no separate "reveal":
// when a week closes, its pieces open to read and the next week starts.
// (revealed_at still exists: the cron uses it to know which emails went out.)

export type Week = {
  id: string
  group_id: string
  week_num: number
  letter: string | null
  opens_at: string
  closes_at: string
}

const DAY = 86_400_000
const LONDON = 'Europe/London'

export const isClosed = (w: Week, now: number) => new Date(w.closes_at).getTime() <= now

// weeks must be sorted by week_num
export function weekState(weeks: Week[], now: number) {
  const closed = weeks.filter(w => isClosed(w, now))
  const upcoming = weeks.find(w => !isClosed(w, now)) || null
  // Only the very first week can be waiting to open. Later ones run on
  // from the close before them, including the minute between 23:59 and 00:00.
  const waiting = !!upcoming && closed.length === 0 && new Date(upcoming.opens_at).getTime() > now
  return {
    closed,
    last: closed[closed.length - 1] || null,
    current: waiting ? null : upcoming,
    waiting: waiting ? upcoming : null,
  }
}

export function timeLeft(iso: string, now: number): string {
  const mins = Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 60_000))
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60
  if (d) return `${d}D ${h}H`
  if (h) return `${h}H ${m}M`
  return `${m}M`
}

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: LONDON, ...o }).format(new Date(iso)).replace(',', '').toUpperCase()

const clock = (iso: string) => fmt(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const dayMonth = (iso: string) => fmt(iso, { day: 'numeric', month: 'short', year: 'numeric' })
export const dayTime = (iso: string) => `${fmt(iso, { weekday: 'short' })} ${clock(iso)}`

// "CLOSES WED 23:59 · 3D 22H LEFT", with the date added when more than a week off
export function closeLine(w: Week, now: number): string {
  const far = new Date(w.closes_at).getTime() - now > 7 * DAY
  const day = fmt(w.closes_at, far ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short' })
  return `CLOSES ${day} ${clock(w.closes_at)} · ${timeLeft(w.closes_at, now)} LEFT`
}

export function openLine(w: Week, now: number): string {
  const day = fmt(w.opens_at, { weekday: 'short', day: 'numeric', month: 'short' })
  return `OPENS ${day} ${clock(w.opens_at)} · ${timeLeft(w.opens_at, now)} TO GO`
}

// Where the needle sits, 0 to 1, Thursday 00:00 round to Wednesday 23:59.
// A week longer than seven days laps the dial.
export function dialPhase(w: Week, now: number): number {
  const left = (new Date(w.closes_at).getTime() - now) / (7 * DAY)
  return left <= 0 ? 1 : 1 - (left % 1)
}
