/**
 * The loading animation: a swimmer crossing one wave like the logo's, a different stroke on each lap, in
 * medley order. Odd laps swim back the other way. Draws the inside of an SVG with viewBox 0 0 220 64.
 */
export const LAP_MS = 4400
export const STROKES = ['butterfly', 'backstroke', 'breaststroke', 'freestyle'] as const

const dot = (x: number, y: number, r: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`
const path = (d: string, extra = '') => `<path d="${d}"${extra}/>`
const turned = (d: string, x: number, y: number, degrees: number, extra = '') =>
  path(d, ` transform="translate(${x} ${y}) rotate(${degrees})"${extra}`)

/** `elapsed` is the time since the swimmer set off, in ms. */
export function swimmerFrame(elapsed: number): string {
  const lap = Math.floor(elapsed / LAP_MS) % STROKES.length
  const stroke = STROKES[lap]!
  const back = lap % 2 === 1
  // the share of this lap that is done
  const t = (elapsed % LAP_MS) / LAP_MS
  const wave = (x: number) => 42 + 4.5 * Math.sin((2 * Math.PI * (x + t * 80)) / 40)
  let line = ''
  for (let x = -4; x <= 224; x += 2) line += `${x === -4 ? 'M' : 'L'}${x} ${wave(x).toFixed(2)}`

  const x = -30 + t * 280
  // the arms go round four times a lap
  const angle = ((t * 4) % 1) * 360
  const phase = (angle * Math.PI) / 180
  let y = 38 + (wave(x) - 42) * 0.35
  let tilt = ((wave(x + 8) - wave(x - 8)) / 16) * 6
  let body: string
  let splash: [number, number]

  if (stroke === 'butterfly') {
    // both arms swing over together while the chest lifts, then the body dives under
    const lift = Math.sin(phase + Math.PI)
    y -= lift * 3.5
    tilt -= lift * 9
    const arm = (offset: number, opacity: number) =>
      turned('M0 0 Q11 -13 25 -7', 3, -3, ((angle + offset) % 360) + 180, ` opacity="${opacity}"`)
    body = path('M-21 4 Q-13 -7 -3 -3 T10 -5') + arm(-16, 0.55) + arm(0, 1) + dot(16, -8, 5.5)
    splash = [-27, -2]
  } else if (stroke === 'backstroke') {
    // face up, straight arms turning like a windmill, feet kicking
    const arm = (offset: number) => turned('M0 0 L21 0', 5, -2, ((angle + offset) % 360) + 180)
    const kick = Math.sin(phase * 3) * 4
    body =
      path('M-15 0 Q-3 -4 9 -1') +
      path(`M-15 0 L-24 ${-2 - kick}`) +
      arm(0) +
      arm(180) +
      dot(17, -4, 5.5) +
      dot(19, -10.5, 1.8)
    splash = [-30, -5 - kick]
  } else if (stroke === 'breaststroke') {
    // head and shoulders rise on the pull, then glide forward with the arms stretched; frog kick behind
    const pull = Math.max(0, Math.sin(phase))
    const glide = Math.max(0, -Math.sin(phase))
    y -= pull * 6 - 1
    tilt -= pull * 14
    body =
      path(`M-15 2 Q-5 ${-3 - pull * 5} 8 -4`) +
      path(`M5 -3 Q${16 - 6 * pull} ${-1 + 7 * pull} ${27 - 15 * pull} ${-3 + 5 * pull}`) +
      path(`M-15 2 L${-20 + 4 * glide} ${-1 - 9 * glide} L${-28 + 3 * glide} ${1 - 2 * glide}`) +
      dot(15, -9 - pull, 5.5)
    splash = [-31, -3]
  } else {
    const arm = (offset: number) => turned('M0 0 Q-1 -19 17 -15', 3, -3, ((angle + offset) % 360) - 70)
    body = path('M-19 3 Q-5 -9 9 -4') + arm(0) + arm(180) + dot(16, -6, 5.5)
    splash = [-25, -4]
  }

  const behind = (dx: number, dy: number, r: number) => dot(back ? 220 - x - dx : x + dx, y + dy, r)
  return (
    `<clipPath id="swim-air"><path d="${line}L224 -4L-4 -4Z"/></clipPath>` +
    `<g clip-path="url(#swim-air)"><g transform="${back ? 'translate(220 0) scale(-1 1) ' : ''}translate(${x} ${y}) rotate(${tilt})" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round">${body}</g></g>` +
    `<path d="${line}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>` +
    `<g opacity="${0.35 + 0.3 * Math.abs(Math.sin(t * 50))}">${behind(splash[0], splash[1], 1.8)}${behind(splash[0] - 6, splash[1] + 3, 1.3)}</g>`
  )
}
