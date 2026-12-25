// Called by a database webhook on event_submissions (insert and update). Emails Nico about new
// submissions and the organiser about decisions, through Resend. A daily pg_cron job calls it with
// {"type": "INACTIVE"} to warn the owners of unused accounts before they are deleted.
//
// Review emails to Nico stop after settings.review_emails_per_day a day (UTC), so a flood of spam
// can't use up the shared Resend budget that sign-in codes need. The rest wait for the digest: a
// pg_cron job calls this function every evening with {"type": "DIGEST"} and the same secret.
//
// Secrets (Edge Functions > Secrets): RESEND_API_KEY, NOTIFY_EMAIL, WEBHOOK_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from 'npm:@supabase/supabase-js@2.118.0'
import { decisionEmail, digestEmail, type Email, inactivityEmail, reviewEmail, type Submission } from './emails.ts'
import { sameSecret } from './secret.ts'

type WebhookPayload =
  | {
      type: 'INSERT' | 'UPDATE' | 'DELETE'
      table: string
      record: Submission | null
      old_record: Submission | null
    }
  | { type: 'DIGEST' }
  | { type: 'INACTIVE' }

const FROM = 'Swim Events <noreply@swim-events.com>'
const REPLY_TO = 'swim-events@proton.me'

const env = (name: string): string => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Missing secret ${name}`)
  return value
}

const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function send(to: string, email: Email, bcc?: string): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      bcc: bcc ? [bcc] : undefined,
      reply_to: REPLY_TO,
      subject: email.subject,
      text: email.text,
    }),
  })
  if (!response.ok) throw new Error(`Resend answered ${response.status}: ${await response.text()}`)
}

async function emailOf(userId: string): Promise<string | null> {
  const { data, error } = await supabase.auth.admin.getUserById(userId)
  if (error) throw error
  return data.user?.email ?? null
}

const dashboardUrl = () => {
  const projectRef = new URL(env('SUPABASE_URL')).hostname.split('.')[0]
  return `https://supabase.com/dashboard/project/${projectRef}/editor`
}

const today = () => new Date().toISOString().slice(0, 10)

async function markEmailed(ids: string[]): Promise<void> {
  const { error } = await supabase
    .from('event_submissions')
    .update({ review_email_sent_at: new Date().toISOString() })
    .in('id', ids)
  if (error) throw error
}

/** True while fewer review emails than settings.review_emails_per_day went out today (UTC). */
async function reviewEmailAllowed(): Promise<boolean> {
  const [{ data: settings, error: settingsError }, { count, error: countError }] = await Promise.all([
    supabase.from('settings').select('review_emails_per_day').single(),
    supabase
      .from('event_submissions')
      .select('id', { count: 'exact', head: true })
      .gte('review_email_sent_at', `${today()}T00:00:00Z`),
  ])
  if (settingsError) throw settingsError
  if (countError) throw countError
  return (count ?? 0) < settings.review_emails_per_day
}

async function onNewSubmission(submission: Submission): Promise<void> {
  if (!submission.user_id || submission.status !== 'pending') return
  if (!(await reviewEmailAllowed())) {
    console.warn('Daily review email limit reached; the submission waits for the evening digest', {
      id: submission.id,
    })
    return
  }
  const email = await emailOf(submission.user_id)
  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from('profiles').select('organisation').eq('id', submission.user_id).maybeSingle(),
    supabase
      .from('event_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', submission.user_id)
      .eq('status', 'approved'),
  ])
  await send(
    env('NOTIFY_EMAIL'),
    reviewEmail(
      submission,
      { email: email ?? 'unknown', organisation: profile?.organisation ?? null, approvedBefore: count ?? 0 },
      today(),
      dashboardUrl(),
    ),
  )
  await markEmailed([submission.id])
}

/** The evening digest: every pending submission that hasn't been emailed yet, in one email. */
async function sendDigest(): Promise<void> {
  const { data, error } = await supabase
    .from('event_submissions')
    .select('*')
    .eq('status', 'pending')
    .is('review_email_sent_at', null)
    .order('created_at', { ascending: true })
  if (error) throw error
  const waiting = (data ?? []) as Submission[]
  if (waiting.length === 0) return

  const items = await Promise.all(
    waiting.map(async (submission) => ({
      submission,
      email: (submission.user_id && (await emailOf(submission.user_id))) || 'unknown',
    })),
  )
  await send(env('NOTIFY_EMAIL'), digestEmail(items, today(), dashboardUrl()))
  await markEmailed(waiting.map((submission) => submission.id))
}

/**
 * Warns the owners of unused accounts. Only an account whose warning went out is marked, and only a
 * marked account is ever deleted (delete_stale_accounts in the database).
 */
async function warnInactiveAccounts(): Promise<void> {
  const { data, error } = await supabase.rpc('accounts_to_warn')
  if (error) throw error
  let failed = 0
  for (const account of (data ?? []) as { user_id: string; email: string; delete_on: string }[]) {
    try {
      // a copy to our inbox, so we see which accounts are about to go
      await send(account.email, inactivityEmail(account.delete_on), REPLY_TO)
      const { error: markError } = await supabase
        .from('profiles')
        .upsert({ id: account.user_id, deletion_warned_at: new Date().toISOString() })
      if (markError) throw markError
    } catch (problem) {
      // one bad address must not hold up the others
      console.error('Warning an unused account failed', { id: account.user_id }, problem)
      failed += 1
    }
  }
  if (failed) throw new Error(`${failed} inactivity warnings failed`)
}

async function onDecision(submission: Submission, before: Submission): Promise<void> {
  if (before.status !== 'pending' || submission.status === before.status || !submission.user_id) return
  const email = decisionEmail(submission)
  if (!email) return
  const address = await emailOf(submission.user_id)
  if (address) await send(address, email)
}

Deno.serve(async (request) => {
  // The webhook sends this header; anyone else calling the function is turned away
  if (!(await sameSecret(request.headers.get('x-webhook-secret'), env('WEBHOOK_SECRET')))) {
    return new Response('Forbidden', { status: 403 })
  }

  const payload = (await request.json()) as WebhookPayload

  try {
    if (payload.type === 'DIGEST') {
      await sendDigest()
      return new Response('OK')
    }
    if (payload.type === 'INACTIVE') {
      await warnInactiveAccounts()
      return new Response('OK')
    }
    if (payload.table !== 'event_submissions' || !payload.record) return new Response('Ignored')
    if (payload.type === 'INSERT') await onNewSubmission(payload.record)
    if (payload.type === 'UPDATE' && payload.old_record) await onDecision(payload.record, payload.old_record)
  } catch (error) {
    console.error(error)
    return new Response('Failed', { status: 500 })
  }
  return new Response('OK')
})
