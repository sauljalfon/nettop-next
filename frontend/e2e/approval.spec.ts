import {
  APP_HEADERS,
  E2E_PASSWORD,
  apiAs,
  openSignIn,
  expect,
  request as apiRequest,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from './fixtures'
import { fitted, openPlanMenu, planButton } from './helpers'
import { command, newPlan, unique } from './plan-api'

// M7 Task 7: approval on screen (ID-30…ID-33). Each test makes its own draft
// as planner.e2e (Pat Planner) through the API; nothing here records, so
// Installed never moves (the recording cases are approval.recording.spec.ts).

test.use({ viewport: { width: 1536, height: 864 } })

const NOTE = 'EDGE-18 and PANEL-C are in the rack and patched. Please record.'

/** A draft of Pat Planner's with two changes; returns its id, name and her API context. */
async function patsDraft(laneURL: string, word: string) {
  const api = await apiAs('planner', laneURL)
  const name = unique(word)
  const id = await newPlan(api, name)
  for (const n of [1, 2])
    await command(api, id, {
      type: 'add_site',
      site: { name: `${name} site ${n}` },
    })
  return { api, id, name }
}

const drawer = (page: Page) =>
  page.getByRole('complementary', { name: 'Changes & plans' })
const status = (page: Page) =>
  page.locator('footer.status-line').getByRole('status')
const banner = (page: Page) => page.getByTestId('approval-banner')

async function openChanges(page: Page) {
  if (await drawer(page).count()) return
  await page.getByRole('button', { name: /^Changes/ }).click()
  await expect(drawer(page)).toBeVisible()
}

/** The draft open in Plan with Changes shown. */
async function openDraft(page: Page, id: string) {
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openChanges(page)
}

async function requestApproval(page: Page, note = NOTE) {
  const foot = page.getByTestId('changes-foot')
  await expect(foot).toContainText(
    'An Editor reviews it and records it as installed. Only Editors record.',
  )
  await foot.getByRole('button', { name: 'Request approval' }).click()
  const form = page.getByTestId('request-form')
  await expect(form).toContainText(
    'Every Editor sees it in Requested drafts. Until one records it or sends it back, editing it withdraws the request.',
  )
  await form.getByLabel('Note for the Editors (optional)').fill(note)
  await form.getByRole('button', { name: 'Request approval' }).click()
}

/**
 * Another Planner, made for this test by the Admin: their page and their API
 * session, both signed in, and `done()`, which closes both and deactivates the
 * account (call it in a finally, so no Quinn stays active).
 */
async function anotherPlanner(
  request: APIRequestContext,
  browser: Browser,
  laneURL: string,
): Promise<{
  page: Page
  api: APIRequestContext
  userId: string
  done: () => Promise<void>
}> {
  const username = `quinn.${Math.random().toString(36).slice(2, 8)}`
  const first = 'a first password for quinn'
  const made = await request.post('/api/users', {
    data: {
      username,
      displayName: 'Quinn Planner',
      role: 'planner',
      password: first,
    },
  })
  expect(made.status(), await made.text()).toBe(201)
  const { id: userId } = await made.json()
  const done = async (page?: Page) => {
    await page?.context().close()
    await api.dispose()
    const off = await request.patch(`/api/users/${userId}`, {
      headers: APP_HEADERS,
      data: { active: false },
    })
    expect(off.status(), await off.text()).toBe(200)
  }
  const api = await apiRequest.newContext({
    baseURL: laneURL,
    extraHTTPHeaders: APP_HEADERS,
    storageState: { cookies: [], origins: [] },
  })
  expect(
    (
      await api.post('/api/session', { data: { username, password: first } })
    ).status(),
  ).toBe(200)
  // A new account chooses its own password first (answer 2).
  const changed = await api.put('/api/session/password', {
    data: { password: E2E_PASSWORD },
  })
  expect(changed.status(), await changed.text()).toBe(204)
  const context = await browser.newContext({
    baseURL: laneURL,
    viewport: { width: 1536, height: 864 },
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  return { page, api, userId, done: () => done(page) }
}

test('ID-30 the Planner requests approval with a note: the banner, the status line, the Plan menu', async ({
  pageAs,
  laneURL,
}) => {
  const { id, name } = await patsDraft(laneURL, 'Request')
  const page = await pageAs('planner')
  await openDraft(page, id)
  await expect(page.getByTestId('changes-owner')).toHaveText(
    'Pat Planner’s draft',
  )
  await requestApproval(page)
  await expect(banner(page)).toContainText(
    'Waiting for approval · requested by Pat to Editors',
  )
  await expect(banner(page)).toContainText(NOTE)
  await expect(banner(page)).toContainText(
    'Editing the draft withdraws the request too.',
  )
  await expect(
    banner(page).getByRole('button', { name: 'Withdraw request' }),
  ).toBeVisible()
  await expect(status(page)).toHaveText(
    `Approval requested: ${name}. Every Editor sees it.`,
  )
  await expect(page.getByTestId('status-approval')).toHaveText(
    'Waiting for approval',
  )
  // The Plan menu: her draft waits; a Planner has no Requested drafts.
  const menu = await openPlanMenu(page)
  await expect(menu.locator(`[data-plan-id="${id}"]`)).toContainText(
    'Pat Planner · Waiting for approval',
  )
  await expect(
    menu.getByRole('menuitem', { name: /^Requested drafts/ }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(planButton(page)).toBeFocused()
  // Withdraw request: the banner goes, the status line says so.
  await banner(page).getByRole('button', { name: 'Withdraw request' }).click()
  await expect(status(page)).toHaveText(`Request withdrawn: ${name}`)
  await expect(banner(page)).toHaveCount(0)
})

test('ID-31 an edit of her requested draft asks first; Edit and withdraw withdraws it', async ({
  pageAs,
  laneURL,
}) => {
  const { id, name } = await patsDraft(laneURL, 'Withdraw by edit')
  const page = await pageAs('planner')
  await openDraft(page, id)
  await requestApproval(page)
  await expect(banner(page)).toHaveAttribute('data-state', 'waiting')
  // Keep waiting: nothing is sent.
  const undo = drawer(page).getByRole('button', { name: 'Undo this change' })
  await undo.first().click()
  const ask = page.getByTestId('withdraw-edit')
  await expect(ask.getByRole('heading')).toHaveText(`Edit ${name}?`)
  await expect(ask).toContainText(
    'Editing withdraws its approval request. The Editors no longer see it until you request approval again.',
  )
  await ask.getByRole('button', { name: 'Keep waiting' }).click()
  await expect(ask).toHaveCount(0)
  await expect(banner(page)).toHaveAttribute('data-state', 'waiting')
  await expect(undo).toHaveCount(2)
  // Edit and withdraw: the change goes and so does the request.
  await undo.first().click()
  await page
    .getByTestId('withdraw-edit')
    .getByRole('button', { name: 'Edit and withdraw' })
    .click()
  await expect(status(page)).toHaveText(
    `Request withdrawn: ${name}. You can edit it now.`,
  )
  await expect(banner(page)).toHaveCount(0)
  await expect(undo).toHaveCount(1)
  await expect(page.getByTestId('changes-foot')).toHaveAttribute(
    'data-foot',
    'request',
  )
})

test('ID-32 another Planner sees the requested draft read-only, and why', async ({
  laneURL,
  request,
  browser,
}) => {
  const { api, id } = await patsDraft(laneURL, 'Not yours')
  const plan = await (await api.get(`/api/plans/${id}`)).json()
  const asked = await api.post(`/api/plans/${id}/request`, {
    data: { expectedRevision: plan.revision, note: NOTE },
  })
  expect(asked.status(), await asked.text()).toBe(200)
  const waiting = await (await api.get(`/api/plans/${id}`)).json()
  const quinn = await anotherPlanner(request, browser, laneURL)
  try {
    const page = quinn.page
    await openDraft(page, id)
    await expect(banner(page)).toContainText(
      'Waiting for approval · requested by Pat to Editors',
    )
    // No Withdraw for her, no Undo, and the reasons in the server's words
    // (as it writes them: a straight apostrophe).
    await expect(
      banner(page).getByRole('button', { name: 'Withdraw request' }),
    ).toHaveCount(0)
    await expect(
      drawer(page).getByRole('button', { name: 'Undo this change' }),
    ).toHaveCount(0)
    await expect(drawer(page)).toContainText(
      "Pat Planner's draft waits for approval. Only Pat Planner can change it now.",
    )
    await expect(page.getByTestId('changes-foot')).toContainText(
      "Pat Planner's draft. Only its owner requests approval.",
    )
    // She tries an edit anyway (from her session): the server refuses it in
    // the same words, with the code the screen reads (D67), and nothing changes.
    const tried = await quinn.api.post(`/api/plans/${id}/commands`, {
      headers: APP_HEADERS,
      data: {
        type: 'add_site',
        site: { name: 'Quinn site' },
        expectedRevision: waiting.revision,
      },
    })
    expect(tried.status(), await tried.text()).toBe(403)
    expect(await tried.json()).toMatchObject({
      code: 'draft_waiting',
      error:
        "Pat Planner's draft waits for approval. Only Pat Planner can change it now.",
    })
    const after = await (await api.get(`/api/plans/${id}`)).json()
    expect(after.revision).toBe(waiting.revision)
    expect(after.approval?.state).toBe('requested')
  } finally {
    await quinn.done()
  }
})

test('ID-33 the Editor reviews a requested draft and sends it back; the Planner reads it at her next sign-in', async ({
  pageAs,
  laneURL,
  browser,
}) => {
  const { api, id, name } = await patsDraft(laneURL, 'Send back')
  const plan = await (await api.get(`/api/plans/${id}`)).json()
  expect(
    (
      await api.post(`/api/plans/${id}/request`, {
        data: { expectedRevision: plan.revision, note: NOTE },
      })
    ).status(),
  ).toBe(200)
  const editor = await pageAs('editor')
  await editor.goto('/')
  await fitted(editor)
  // The count on the Plan button; Requested drafts in the menu.
  await expect(editor.getByTestId('plan-count')).toBeVisible()
  const menu = await openPlanMenu(editor)
  await menu.getByRole('menuitem', { name: /^Requested drafts/ }).click()
  const pageView = editor.getByTestId('requests-page')
  await expect(pageView.getByRole('heading', { level: 1 })).toHaveText(
    'Requested drafts',
  )
  await expect(editor).toHaveURL(/view=requests/)
  const row = pageView.locator(
    `[data-testid="request-row"][data-plan-id="${id}"]`,
  )
  await expect(row).toContainText(name)
  await expect(row).toContainText('Pat Planner')
  await expect(row).toContainText(NOTE)
  await expect(row.locator('td.num')).toHaveText('2')
  await expect(pageView).toContainText(
    'Open shows the review step: record it as installed, or send it back with a note.',
  )
  // Open → Review, with the requester's lines.
  await row.getByRole('button', { name: `Open ${name}` }).click()
  const review = editor.getByTestId('review-step')
  await expect(review).toBeVisible()
  await expect(editor).toHaveURL(/view=review/)
  const who = editor.getByTestId('review-requester')
  await expect(who).toContainText('Requested by')
  await expect(who).toContainText('Pat Planner')
  await expect(who).toContainText(NOTE)
  await expect(editor.getByTestId('review-recorded-by')).toContainText(
    'Eden Editor',
  )
  await expect(editor.getByTestId('review-recorded-by')).toContainText(
    'Your account. Pat Planner requested it; both are kept.',
  )
  // Send back… with no note says what is missing.
  await review.getByRole('button', { name: 'Send back…' }).click()
  const form = editor.getByTestId('send-back-form')
  await expect(form).toContainText(`Send back ${name}`)
  await expect(form).toContainText('To Pat Planner')
  await expect(form).toContainText(
    'The draft goes back to Pat Planner with your note. Nothing is recorded.',
  )
  await form.getByRole('button', { name: 'Send back', exact: true }).click()
  await expect(form).toContainText('Say what needs to change.')
  // Back to review and in again: the note typed is kept (4c review M5).
  const backNote = 'Port 1 goes to position 2 on site, not 1.'
  await form.getByLabel('What needs to change (required)').fill(backNote)
  await form.getByRole('button', { name: 'Back to review' }).click()
  await review.getByRole('button', { name: 'Send back…' }).click()
  await expect(form.getByLabel('What needs to change (required)')).toHaveValue(
    backNote,
  )
  await form.getByRole('button', { name: 'Send back', exact: true }).click()
  // On to Requested drafts, with the status line; the draft is no longer listed.
  await expect(editor.getByTestId('requests-page')).toBeVisible()
  await expect(status(editor)).toHaveText(`Sent back to Pat Planner: ${name}`)
  await expect(row).toHaveCount(0)
  await editor.context().close()

  // Pat signs in (a new sign-in): the status line, then the sent-back banner.
  const context = await browser.newContext({
    baseURL: laneURL,
    viewport: { width: 1536, height: 864 },
    storageState: { cookies: [], origins: [] },
  })
  const pat = await context.newPage()
  await pat.goto(`/?plan=${id}`)
  // A guest first (Guest Viewer): Pat signs in from the account circle.
  const signIn = await openSignIn(pat)
  await signIn.getByLabel('Username').fill('planner.e2e')
  await signIn.getByLabel('Password').fill(E2E_PASSWORD)
  await signIn.getByRole('button', { name: 'Sign in' }).click()
  await fitted(pat)
  await expect(status(pat)).toHaveText(`Sent back by Eden Editor: ${name}`)
  await expect(pat.locator('footer.status-line .status-last')).toHaveClass(
    /status-warn/,
  )
  await openChanges(pat)
  await expect(banner(pat)).toHaveAttribute('data-state', 'sent-back')
  await expect(banner(pat)).toContainText('Sent back by Eden Editor')
  await expect(banner(pat)).toContainText(backNote)
  await expect(banner(pat)).toContainText(
    'Fix the draft, then request approval again.',
  )
  await expect(
    pat
      .getByTestId('changes-foot')
      .getByRole('button', { name: 'Request approval again' }),
  ).toBeVisible()
  await expect(pat.getByTestId('status-approval')).toHaveText('Sent back')
  await context.close()
})

test('ID-36 an Editor takes over the draft of a Planner who was deactivated, asked first', async ({
  pageAs,
  laneURL,
  request,
  browser,
}) => {
  // Quinn makes a draft with one change, then the Admin deactivates Quinn.
  const quinn = await anotherPlanner(request, browser, laneURL)
  const name = unique('Take over')
  let id = ''
  try {
    id = await newPlan(quinn.api, name)
    await command(quinn.api, id, {
      type: 'add_site',
      site: { name: `${name} site` },
    })
  } finally {
    await quinn.done()
  }
  const editor = await pageAs('editor')
  await openDraft(editor, id)
  await expect(editor.getByTestId('changes-owner')).toContainText(
    'Quinn Planner’s draft',
  )
  const foot = editor.getByTestId('changes-foot')
  const open = foot.getByRole('button', { name: 'Take over', exact: true })
  await open.click()
  const dialog = editor.getByTestId('take-over')
  await expect(dialog.getByRole('heading')).toHaveText(`Take over ${name}?`)
  await expect(dialog).toContainText(
    'Quinn Planner can no longer work on this draft. You become its owner; a waiting request or a send-back note is dropped.',
  )
  // Cancel changes nothing.
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(editor.getByTestId('changes-owner')).toContainText(
    'Quinn Planner’s draft',
  )
  await open.click()
  await dialog.getByRole('button', { name: 'Take over', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  // His now: his name in the head, and no Take over.
  await expect(editor.getByTestId('changes-owner')).toContainText(
    'Eden Editor’s draft',
  )
  await expect(
    foot.getByRole('button', { name: 'Take over', exact: true }),
  ).toHaveCount(0)
})

test('ID-37 the owner is reactivated while Take over is asked: the server’s sentence, Take over off, and gone from the foot after Cancel', async ({
  pageAs,
  laneURL,
  request,
  browser,
}) => {
  const quinn = await anotherPlanner(request, browser, laneURL)
  const name = unique('Take over back')
  let id = ''
  try {
    id = await newPlan(quinn.api, name)
    await command(quinn.api, id, {
      type: 'add_site',
      site: { name: `${name} site` },
    })
  } finally {
    await quinn.done()
  }
  const active = async (on: boolean) => {
    const res = await request.patch(`/api/users/${quinn.userId}`, {
      headers: APP_HEADERS,
      data: { active: on },
    })
    expect(res.status(), await res.text()).toBe(200)
  }
  const editor = await pageAs('editor')
  await openDraft(editor, id)
  const foot = editor.getByTestId('changes-foot')
  await foot.getByRole('button', { name: 'Take over', exact: true }).click()
  const dialog = editor.getByTestId('take-over')
  await expect(dialog.getByRole('heading')).toHaveText(`Take over ${name}?`)
  // The Admin gives Quinn his account back while the question is open.
  await active(true)
  try {
    const take = dialog.getByRole('button', { name: 'Take over', exact: true })
    await take.click()
    await expect(dialog.getByRole('alert')).toHaveText(
      'Quinn Planner can still work on this draft.',
    )
    // The dialog stays, its words kept, and Take over is off; Cancel is not.
    await expect(dialog.getByRole('heading')).toHaveText(`Take over ${name}?`)
    await expect(take).toBeDisabled()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(
      foot.getByRole('button', { name: 'Take over', exact: true }),
    ).toHaveCount(0)
    await expect(editor.getByTestId('changes-owner')).toContainText(
      'Quinn Planner’s draft',
    )
  } finally {
    await active(false)
  }
})
