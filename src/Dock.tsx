import { useMemo } from 'react'
import Icon from './icons'
import Pin from './Pin'
import { LEAGUES, type Filters, type League, type Status, type Venue } from './venues'

/** Few venues are older than this, so the slider's left end stands for "this year or earlier". */
const FIRST = 1900
const BIN = 3

const STATUSES: [Status, string][] = [['current', 'Current'], ['former', 'Former'], ['all', 'All']]

export function StatusSwitch({ status, onChange }: { status: Status; onChange: (s: Status) => void }) {
  return (
    <div className="switch" role="group" aria-label="Which stadiums to show">
      {STATUSES.map(([value, label]) => (
        <button key={value} aria-pressed={status === value} onClick={() => onChange(value)}>{label}</button>
      ))}
    </div>
  )
}

export function yearsText({ from, to }: Pick<Filters, 'from' | 'to'>) {
  if (from === null && to === null) return 'any year'
  if (from === null) return `${to} or earlier`
  if (to === null) return `${from} or later`
  return from === to ? `${from}` : `${from} to ${to}`
}

interface Props {
  /** Venues that match every filter except the years. */
  pool: Venue[]
  lastYear: number
  filters: Filters
  onFilters: (change: Partial<Filters>) => void
}

export default function Dock({ pool, lastYear, filters, onFilters }: Props) {
  const from = filters.from ?? FIRST
  const to = filters.to ?? lastYear
  const bars = useMemo(() => {
    const counts = Array<number>(Math.ceil((lastYear - FIRST + 1) / BIN)).fill(0)
    for (const v of pool) if (v.opened) counts[Math.max(0, Math.floor((v.opened - FIRST) / BIN))]++
    return counts
  }, [pool, lastYear])
  const tallest = Math.max(1, ...bars)
  const share = (year: number) => (year - FIRST) / (lastYear - FIRST)

  const toggle = (league: League) => {
    const leagues = new Set(filters.leagues)
    if (!leagues.delete(league)) leagues.add(league)
    onFilters({ leagues })
  }
  const narrowed = filters.leagues.size > 0 || filters.from !== null || filters.to !== null

  return (
    <section className="dock card" aria-label="Filters">
      <div className="only-small"><StatusSwitch status={filters.status} onChange={(status) => onFilters({ status })} /></div>
      <p className="opened">Opened <b>{yearsText(filters)}</b></p>
      <div
        className="years"
        style={{ '--from': share(from), '--to': share(to) } as React.CSSProperties}
      >
        <div className="bars" aria-hidden="true">
          {bars.map((n, i) => {
            const year = FIRST + i * BIN
            return (
              <i
                key={year}
                data-in={(year + BIN - 1 >= from && year <= to) || undefined}
                style={{ transform: `scaleY(${n ? 0.08 + 0.92 * (n / tallest) : 0})` }}
              />
            )
          })}
        </div>
        <div className="track" />
        <input
          type="range" min={FIRST} max={lastYear} value={from}
          aria-label="Opened no earlier than"
          aria-valuetext={filters.from === null ? 'No limit' : String(from)}
          style={{ zIndex: share(from) > 0.5 ? 2 : 1 }}
          onChange={(e) => {
            const year = Math.min(Number(e.target.value), to)
            onFilters({ from: year <= FIRST ? null : year })
          }}
        />
        <input
          type="range" min={FIRST} max={lastYear} value={to}
          aria-label="Opened no later than"
          aria-valuetext={filters.to === null ? 'No limit' : String(to)}
          onChange={(e) => {
            const year = Math.max(Number(e.target.value), from)
            onFilters({ to: year >= lastYear ? null : year })
          }}
        />
        <span className="end">{FIRST}</span>
        <span className="end">{lastYear}</span>
      </div>
      <div className="leagues" role="group" aria-label="Leagues" data-some={filters.leagues.size > 0 || undefined}>
        {LEAGUES.map((league) => (
          <button key={league} aria-pressed={filters.leagues.has(league)} onClick={() => toggle(league)}>
            <Pin leagues={[league]} />
            {league}
          </button>
        ))}
      </div>
      <button
        className="clear" disabled={!narrowed} aria-label="Clear years and leagues" title="Clear years and leagues"
        onClick={() => onFilters({ leagues: new Set(), from: null, to: null })}
      >
        <Icon name="close" size={16} />
      </button>
    </section>
  )
}
