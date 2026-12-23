import { describe, expect, it } from 'vitest'
import { fieldsFromSubmission } from './submission'
import { pageMayBeMissing, progressSteps, stepDate } from './submission-progress'

const sent = { kind: 'new', created_at: '2026-12-20T09:00:00Z', reviewed_at: null } as const
const decided = { ...sent, reviewed_at: '2026-12-23T08:00:00Z' }
const summary = (steps: ReturnType<typeof progressSteps>) => steps.map(({ label, state }) => `${label}:${state}`)

describe('progressSteps', () => {
  it('shows a waiting submission as in review', () => {
    expect(summary(progressSteps({ ...sent, status: 'pending' }))).toEqual([
      'Submitted:done',
      'In review:current',
      'Published:upcoming',
    ])
  })

  it('ends an approved one in Published, with the decision date', () => {
    const steps = progressSteps({ ...decided, status: 'approved' })
    expect(summary(steps)).toEqual(['Submitted:done', 'In review:done', 'Published:current'])
    expect(steps[2].date).toBe(decided.reviewed_at)
  })

  it('ends a rejected one in Not accepted', () => {
    expect(summary(progressSteps({ ...decided, status: 'rejected' })).at(-1)).toBe('Not accepted:declined')
  })

  it('ends a claim in Linked to you', () => {
    expect(progressSteps({ ...decided, kind: 'claim', status: 'approved' })[2].label).toBe('Linked to you')
  })
})

describe('stepDate', () => {
  const today = { year: 2026, month: 12, day: 23 }

  it('leaves out the current year only', () => {
    expect(stepDate('2026-12-22T12:00:00Z', today)).toBe('22 Dec')
    expect(stepDate('2025-11-02T12:00:00Z', today)).toBe('2 Nov 2025')
  })
})

describe('pageMayBeMissing', () => {
  const now = new Date('2026-12-23T12:00:00Z')

  it('is true for the first 24 hours after approval', () => {
    expect(pageMayBeMissing('2026-12-22T13:00:00Z', now)).toBe(true)
    expect(pageMayBeMissing('2026-12-22T11:00:00Z', now)).toBe(false)
    expect(pageMayBeMissing(null, now)).toBe(false)
  })
})

describe('fieldsFromSubmission', () => {
  const row = {
    name: 'Lake Thun Open Water',
    city: 'Thun',
    country: 'SUI',
    dateStart: '2027-07-17',
    dateEnd: '2027-07-17',
    link: '',
    note: null,
    organiser_role: 'Meet director',
    course: 'OW',
    start_time: '09:30:00',
    venue: null,
    host: null,
    federation_id: 2,
    series_id: null,
    results_link: null,
    price: null,
    tickets_link: null,
    athletes: ['A. One', 'B. Two'],
  }

  it('turns a stored row back into form values, with the organiser box unticked', () => {
    expect(fieldsFromSubmission(row)).toMatchObject({
      startTime: '09:30',
      federationId: '2',
      seriesId: '',
      note: '',
      athletes: 'A. One, B. Two',
      role: 'Meet director',
      organiser: false,
    })
  })
})
