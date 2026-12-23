import { beforeEach, describe, expect, it } from 'vitest'
import { clearDraft, DRAFT_KEY, loadDraft, saveDraft, type Draft, type DraftFields } from './draft'

const items = new Map<string, string>()
const store = {
  getItem: (key: string) => items.get(key) ?? null,
  setItem: (key: string, value: string) => void items.set(key, value),
  removeItem: (key: string) => void items.delete(key),
}

const empty = Object.fromEntries(
  [
    'name city country dateStart dateEnd link note role course startTime venue host',
    'federationId seriesId resultsLink price ticketsLink athletes',
  ]
    .join(' ')
    .split(' ')
    .map((name) => [name, '']),
) as DraftFields

const now = Date.parse('2026-12-23T12:00:00Z')
const draft: Draft = { userId: 'u1', savedAt: now, idempotencyKey: 'k1', fields: { ...empty, name: 'Bern Meet' } }

beforeEach(() => items.clear())

describe('draft', () => {
  it('comes back for the same account', () => {
    saveDraft(draft, store)
    expect(loadDraft('u1', now, store)).toEqual(draft)
  })

  it('is removed for another account', () => {
    saveDraft(draft, store)
    expect(loadDraft('u2', now, store)).toBeNull()
    expect(items.has(DRAFT_KEY)).toBe(false)
  })

  it('is removed after 30 days', () => {
    saveDraft(draft, store)
    expect(loadDraft('u1', now + 31 * 86_400_000, store)).toBeNull()
    expect(items.has(DRAFT_KEY)).toBe(false)
  })

  it('is not kept for an empty form or the role alone', () => {
    saveDraft({ ...draft, fields: { ...empty, role: 'Meet director' } }, store)
    expect(items.has(DRAFT_KEY)).toBe(false)
  })

  it('ignores unreadable data', () => {
    items.set(DRAFT_KEY, '{')
    expect(loadDraft('u1', now, store)).toBeNull()
  })

  it('can be cleared', () => {
    saveDraft(draft, store)
    clearDraft(store)
    expect(loadDraft('u1', now, store)).toBeNull()
  })
})
