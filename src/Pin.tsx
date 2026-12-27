import { PIN } from './pins'
import type { League } from './venues'

/** The map pin as inline SVG, for lists and filters. */
export default function Pin({ leagues, current = true }: { leagues: League[]; current?: boolean }) {
  const { radius, ring } = current ? PIN.now : PIN.past
  const length = 2 * Math.PI * radius
  const step = length / leagues.length
  return (
    <svg className="pin" viewBox="-9 -9 18 18" width="16" height="16" aria-hidden="true">
      {leagues.map((league, i) => (
        <circle
          key={league}
          r={radius}
          fill="none"
          stroke={`var(--${league})`}
          strokeWidth={ring}
          strokeDasharray={`${step} ${length - step}`}
          strokeDashoffset={-i * step}
          transform="rotate(-90)"
        />
      ))}
    </svg>
  )
}
