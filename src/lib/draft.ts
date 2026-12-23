/**
 * The unsent submit form, kept in this browser's local storage so a reload, a closed tab or an
 * expired session doesn't lose it. It belongs to the account that typed it, and is removed after
 * sending, on sign-out, on account deletion and after 30 days (see the privacy policy).
 */
import type { SubmissionFields } from './submission'

export const DRAFT_KEY = 'swim-events:draft'
export const DRAFT_DAYS = 30

/** The organiser box is left out: it is a declaration, ticked again each time. */
export type DraftFields = Omit<SubmissionFields, 'organiser'>

export type Draft = {
  userId: string
  savedAt: number
  /** Kept with the draft, so a send whose answer got lost isn't stored twice */
  idempotencyKey: string
  fields: DraftFields
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

// local storage can be missing or blocked; then there is simply no draft
function storage(): Store | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** True when something worth keeping was typed. The role alone isn't: it is carried over by "Submit another". */
export function hasContent({ role: _role, ...fields }: DraftFields): boolean {
  return Object.values(fields).some((value) => String(value).trim() !== '')
}

export function saveDraft(draft: Draft, store = storage()): void {
  try {
    if (hasContent(draft.fields)) store?.setItem(DRAFT_KEY, JSON.stringify(draft))
    else store?.removeItem(DRAFT_KEY)
  } catch {
    // full or blocked: the form still works
  }
}

export function clearDraft(store = storage()): void {
  try {
    store?.removeItem(DRAFT_KEY)
  } catch {
    // nothing stored that could be removed
  }
}

/** This account's draft, or null. A draft that is too old, unreadable or someone else's is removed. */
export function loadDraft(userId: string, now = Date.now(), store = storage()): Draft | null {
  try {
    const raw = store?.getItem(DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as Draft
    if (draft.userId === userId && now - draft.savedAt < DRAFT_DAYS * 24 * 60 * 60 * 1000 && draft.fields) return draft
  } catch {
    // unreadable, removed below
  }
  clearDraft(store)
  return null
}
