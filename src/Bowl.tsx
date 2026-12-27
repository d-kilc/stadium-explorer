import { LEAGUE_COLORS, type League } from './venues'

/** The map pin as inline SVG, for the list and filters. */
export default function Bowl({ leagues, small = false }: { leagues: League[]; small?: boolean }) {
  const ring = small ? 3 : 5.5
  const r = 9 - ring / 2
  const length = 2 * Math.PI * r
  const step = length / leagues.length
  return (
    <svg className="bowl" viewBox="-11 -11 22 22" width="22" height="19" preserveAspectRatio="none" aria-hidden="true">
      <circle r="10.5" fill="#fff" />
      {leagues.map((league, i) => (
        <circle
          key={league}
          r={r}
          fill="none"
          stroke={LEAGUE_COLORS[league]}
          strokeWidth={ring}
          strokeDasharray={`${step} ${length - step}`}
          strokeDashoffset={-i * step}
          transform="rotate(-90)"
        />
      ))}
    </svg>
  )
}
