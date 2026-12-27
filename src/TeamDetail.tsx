import Photo from './Photo'
import { spells, type Stop, type Team } from './journeys'
import { venueHash } from './route'
import { years } from './venues'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const joined = new Intl.ListFormat('en-US', { type: 'conjunction' })

function StopRow({ stop, onOpen }: { stop: Stop; onOpen: (hash: string) => void }) {
  const hash = venueHash(stop.venue.slug)
  return (
    <button className="row" data-hash={hash} onClick={() => onOpen(hash)}>
      <span className="row-name">{stop.venue.name}</span>
      <span className="row-side">{years(stop)}</span>
    </button>
  )
}

export default function TeamDetail({ team, onOpen }: { team: Team; onOpen: (hash: string) => void }) {
  const main = team.path.length ? team.path : team.stops
  const cities = spells(main)
  const aside = team.stops.filter((s) => !main.includes(s))
  const photo = main.findLast((s) => s.venue.photo)?.venue
  const cityCount = new Set(cities.map((c) => c.metro)).size

  return (
    <article className="detail">
      {photo && <Photo venue={photo} />}
      <header>
        <h2 tabIndex={-1}>{team.name}</h2>
        <p>
          {team.league}. {plural(team.stops.length, 'home', 'homes')} in {plural(cityCount, 'city', 'cities')}
          {main[0].start && ` since ${main[0].start}`}.
          {team.formerly.length > 0 && ` Formerly the ${joined.format(team.formerly)}.`}
        </p>
      </header>

      <ol className="journey">
        {cities.map((city, i) => (
          <li key={i} data-now={city.stops.at(-1)!.end === null || undefined}>
            <h3>
              {city.metro}
              <span className="row-side">{years({ start: city.stops[0].start, end: city.stops.at(-1)!.end })}</span>
            </h3>
            {city.stops.map((s) => <StopRow key={`${s.venue.slug}-${s.start}`} stop={s} onOpen={onOpen} />)}
          </li>
        ))}
      </ol>

      {aside.length > 0 && (
        <section>
          <h3>Also played at</h3>
          {aside.map((s) => <StopRow key={`${s.venue.slug}-${s.start}`} stop={s} onOpen={onOpen} />)}
        </section>
      )}
    </article>
  )
}
