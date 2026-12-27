import { colorsOf, LEAGUE_COLORS, type Theme } from './theme'
import type { League } from './venues'

/** Pin geometry in a 22-unit box, shared with the inline SVG version in Pin.tsx. */
export const PIN = { size: 22, edge: 10.5, now: { radius: 5.75, ring: 6.5 }, past: { radius: 6.5, ring: 2.6 } }

export const pinId = (leagues: League[], current: boolean) => `${current ? 'now' : 'past'}-${leagues.join('-')}`

/** A ring split into one section per league: thick for a current home, thin for a former one. */
export function drawPin(leagues: League[], current: boolean, theme: Theme, ratio = 3): ImageData {
  const { size, edge } = PIN
  const { radius, ring } = current ? PIN.now : PIN.past
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * ratio
  const ctx = canvas.getContext('2d')!
  ctx.scale(ratio, ratio)
  ctx.translate(size / 2, size / 2)

  ctx.fillStyle = colorsOf(theme).land
  ctx.beginPath()
  ctx.arc(0, 0, current ? edge : edge - 1.4, 0, Math.PI * 2)
  ctx.fill()

  const step = (Math.PI * 2) / leagues.length
  ctx.lineWidth = ring
  leagues.forEach((league, i) => {
    const from = -Math.PI / 2 + i * step
    ctx.strokeStyle = LEAGUE_COLORS[theme][league]
    ctx.beginPath()
    ctx.arc(0, 0, radius, from, from + step)
    ctx.stroke()
  })
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}
