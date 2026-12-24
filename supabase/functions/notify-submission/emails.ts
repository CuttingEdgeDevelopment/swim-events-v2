// The emails the site sends: one to Nico for every new submission, one to the organiser when a
// submission is approved or rejected, and a warning before an unused account is deleted. Plain text only, so they read the same
// in every mail program and screen reader.

export type Submission = {
  id: string
  user_id: string | null
  kind: 'new' | 'claim' | 'correction' | 'cancellation'
  event_id: number | null
  name: string
  city: string
  country: string
  dateStart: string
  dateEnd: string
  link: string
  note: string | null
  organiser_role: string
  status: 'pending' | 'approved' | 'rejected' | 'spam' | 'withdrawn'
  review_note: string | null
  created_at: string
}

export type Organiser = {
  email: string
  organisation: string | null
  approvedBefore: number
}

export type Email = { subject: string; text: string }

const SITE = 'https://swim-events.com'
const SIGNATURE =
  '\n--\nSwim Events (swim-events.com), run by ProSwimWorkouts\nReply to this email if you have any questions.'

/** "14–15 Nov 2026", or "14 Nov 2026" for a one-day event. */
export function formatDates(start: string, end: string): string {
  const format = (date: string, parts: Intl.DateTimeFormatOptions) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...parts, timeZone: 'UTC' })
  if (start === end) return format(start, { day: 'numeric', month: 'short', year: 'numeric' })
  const [startYear, startMonth] = start.split('-')
  const [endYear, endMonth] = end.split('-')
  if (startYear === endYear && startMonth === endMonth) {
    return `${format(start, { day: 'numeric' })}–${format(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
  }
  if (startYear === endYear) {
    return `${format(start, { day: 'numeric', month: 'short' })} – ${format(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
  }
  return `${format(start, { day: 'numeric', month: 'short', year: 'numeric' })} – ${format(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

/** Whole days from `today` to `date`, both YYYY-MM-DD. */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}

/** The email to Nico about a new submission or claim. */
export function reviewEmail(submission: Submission, organiser: Organiser, today: string, dashboardUrl: string): Email {
  const isClaim = submission.kind === 'claim'
  const days = daysUntil(submission.dateStart, today)
  const lines = [
    isClaim
      ? 'An organiser wants to claim an event that is already listed.'
      : 'A new competition is waiting for review.',
    '',
    `Event: ${submission.name}`,
    `Place: ${submission.city}, ${submission.country}`,
    `Dates: ${formatDates(submission.dateStart, submission.dateEnd)} (starts in ${days} ${days === 1 ? 'day' : 'days'})`,
    `Website: ${submission.link || 'none'}`,
  ]
  if (isClaim) lines.push(`Listed event id: ${submission.event_id}`)
  if (submission.note) lines.push('', 'Note from the organiser:', submission.note)
  lines.push(
    '',
    `From: ${organiser.email}`,
    `Role: ${submission.organiser_role}`,
    `Organisation (profile): ${organiser.organisation || 'not given'}`,
    `Events approved before: ${organiser.approvedBefore}`,
    '',
    'To decide, open event_submissions in the table editor and set status to approved, rejected or spam:',
    dashboardUrl,
    `Submission id: ${submission.id}`,
  )
  return {
    subject: `${isClaim ? 'Claim' : 'New event'}: ${submission.name}`,
    text: lines.join('\n'),
  }
}

/** A submission in the evening digest, with the organiser's email address. */
export type DigestItem = { submission: Submission; email: string }

/**
 * One email to Nico listing the submissions that came in after the day's review email limit
 * (settings.review_emails_per_day) was reached.
 */
export function digestEmail(items: DigestItem[], today: string, dashboardUrl: string): Email {
  const count = `${items.length} ${items.length === 1 ? 'submission' : 'submissions'}`
  const lines = [
    `${count} came in after today's limit of review emails, so they're collected here.`,
    'If this looks like a flood of spam, switch submissions_open off in the settings table.',
  ]
  for (const { submission, email } of items) {
    const days = daysUntil(submission.dateStart, today)
    lines.push(
      '',
      `${submission.kind === 'claim' ? 'Claim' : 'New event'}: ${submission.name}`,
      `  ${submission.city}, ${submission.country} · ${formatDates(submission.dateStart, submission.dateEnd)} (starts in ${days} ${days === 1 ? 'day' : 'days'})`,
      `  From: ${email} · Role: ${submission.organiser_role}`,
      `  Submission id: ${submission.id}`,
    )
  }
  lines.push('', 'To decide, open event_submissions in the table editor:', dashboardUrl)
  return { subject: `Review digest: ${count}`, text: lines.join('\n') }
}

/**
 * The warning before an unused account is deleted (supabase/migrations/…_account_cleanup.sql).
 * `deleteOn` is YYYY-MM-DD.
 */
export function inactivityEmail(deleteOn: string): Email {
  const date = formatDates(deleteOn, deleteOn)
  return {
    subject: `Your Swim Events account will be deleted on ${date}`,
    text: [
      "You haven't used your Swim Events account for a long time.",
      `To keep it, sign in before ${date}:\n${SITE}/account`,
      "If you don't, we delete your account, profile and email address. Events that are published stay on the site.",
      SIGNATURE,
    ].join('\n\n'),
  }
}

/** The email to the organiser once their submission is decided, or null when none is sent. */
export function decisionEmail(submission: Submission): Email | null {
  const event = `${submission.name} (${formatDates(submission.dateStart, submission.dateEnd)}, ${submission.city})`

  if (submission.status === 'approved' && submission.kind === 'claim') {
    return {
      subject: `You're linked to ${submission.name}`,
      text: [
        `We've confirmed that you organise ${event}.`,
        'The event is now linked to your account, and you can see it on your Account page.',
        reviewNote(submission),
        `${SITE}/account`,
        SIGNATURE,
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  }
  if (submission.status === 'approved') {
    return {
      subject: `Your event is listed: ${submission.name}`,
      text: [
        `Good news: ${event} is now listed on Swim Events. Its own event page can take up to 24 hours to appear.`,
        reviewNote(submission),
        SITE,
        SIGNATURE,
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  }
  if (submission.status === 'rejected') {
    return {
      subject: `We couldn't accept ${submission.name}`,
      text: [
        submission.kind === 'claim'
          ? `We couldn't link ${event} to your account.`
          : `We couldn't add ${event} to Swim Events.`,
        submission.review_note ? `Reason: ${submission.review_note}` : '',
        ...nextSteps(submission),
        SIGNATURE,
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  }
  // spam and withdrawn get no email
  return null
}

// only a new event can be fixed and sent again from the Account page, not a claim
function nextSteps(submission: Submission): string[] {
  if (submission.kind !== 'new') {
    return ['If you think this is a mistake, or you can show that you organise the event, just reply to this email.']
  }
  return [
    `You can fix it and send it again: choose "Fix and resubmit" on your Account page within 30 days.\n${SITE}/account`,
    'If you think this is a mistake, just reply to this email.',
  ]
}

function reviewNote(submission: Submission): string {
  return submission.review_note ? `A note from us: ${submission.review_note}` : ''
}
