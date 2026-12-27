import Photo from './Photo'
import Pin from './Pin'
import { teamSlug } from './journeys'
import { teamHash } from './route'
import { LEAGUES, placeOf, years, type League, type Tenant, type Venue } from './venues'

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1)

function Tenants({ title, tenants, onOpen }: { title: string; tenants: Tenant[]; onOpen: (hash: string) => void }) {
  if (!tenants.length) return null
  return (
    <section>
      <h3>{title}</h3>
      <ul className="rows">
        {tenants.map((t) => {
          const major = LEAGUES.includes(t.league as League)
          const body = (
            <>
              {major ? <Pin leagues={[t.league as League]} current={t.end === null} /> : <span className="pin" />}
              <span className="row-text">
                <span className="row-name">{t.name ?? t.team}</span>
                <span className="row-note">{t.league}{t.name && `, later the ${t.team}`}</span>
              </span>
              <span className="row-side">{years(t)}</span>
            </>
          )
          const hash = teamHash(teamSlug(t))
          return (
            <li key={`${t.team}-${t.league}-${t.start}-${t.end}`}>
              {major
                ? <button className="row" data-hash={hash} onClick={() => onOpen(hash)}>{body}</button>
                : <div className="row">{body}</div>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function VenueDetail({ venue: v, onOpen }: { venue: Venue; onOpen: (hash: string) => void }) {
  const facts: [string, string | null][] = [
    ['Opened', v.opened ? String(v.opened) : null],
    ['Closed', v.closed ? String(v.closed) : null],
    ['Seats', v.capacity?.toLocaleString('en-US') ?? null],
    ['Roof', v.roof && capitalize(v.roof)],
    ['Surface', v.surface && capitalize(v.surface)],
  ]

  return (
    <article className="detail">
      <Photo venue={v} />
      <header>
        <h2 tabIndex={-1}>{v.name}</h2>
        <p>{placeOf(v)}</p>
      </header>

      <dl>
        {facts.map(([label, value]) => value && (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <Tenants title="Playing here now" tenants={v.tenants.filter((t) => t.end === null)} onOpen={onOpen} />
      <Tenants title="Played here before" tenants={v.tenants.filter((t) => t.end !== null)} onOpen={onOpen} />

      {v.formerNames.length > 0 && (
        <section>
          <h3>Former names</h3>
          <ul className="names">
            {v.formerNames.map((n) => (
              <li key={`${n.name}-${n.start}`}>
                <span>{n.name}</span>
                <span className="row-side">{years(n)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {v.wikipedia && <a className="more" href={v.wikipedia}>Read more on Wikipedia</a>}
    </article>
  )
}
