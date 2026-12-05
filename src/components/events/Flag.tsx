import { useState } from 'preact/hooks'
import { flagUrl } from '../../lib/locations'

/** A decorative round flag; the country is always named in the text next to it. Gone if the file is missing. */
export function Flag({ code }: { code: string }) {
  const [broken, setBroken] = useState(false)
  const src = flagUrl(code)
  if (!src || broken) return null
  return (
    <img
      class="flag"
      src={src}
      alt=""
      width="18"
      height="18"
      decoding="async"
      loading="lazy"
      onError={() => setBroken(true)}
    />
  )
}
