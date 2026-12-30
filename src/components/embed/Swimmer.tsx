import { useEffect, useRef } from 'preact/hooks'
import { LAP_MS, swimmerFrame } from '../../lib/swimmer'

/** The loading animation of the site's Submit and Account pages (SwimLoader.astro), for the widget. */
export function Swimmer() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      svg.innerHTML = swimmerFrame(LAP_MS * 0.45)
      return
    }
    let from: number | undefined
    let frame = requestAnimationFrame(function draw(now) {
      from ??= now
      svg.innerHTML = swimmerFrame(now - from)
      frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return <svg ref={ref} class="embed__swimmer" viewBox="0 0 220 64" aria-hidden="true" />
}
