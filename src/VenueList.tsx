import Pin from './Pin'
import { venueHash } from './route'
import { placeOf, shownLeagues, type SortKey, type Venue } from './venues'

interface Props {
  venues: Venue[]
  sort: SortKey
  onOpen: (hash: string) => void
  onHint: (venue: Venue | null) => void
}

export default function VenueList({ venues, sort, onOpen, onHint }: Props) {
  return (
    <ul className="rows" onMouseLeave={() => onHint(null)}>
      {venues.map((v) => (
        <li key={v.slug}>
          <button
            className="row"
            data-hash={venueHash(v.slug)}
            onClick={() => onOpen(venueHash(v.slug))}
            onMouseEnter={() => onHint(v)}
            onFocus={() => onHint(v)}
            onBlur={() => onHint(null)}
          >
            <Pin leagues={shownLeagues(v)} current={v.current} />
            <span className="row-text">
              <span className="row-name">{v.name}</span>
              <span className="row-note">{placeOf(v)}</span>
            </span>
            <span className="row-side">
              {sort === 'capacity' ? v.capacity && `${v.capacity.toLocaleString('en-US')} seats` : v.opened}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
