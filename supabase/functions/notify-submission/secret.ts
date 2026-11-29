/**
 * True when `given` equals `expected`, in a time that doesn't depend on where they differ, so the
 * webhook secret can't be guessed one character at a time. Both sides are hashed first, which also
 * hides the secret's length.
 */
export async function sameSecret(given: string | null, expected: string): Promise<boolean> {
  if (given === null) return false
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i]
  return difference === 0
}
