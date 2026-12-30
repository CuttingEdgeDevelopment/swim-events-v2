import { auth, loadProfile } from '../lib/auth'
import { dateRangeSeparator, formatDateRange, isoDate, localToday } from '../lib/countdown'
import { COUNTRIES } from '../lib/countries'
import { clearDraft, loadDraft, saveDraft, type Draft, type DraftFields } from '../lib/draft'
import { listLocation } from '../lib/locations'
import {
  earliestStart,
  fieldsFromSubmission,
  isClaimable,
  latestEnd,
  latestStart,
  normaliseLink,
  NOTE_MAX,
  parseAthletes,
  possibleDuplicates,
  sendProblem,
  shortDate,
  validateOrganiser,
  validateSubmission,
  type FieldError,
  type FieldName,
  type StoredSubmission,
  type SubmissionFields,
} from '../lib/submission'
import { fetchEvents, type SwimEvent } from '../lib/supabase'
import {
  clearFieldError,
  clearFieldErrors,
  isBusy,
  setBusy,
  showErrorSummary,
  showFieldError,
  showNotice,
} from './form-errors'
import { handleSignInLink, initSignIn, type SignIn } from './sign-in'

type View = 'loading' | 'signed-out' | 'closed' | 'blocked' | 'waiting' | 'form' | 'success'

const numberFormat = new Intl.NumberFormat('en-GB')

function dateText(event: Pick<SwimEvent, 'dateStart' | 'dateEnd'>): string {
  const range = formatDateRange(event.dateStart, event.dateEnd)
  return range.start ? `${range.start}${dateRangeSeparator(range)}${range.end}` : range.end
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function initSubmit(): void {
  const root = document.getElementById('submit-page')
  if (!root || root.dataset.bound) return
  root.dataset.bound = 'true'
  const page: HTMLElement = root

  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => page.querySelector<T>(selector)!
  const field = <T extends HTMLElement = HTMLElement>(name: string) => $<T>(`[data-field="${name}"]`)

  const form = $<HTMLFormElement>('form[data-view="form"]')
  const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
  const summary = field('summary')
  const sendNotice = field('send-notice')
  const sendStatus = field('send-status')
  const inputs = {
    name: $<HTMLInputElement>('#name'),
    city: $<HTMLInputElement>('#city'),
    country: $<HTMLSelectElement>('#country'),
    dateStart: $<HTMLInputElement>('#dateStart'),
    dateEnd: $<HTMLInputElement>('#dateEnd'),
    link: $<HTMLInputElement>('#link'),
    note: $<HTMLTextAreaElement>('#note'),
    role: $<HTMLInputElement>('#role'),
    organiser: $<HTMLInputElement>('#organiser'),
    course: $<HTMLSelectElement>('#course'),
    startTime: $<HTMLInputElement>('#startTime'),
    venue: $<HTMLInputElement>('#venue'),
    host: $<HTMLInputElement>('#host'),
    federationId: $<HTMLSelectElement>('#federationId'),
    seriesId: $<HTMLSelectElement>('#seriesId'),
    resultsLink: $<HTMLInputElement>('#resultsLink'),
    price: $<HTMLInputElement>('#price'),
    ticketsLink: $<HTMLInputElement>('#ticketsLink'),
    athletes: $<HTMLInputElement>('#athletes'),
  }

  let signIn: SignIn
  let events: SwimEvent[] = []
  let email = ''
  let userId = ''
  // nothing is saved until an earlier draft has been restored, so it can't be overwritten first
  let draftReady = false
  let draftTimer: number | undefined
  let waiting = 0
  let idempotencyKey: string = crypto.randomUUID()
  // set when the session ran out while sending, so the form is sent again after signing in
  let resend: (() => void) | null = null

  function show(view: View): void {
    page.querySelectorAll<HTMLElement>('[data-view]').forEach((element) => {
      const views = element.dataset.view!
      element.hidden = views !== view && !(views === 'signed-in' && view !== 'signed-out' && view !== 'loading')
    })
    if (view === 'signed-out') signIn.show()
    else signIn.hide()
  }

  function values(): SubmissionFields {
    return {
      name: inputs.name.value,
      city: inputs.city.value,
      country: inputs.country.value,
      dateStart: inputs.dateStart.value,
      dateEnd: inputs.dateEnd.value,
      link: inputs.link.value,
      note: inputs.note.value,
      role: inputs.role.value,
      organiser: inputs.organiser.checked,
      course: inputs.course.value,
      startTime: inputs.startTime.value,
      venue: inputs.venue.value,
      host: inputs.host.value,
      federationId: inputs.federationId.value,
      seriesId: inputs.seriesId.value,
      resultsLink: inputs.resultsLink.value,
      price: inputs.price.value,
      ticketsLink: inputs.ticketsLink.value,
      athletes: inputs.athletes.value,
    }
  }

  /** The optional details as the columns they are stored in; empty ones are null. */
  function details() {
    const fields = values()
    const text = (value: string) => value.trim() || null
    const athletes = parseAthletes(fields.athletes)
    return {
      course: fields.course || null,
      start_time: fields.startTime || null,
      venue: text(fields.venue),
      host: text(fields.host),
      federation_id: fields.federationId ? Number(fields.federationId) : null,
      series_id: fields.seriesId ? Number(fields.seriesId) : null,
      results_link: normaliseLink(fields.resultsLink) || null,
      price: text(fields.price),
      tickets_link: normaliseLink(fields.ticketsLink) || null,
      athletes: athletes.length ? athletes : null,
    }
  }

  /** Fills a dropdown of the governing bodies or series; a failure leaves it empty, which is fine. */
  async function fillList(
    select: HTMLSelectElement,
    table: 'federations' | 'series',
    label: (row: { name: string; abbreviation?: string }) => string,
  ): Promise<void> {
    const { data, error } = await auth.from(table).select('*').order('name')
    if (error || !data) return
    const chosen = select.value
    select.replaceChildren(
      select.options[0],
      ...data.map((row: { id: number; name: string; abbreviation?: string }) => {
        const option = document.createElement('option')
        option.value = String(row.id)
        option.textContent = label(row)
        return option
      }),
    )
    select.value = chosen
  }

  function setDateLimits(): void {
    const today = localToday()
    const earliest = earliestStart(today)
    field('earliest').textContent = ` (${shortDate(earliest)} or later)`
    inputs.dateStart.min = earliest
    inputs.dateStart.max = latestStart(today)
    const start = inputs.dateStart.value
    inputs.dateEnd.min = start || earliest
    inputs.dateEnd.max = start ? latestEnd(start) : ''
  }

  function updateWaitingLine(): void {
    const line = field('waiting-line')
    line.hidden = waiting === 0
    line.textContent = `You have ${plural(waiting, 'event')} waiting for review.`
  }

  // "Is it one of these?" for listed events in the same country on overlapping dates
  function updateDuplicates(): void {
    const box = field('duplicates')
    const today = localToday()
    const matches = possibleDuplicates(
      events,
      inputs.country.value,
      inputs.dateStart.value,
      inputs.dateEnd.value,
    ).filter((event) => isClaimable(event, today))
    const wasHidden = box.hidden
    box.hidden = matches.length === 0
    if (!matches.length) return

    field('duplicates-country').textContent = COUNTRIES[inputs.country.value]?.name ?? inputs.country.value
    const list = field('duplicates-list')
    list.replaceChildren(
      ...matches.map((event) => {
        const item = document.createElement('li')
        const text = document.createElement('p')
        const name = event.link ? document.createElement('a') : document.createElement('strong')
        name.textContent = event.name
        if (name instanceof HTMLAnchorElement) {
          name.href = event.link!
          name.target = '_blank'
          name.rel = 'noopener'
        }
        text.append(name, `, ${listLocation(event)}, ${dateText(event)}`)

        const claim = document.createElement('button')
        claim.type = 'button'
        claim.className = 'button button--secondary'
        claim.innerHTML =
          '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>'
        const label = document.createElement('span')
        label.dataset.label = ''
        label.textContent = `I organise ${event.name}, claim it`
        claim.append(label)
        claim.addEventListener('click', () => sendClaim(event, claim))
        item.append(text, claim)
        return item
      }),
    )
    if (wasHidden)
      sendStatus.textContent = `${plural(matches.length, 'similar event')} already listed, shown under the dates.`
  }

  let noteTimer: number | undefined
  function updateNoteCount(): void {
    const text = `${numberFormat.format(inputs.note.value.length)} of ${numberFormat.format(NOTE_MAX)} characters`
    $('#note-count').textContent = text
    // read out once typing pauses, not on every key
    window.clearTimeout(noteTimer)
    noteTimer = window.setTimeout(() => (field('note-status').textContent = text), 1000)
  }

  function showErrors(errors: FieldError[], messages: string[] = []): void {
    // a problem in the optional details needs the section open, so the message can be reached
    const more = field<HTMLDetailsElement>('more-details')
    if (errors.some(({ field: name }) => more.contains(inputs[name]))) more.open = true
    const shown = errors.map(({ field: name, message }) => {
      showFieldError(inputs[name], message)
      return { input: inputs[name], message }
    })
    showErrorSummary(summary, shown, messages)
  }

  function resetMessages(): void {
    clearFieldErrors(form)
    showErrorSummary(summary, [])
    showNotice(sendNotice, null)
  }

  /** Handles a refused insert. Returns true when the submission did arrive after all. */
  function handleProblem(error: Parameters<typeof sendProblem>[0], retry: () => void): boolean {
    const problem = sendProblem(error, localToday())
    switch (problem.kind) {
      case 'duplicate':
        return true
      case 'signed-out':
        resend = retry
        show('signed-out')
        return false
      case 'closed':
        show('closed')
        $('#closed-heading').focus()
        return false
      case 'blocked':
        show('blocked')
        $('#blocked-heading').focus()
        return false
      case 'waiting':
        field('waiting-count').textContent = plural(waiting || 1, 'event')
        show('waiting')
        $('#waiting-heading').focus()
        return false
      case 'field':
        showErrors([{ field: problem.field, message: problem.message }])
        return false
      case 'message':
        showErrorSummary(summary, [], [problem.message])
        return false
    }
  }

  function showSuccess(details: { name: string; place: string; dates: string; claim: boolean }): void {
    field('done-heading').textContent = details.claim ? 'Thanks, we’ll check your claim' : 'Thanks, we’ve got it'
    field('done-name').textContent = details.name
    field('done-details').textContent = `${details.place} · ${details.dates}`
    field('done-what').textContent = details.claim
      ? 'is now waiting for us to confirm that you organise it.'
      : 'is now waiting for review.'
    field('done-after').textContent = details.claim
      ? 'Once it’s confirmed, the event is linked to your account.'
      : 'Once it’s approved, it’s listed right away. Its own event page can take up to 24 hours to appear.'
    field('done-email').textContent = email
    waiting += 1
    dropDraft()
    updateWaitingLine()
    idempotencyKey = crypto.randomUUID()
    show('success')
    $('#done-heading').focus()
  }

  async function sendEvent(): Promise<void> {
    if (isBusy(submitButton)) return
    resetMessages()
    const fields = values()
    const errors = validateSubmission(fields, localToday())
    if (errors.length) {
      showErrors(errors)
      return
    }

    const link = normaliseLink(fields.link)
    inputs.link.value = link
    inputs.resultsLink.value = normaliseLink(fields.resultsLink)
    inputs.ticketsLink.value = normaliseLink(fields.ticketsLink)
    setBusy(submitButton, true, 'Sending…')
    sendStatus.textContent = 'Sending the event…'
    const { error } = await auth.from('event_submissions').insert({
      kind: 'new',
      name: fields.name.trim(),
      city: fields.city.trim(),
      country: fields.country,
      dateStart: fields.dateStart,
      dateEnd: fields.dateEnd,
      link,
      note: fields.note.trim() || null,
      organiser_role: fields.role.trim(),
      organiser_confirmed: true,
      idempotency_key: idempotencyKey,
      ...details(),
    })
    setBusy(submitButton, false, '')
    sendStatus.textContent = ''
    if (error && !handleProblem(error, () => form.requestSubmit())) return

    showSuccess({
      name: fields.name.trim(),
      place: `${fields.city.trim()}, ${COUNTRIES[fields.country]?.name ?? fields.country}`,
      dates: dateText(fields),
      claim: false,
    })
  }

  async function sendClaim(event: SwimEvent, button: HTMLButtonElement): Promise<void> {
    if (isBusy(button)) return
    resetMessages()
    const fields = values()
    const errors = validateOrganiser(fields)
    if (errors.length) {
      showErrors(errors)
      return
    }

    setBusy(button, true, 'Sending…')
    sendStatus.textContent = 'Sending your claim…'
    // the database copies the listed event's details into the claim
    const { error } = await auth.from('event_submissions').insert({
      kind: 'claim',
      event_id: event.id,
      name: event.name,
      city: event.city ?? '',
      country: event.country ?? '',
      dateStart: event.dateStart,
      dateEnd: event.dateEnd,
      organiser_role: fields.role.trim(),
      organiser_confirmed: true,
      idempotency_key: idempotencyKey,
    })
    setBusy(button, false, '')
    sendStatus.textContent = ''
    if (error && !handleProblem(error, () => sendClaim(event, button))) return

    showSuccess({ name: event.name, place: listLocation(event), dates: dateText(event), claim: true })
  }

  /** Puts values into the form and opens the optional details if any of them is set. */
  function fill(fields: DraftFields): void {
    for (const [name, input] of Object.entries(inputs) as [FieldName, (typeof inputs)[keyof typeof inputs]][]) {
      if (name !== 'organiser') input.value = fields[name] ?? ''
    }
    inputs.organiser.checked = false
    const optional = ['course', 'startTime', 'venue', 'host', 'federationId', 'seriesId', 'resultsLink'] as const
    if ([...optional, 'price', 'ticketsLink', 'athletes'].some((name) => fields[name as keyof DraftFields])) {
      field<HTMLDetailsElement>('more-details').open = true
    }
  }

  function storeDraft(): void {
    window.clearTimeout(draftTimer)
    if (!draftReady) return
    const { organiser, ...fields } = values()
    void organiser // a declaration, never saved
    saveDraft({ userId, savedAt: Date.now(), idempotencyKey, fields })
  }

  /** Forgets the draft, after sending or on request. */
  function dropDraft(): void {
    window.clearTimeout(draftTimer)
    clearDraft()
    field('draft-notice').hidden = true
  }

  async function restoreDraft(draft: Draft, listsLoaded: Promise<unknown>): Promise<void> {
    await listsLoaded
    fill(draft.fields)
    idempotencyKey = draft.idempotencyKey
    field('draft-date').textContent = shortDate(new Date(draft.savedAt).toISOString())
    field('draft-notice').hidden = false
    updateNoteCount()
  }

  /**
   * "Fix and resubmit" on the Account page links to /submit?from=<id>: fill the form with that
   * submission. Row-level security only returns the signed-in organiser's own rows. Sending it
   * makes a new submission; the old one is not changed.
   */
  async function fillFromRejected(listsLoaded: Promise<unknown>): Promise<boolean> {
    const url = new URL(location.href)
    const id = url.searchParams.get('from')
    if (!id) return false
    url.searchParams.delete('from')
    history.replaceState(history.state, '', url)

    const { data, error } = await auth
      .from('event_submissions')
      .select('*')
      .eq('id', id)
      .eq('kind', 'new')
      .eq('status', 'rejected')
      .maybeSingle<StoredSubmission & { review_note: string | null }>()
    const notice = field('prefill-notice')
    notice.hidden = false
    if (error || !data) {
      notice.textContent = 'We couldn’t load your earlier submission. You can fill in the event below.'
      return false
    }

    // a draft typed earlier would be lost
    if (loadDraft(userId) && !window.confirm('Replace your unsent draft with the submission we didn’t accept?')) {
      notice.hidden = true
      return false
    }

    // the dropdowns need their options before a value can be chosen
    await listsLoaded
    fill(fieldsFromSubmission(data))
    idempotencyKey = crypto.randomUUID()
    field('draft-notice').hidden = true
    notice.textContent = `Filled in from the submission we didn’t accept.${
      data.review_note ? ` Our note: “${data.review_note}”` : ''
    } Check the details, tick the box at the end and send it again.`
    updateNoteCount()
    return true
  }

  async function loadSignedIn(fromSignIn: boolean): Promise<void> {
    const { data } = await auth.auth.getSession()
    const session = data.session
    if (!session) {
      show('signed-out')
      return
    }
    email = session.user.email ?? ''
    // signing in again after the session ran out keeps what is in the form
    const sameUser = userId === session.user.id
    if (userId && !sameUser) {
      // someone else signed in: nothing typed by the previous account may stay
      form.reset()
      updateNoteCount()
      idempotencyKey = crypto.randomUUID()
      resend = null
    }
    userId = session.user.id
    field('user-email').textContent = email

    try {
      const today = isoDate(localToday())
      const [profile, pending, listed] = await Promise.all([
        loadProfile(),
        auth.from('event_submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        fetchEvents(),
      ])
      if (pending.error) throw pending.error
      waiting = pending.count ?? 0
      events = listed.filter((event) => event.dateEnd >= today)
      field('load-notice').hidden = true

      if (profile?.blocked) {
        show('blocked')
        if (fromSignIn) $('#blocked-heading').focus()
        return
      }
    } catch (error) {
      console.error('Loading the account failed:', error)
      show('loading')
      $('[data-view="loading"]').hidden = true
      field('load-notice').hidden = false
      return
    }

    // the lists only fill the optional dropdowns, so the form doesn't wait for them
    const listsLoaded = Promise.all([
      fillList(inputs.federationId, 'federations', (row) => `${row.name} (${row.abbreviation})`),
      fillList(inputs.seriesId, 'series', (row) => row.name),
    ])
    if (!draftReady || !sameUser) {
      draftReady = false
      if (!(await fillFromRejected(listsLoaded))) {
        const draft = loadDraft(userId)
        if (draft) await restoreDraft(draft, listsLoaded)
      }
      draftReady = true
      storeDraft()
    }
    setDateLimits()
    updateWaitingLine()
    updateDuplicates()
    show('form')
    if (resend) {
      const retry = resend
      resend = null
      retry()
    } else if (fromSignIn) {
      $('#form-heading').focus()
    }
  }

  signIn = initSignIn($('[data-sign-in]'), () => loadSignedIn(true))

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    storeDraft()
    sendEvent()
  })
  // saved while typing, and once more when the page is left
  for (const type of ['input', 'change']) {
    form.addEventListener(type, () => {
      window.clearTimeout(draftTimer)
      draftTimer = window.setTimeout(storeDraft, 300)
    })
  }
  window.addEventListener('pagehide', () => {
    // only while the form is in use, so a sent or signed-out form isn't saved again
    if (!form.hidden) storeDraft()
  })
  $('[data-action="clear-draft"]').addEventListener('click', () => {
    form.reset()
    dropDraft()
    idempotencyKey = crypto.randomUUID()
    resetMessages()
    updateNoteCount()
    setDateLimits()
    updateDuplicates()
    sendStatus.textContent = 'Draft cleared.'
    $('#form-heading').focus()
  })
  inputs.dateStart.addEventListener('change', () => {
    // a one-day event is the most common, so the last day follows the first
    const start = inputs.dateStart.value
    if (start && (!inputs.dateEnd.value || inputs.dateEnd.value < start || inputs.dateEnd.value > latestEnd(start))) {
      inputs.dateEnd.value = start
    }
    setDateLimits()
    updateDuplicates()
  })
  inputs.dateEnd.addEventListener('change', updateDuplicates)
  inputs.country.addEventListener('change', updateDuplicates)
  inputs.note.addEventListener('input', updateNoteCount)
  // a fixed field loses its message straight away; the summary updates on the next send
  Object.values(inputs).forEach((input) =>
    input.addEventListener('change', () => {
      if (input.getAttribute('aria-invalid') === 'true') clearFieldError(input)
    }),
  )
  inputs.link.addEventListener('blur', () => (inputs.link.value = normaliseLink(inputs.link.value)))
  inputs.resultsLink.addEventListener(
    'blur',
    () => (inputs.resultsLink.value = normaliseLink(inputs.resultsLink.value)),
  )
  inputs.ticketsLink.addEventListener(
    'blur',
    () => (inputs.ticketsLink.value = normaliseLink(inputs.ticketsLink.value)),
  )

  $('[data-action="sign-out"]').addEventListener('click', async () => {
    await auth.auth.signOut({ scope: 'local' })
    // a shared computer must not keep the draft
    draftReady = false
    dropDraft()
    form.reset()
    updateNoteCount()
    userId = ''
    email = ''
    show('signed-out')
    $('#signin-heading').focus()
  })

  $('[data-action="retry-load"]').addEventListener('click', () => {
    field('load-notice').hidden = true
    show('loading')
    // the button is gone: keep focus on the page
    $('#submit-heading').focus()
    loadSignedIn(false)
  })

  $('[data-action="another"]').addEventListener('click', () => {
    const { role, organiser } = values()
    form.reset()
    field('prefill-notice').hidden = true
    // the same person usually sends several events in the same role
    inputs.role.value = role
    inputs.organiser.checked = organiser
    resetMessages()
    updateNoteCount()
    setDateLimits()
    updateDuplicates()
    show('form')
    $('#form-heading').focus()
  })

  handleSignInLink().then((linkProblem) => {
    auth.auth.getSession().then(({ data }) => {
      if (data.session) loadSignedIn(false)
      else if (linkProblem) {
        show('signed-out')
        signIn.show(linkProblem)
      } else show('signed-out')
    })
  })
}
