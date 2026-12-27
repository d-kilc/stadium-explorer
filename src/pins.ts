import { LEAGUE_COLORS, type League } from './venues'

export const pinId = (leagues: League[], current: boolean) => `${current ? 'now' : 'past'}-${leagues.join('-')}`

/** A seating bowl seen from above: an oval ring split into one section per league. */
export function drawPin(leagues: League[], current: boolean, ratio = 2): ImageData {
  const w = current ? 26 : 20
  const h = current ? 22 : 17
  const canvas = document.createElement('canvas')
  canvas.width = w * ratio
  canvas.height = h * ratio
  const ctx = canvas.getContext('2d')!
  ctx.scale(ratio, ratio)

  const ellipse = (inset: number, from = 0, to = Math.PI * 2) =>
    ctx.ellipse(w / 2, h / 2, w / 2 - inset, h / 2 - inset, 0, from, to)

  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ellipse(0.5)
  ctx.fill()

  const ring = current ? 5.5 : 3
  const step = (Math.PI * 2) / leagues.length
  ctx.lineWidth = ring
  leagues.forEach((league, i) => {
    const from = -Math.PI / 2 + i * step
    ctx.strokeStyle = LEAGUE_COLORS[league]
    ctx.beginPath()
    ellipse(2 + ring / 2, from, from + step)
    ctx.stroke()
  })

  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(16, 38, 28, 0.55)'
  ctx.beginPath()
  ellipse(0.5)
  ctx.stroke()
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}
