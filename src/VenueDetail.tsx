import { useEffect, useRef } from 'react'
import { LEAGUE_COLORS, placeOf, years, type League, type Tenant, type Venue } from './venues'

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1)

function Tenants({ title, tenants }: { title: string; tenants: Tenant[] }) {
  if (!tenants.length) return null
  return (
    <section>
      <h3>{title}</h3>
      <ul className="tenants">
        {tenants.map((t) => (
          <li key={`${t.team}-${t.league}-${t.start}-${t.end}`}>
            <span className="swatch" style={{ background: LEAGUE_COLORS[t.league as League] ?? 'transparent' }} />
            <span>
              {t.team} <span className="league">{t.league}</span>
            </span>
            <span className="num">{years(t)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function VenueDetail({ venue: v, onClose }: { venue: Venue; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [v.slug])

  const facts: [string, string | null][] = [
    ['Opened', v.opened ? String(v.opened) : null],
    ['Closed', v.closed ? String(v.closed) : null],
    ['Seats', v.capacity?.toLocaleString('en-US') ?? null],
    ['Roof', v.roof && capitalize(v.roof)],
    ['Surface', v.surface && capitalize(v.surface)],
  ]

  return (
    <article className="detail">
      <button className="back" onClick={onClose}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M8 1 3 6l5 5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        All stadiums
      </button>

      {v.photo && (
        <figure>
          <img key={v.photo.src} src={v.photo.src} alt={v.name} width="960" height="600" />
          <figcaption>
            Photo: <a href={v.photo.page}>{v.photo.credit}</a>
            {v.photo.license && (
              <>, {v.photo.licenseUrl ? <a href={v.photo.licenseUrl}>{v.photo.license}</a> : v.photo.license}</>
            )}
          </figcaption>
        </figure>
      )}

      <h2 ref={heading} tabIndex={-1}>{v.name}</h2>
      <p className="place">{placeOf(v)}</p>

      <dl>
        {facts.map(([label, value]) => value && (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <Tenants title="Playing here now" tenants={v.tenants.filter((t) => t.end === null)} />
      <Tenants title="Played here before" tenants={v.tenants.filter((t) => t.end !== null)} />

      {v.formerNames.length > 0 && (
        <section>
          <h3>Former names</h3>
          <ul className="tenants names">
            {v.formerNames.map((n) => (
              <li key={`${n.name}-${n.start}`}>
                <span>{n.name}</span>
                <span className="num">{years(n)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {v.wikipedia && <a className="more" href={v.wikipedia}>Read more on Wikipedia</a>}
    </article>
  )
}
