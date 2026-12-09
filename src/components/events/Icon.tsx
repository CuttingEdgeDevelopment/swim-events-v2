// Lucide icons (lucide.dev, ISC licence), the same set the Astro templates use through astro-icon
const ICONS = {
  flame: <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0a5 5 0 0 1 1-3a1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />,
  rocket: (
    <>
      <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09" />
      <path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z" />
      <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05" />
    </>
  ),
  share: (
    <>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.59 13.51l6.83 3.98m-.01-10.98l-6.82 3.98" />
    </>
  ),
  check: <path d="M20 6L9 17l-5-5" />,
  chevron: <path d="m6 9l6 6l6-6" />,
  sliders: (
    <>
      <path d="M4 6h10m4 0h2M4 12h4m4 0h8M4 18h10m4 0h2" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="16" cy="18" r="2" />
    </>
  ),
}

/** An icon beside text, sized to it (1.1em, like the Astro templates). */
export function Icon({ name, size = '1.1em', hidden }: { name: keyof typeof ICONS; size?: string; hidden?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      hidden={hidden}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      {ICONS[name]}
    </svg>
  )
}
