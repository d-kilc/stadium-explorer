import { Fragment } from 'react'
import Icon from './icons'
import type { Team } from './journeys'
import Pin from './Pin'
import { teamHash } from './route'

export function CityPath({ cities }: { cities: string[] }) {
  return (
    <span className="path">
      {cities.map((city, i) => (
        <Fragment key={i}>
          {i > 0 && <><span className="sr-only"> to </span><Icon name="next" size={11} /></>}
          <span>{city}</span>
        </Fragment>
      ))}
    </span>
  )
}

interface Props {
  teams: Team[]
  onOpen: (hash: string) => void
  onHint: (slug: string | null) => void
}

export default function TeamList({ teams, onOpen, onHint }: Props) {
  return (
    <ul className="rows" onMouseLeave={() => onHint(null)}>
      {teams.map((t) => (
        <li key={t.slug}>
          <button
            className="row"
            data-hash={teamHash(t.slug)}
            onClick={() => onOpen(teamHash(t.slug))}
            onMouseEnter={() => onHint(t.slug)}
            onFocus={() => onHint(t.slug)}
            onBlur={() => onHint(null)}
          >
            <Pin leagues={[t.league]} current={t.stops.some((s) => s.end === null)} />
            <span className="row-text">
              <span className="row-line">
                <span className="row-name">{t.name}</span>
                <span className="row-side">{t.league}</span>
              </span>
              <CityPath cities={t.cities} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
