import { assertEquals } from 'jsr:@std/assert@1'
import { sameSecret } from './secret.ts'

Deno.test('only the exact secret passes', async () => {
  assertEquals(await sameSecret('s3cret', 's3cret'), true)
  assertEquals(await sameSecret('s3creT', 's3cret'), false)
  assertEquals(await sameSecret('s3cre', 's3cret'), false)
  assertEquals(await sameSecret('', 's3cret'), false)
  assertEquals(await sameSecret(null, 's3cret'), false)
})
