// M5d part 4b, Task 6: a stale draft's conflicts as soon as it opens, and why
// Record is off. These specs record plans (to make their drafts stale), so they
// run in the "recording" project; each builds its own drafts in a room of its
// own (docs/testing.md, `staleDraft`), and none depends on another's order.
import { expect, test, type APIRequestContext, type Page } from './fixtures'
import {
  addRoom,
  addSwitch,
  command,
  getPlan,
  newPlan,
  record,
  staleDraft,
  unique,
} from './plan-api'

const drawer = (page: Page) =>
  page.getByRole('complementary', { name: 'Changes & plans' })
const review = (page: Page) => page.getByTestId('review-step')

/** Opens a stale draft and its Changes drawer from the stale card. */
async function openStale(page: Page, id: string) {
  await page.goto(`/?plan=${id}`)
  const card = page.getByTestId('stale-card')
  await expect(card).toBeVisible()
  if (!(await drawer(page).count()))
    await card.getByRole('button', { name: 'Open Changes' }).click()
  await expect(page.getByTestId('stale-changes')).toBeVisible()
}

/**
 * A stale draft with two kinds of change: a switch on U1 of a room of its own
 * (which "Theirs" then takes, so it no longer fits) and a new site (which
 * still fits).
 */
async function oneConflict(request: APIRequestContext) {
  const label = unique('SC')
  const setup = await newPlan(request, `${label} room`)
  const room = await addRoom(request, setup, label)
  await record(request, setup)
  const mine = await newPlan(request, `Mine ${label}`)
  await addSwitch(request, mine, room.rackId, unique('SW'), 1)
  await command(request, mine, {
    type: 'add_site',
    site: { name: `${label} Extra` },
  })
  const theirs = await newPlan(request, `Theirs ${label}`)
  await addSwitch(request, theirs, room.rackId, unique('SW2'), 1)
  await record(request, theirs)
  return { label, mine }
}

test('SCR-20 a stale draft lists its conflict as soon as Changes opens, and Drop that change settles it', async ({
  page,
  request,
}) => {
  const s = await oneConflict(request)
  const plan = await getPlan(request, s.mine)
  await openStale(page, s.mine)
  const banner = page.getByTestId('stale-banner')
  await expect(banner).toContainText(
    'Installed changed after this draft was made.',
  )
  await expect(page.getByTestId('stale-revisions')).toContainText(
    `Based on revision ${plan.baseRevision} · Installed now revision`,
  )
  // No click: the check ran on open.
  await expect(page.getByTestId('conflict')).toHaveCount(1)
  await expect(page.getByTestId('conflicts')).toContainText(
    'One change no longer fits:',
  )
  await expect(banner).toHaveClass(/problem/)
  await expect(page.getByTestId('changes-head')).toHaveText(
    /^\d+ changes\. 1 needs your attention before it can be recorded\.$/,
  )
  await expect(
    banner.getByRole('button', { name: 'Update draft' }),
  ).toBeVisible()

  await banner.getByRole('button', { name: /^Drop that change/ }).click()
  await expect(page.getByTestId('conflict')).toHaveCount(0)
  await expect(page.getByTestId('conflicts-none')).toContainText(
    /still fits?\./,
  )
  await expect(banner).not.toHaveClass(/problem/)
  await expect(page.getByTestId('changes-head')).toHaveText(/^\d+ changes?\.$/)
  // The draft is still on its old base: Drop is not Update draft.
  expect((await getPlan(request, s.mine)).baseRevision).toBe(plan.baseRevision)
})

test('SCR-21 Review of a stale draft keeps Record off with its reason while a conflict stands; Drop and Update draft work there', async ({
  page,
  request,
}) => {
  const id = await staleDraft(request)
  await openStale(page, id)
  await expect(page.getByTestId('conflict')).toHaveCount(1)
  await page.getByRole('button', { name: 'Record as installed…' }).click()
  await expect(review(page)).toBeVisible()
  const problems = page.getByTestId('review-problems')
  await expect(problems).toContainText('One change no longer fits:')
  await review(page).getByLabel(/^Note/).fill('Done')
  await review(page)
    .getByLabel(/^Recorded by/)
    .fill('Dana Cohen')
  const recordButton = review(page).getByRole('button', {
    name: /^Record \d+ change/,
  })
  await expect(recordButton).toBeDisabled()
  await expect(page.getByTestId('record-block')).toHaveText(
    'Record is off until the conflict above is settled. The check runs again whenever Installed changes.',
  )

  // Drop that change, from Review.
  await problems.getByRole('button', { name: /^Drop that change/ }).click()
  await expect(page.getByTestId('conflict')).toHaveCount(0)
  await expect(problems).not.toHaveClass(/problem/)
  await expect(page.getByTestId('record-block')).toHaveText(
    /^Record is off until Update draft moves the draft onto the current Installed\./,
  )
  // Update draft, from Review: the check comes back clean.
  await problems.getByRole('button', { name: 'Update draft' }).click()
  await expect(page.getByTestId('review-check')).toContainText(
    'No problems found.',
  )
  // Its only change was dropped: an empty draft is never recorded.
  await expect(recordButton).toBeDisabled()
  await expect(page.getByTestId('record-block')).toHaveText(
    'Record is off: this draft has no changes.',
  )
  expect((await getPlan(request, id)).status).toBe('draft')
})

test('SCR-22 a stale draft with no conflict says all its changes still fit and shows no red line', async ({
  page,
  request,
}) => {
  const label = unique('Fit')
  const mine = await newPlan(request, `Mine ${label}`)
  await command(request, mine, {
    type: 'add_site',
    site: { name: `${label} Mine` },
  })
  await command(request, mine, {
    type: 'add_site',
    site: { name: `${label} Mine 2` },
  })
  const theirs = await newPlan(request, `Theirs ${label}`)
  await command(request, theirs, {
    type: 'add_site',
    site: { name: `${label} Theirs` },
  })
  await record(request, theirs)

  await openStale(page, mine)
  await expect(page.getByTestId('conflicts-none')).toContainText(
    'All 2 changes still fit.',
  )
  await expect(page.getByTestId('conflict')).toHaveCount(0)
  await expect(drawer(page).locator('.notice.problem')).toHaveCount(0)
  await expect(page.getByTestId('changes-head')).toHaveText('2 changes.')
})

test('SCR-25 a conflicting change is marked "conflict" in the list and the status line counts it from the same check', async ({
  page,
  request,
}) => {
  const s = await oneConflict(request)
  await openStale(page, s.mine)
  await expect(page.getByTestId('conflict')).toHaveCount(1)
  const marked = page
    .getByTestId('stale-changes')
    .locator('[data-testid="change-line"][data-conflict]')
  await expect(marked).toHaveCount(1)
  await expect(marked.getByTestId('conflict-mark')).toHaveText('conflict')
  await expect(marked).toContainText('SW')
  await expect(page.getByTestId('status-conflicts')).toHaveText('1 conflict')
  // Fold all never hides a conflict line.
  await page.getByTestId('stale-changes').getByTestId('fold-all').click()
  await expect(marked).toBeVisible()
  await expect(
    page.getByTestId('stale-changes').getByTestId('change-line'),
  ).toHaveCount(1)
})
