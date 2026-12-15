import { apiAs, expect, test, type Page } from './fixtures'
import { chooseMore, fitted, openEquipmentPage, openPlanMenu } from './helpers'
import { addRoom, addSwitch, getPlan, newPlan, unique } from './plan-api'

// M7 Task 7: recording with accounts (ID-34, ID-35). Recording moves the
// lane's Installed, so these are recording specs; each builds its own draft in
// a room of its own.

test.use({ viewport: { width: 1536, height: 864 } })

const drawer = (page: Page) =>
  page.getByRole('complementary', { name: 'Changes & plans' })
const status = (page: Page) =>
  page.locator('footer.status-line').getByRole('status')
const review = (page: Page) => page.getByTestId('review-step')
const recordButton = (page: Page) =>
  review(page).getByRole('button', { name: /^Record \d+ change/ })

async function openChanges(page: Page) {
  if (await drawer(page).count()) return
  await page.getByRole('button', { name: /^Changes/ }).click()
  await expect(drawer(page)).toBeVisible()
}

test('ID-34 the Editor records a requested draft: the card and History name both accounts', async ({
  pageAs,
  laneURL,
}) => {
  // Pat's draft: a room of its own with one switch; she requests approval.
  const pat = await apiAs('planner', laneURL)
  const label = unique('Approved')
  const name = `Record ${label}`
  const id = await newPlan(pat, name)
  const room = await addRoom(pat, id, label)
  const switchName = `SW-${label}`
  await addSwitch(pat, id, room.rackId, switchName, 1)
  const plan = await getPlan(pat, id)
  expect(
    (
      await pat.post(`/api/plans/${id}/request`, {
        data: { expectedRevision: plan.revision, note: 'In and patched.' },
      })
    ).status(),
  ).toBe(200)

  // Eden: Requested drafts → Open → Record.
  const page = await pageAs('editor')
  await page.goto('/')
  await fitted(page)
  const menu = await openPlanMenu(page)
  await menu.getByRole('menuitem', { name: /^Requested drafts/ }).click()
  await page
    .locator(`[data-testid="request-row"][data-plan-id="${id}"]`)
    .getByRole('button', { name: `Open ${name}` })
    .click()
  await expect(review(page)).toBeVisible()
  await expect(page.getByTestId('review-check')).toContainText(
    'No problems found.',
  )
  await review(page).getByLabel(/^Note/).fill('Installed and patched')
  await expect(recordButton(page)).toBeEnabled()
  await recordButton(page).click()

  // Installed, the status line, and the recorded card with both names.
  await expect(page.getByTestId('plan-button')).toHaveAttribute(
    'data-context',
    'installed',
  )
  await expect(status(page)).toContainText(
    `Recorded: ${name}. Installed is now revision`,
  )
  const card = page.getByTestId('recorded-card')
  await expect(card).toContainText(
    `Recorded. ${name} is now Installed, revision`,
  )
  await expect(card).toContainText(
    'Recorded by Eden Editor, requested by Pat Planner',
  )
  const saved = await getPlan(pat, id)
  expect(saved).toMatchObject({
    status: 'recorded',
    recordedBy: 'Eden Editor',
    recordedByUser: { displayName: 'Eden Editor' },
    requestedBy: { displayName: 'Pat Planner' },
  })
  expect(saved.approval).toBeUndefined()

  // The switch's History lists the plan with both.
  await openEquipmentPage(page, switchName)
  await chooseMore(page, 'History')
  const plans = page.getByTestId('history-plans')
  await expect(plans).toContainText(name)
  await expect(plans).toContainText(
    'Recorded by Eden Editor, requested by Pat Planner',
  )
  await page.context().close()
})

test('ID-35 the Editor records his own draft directly: no requester line', async ({
  pageAs,
  laneURL,
}) => {
  const eden = await apiAs('editor', laneURL)
  const label = unique('Own')
  const name = `Record ${label}`
  const id = await newPlan(eden, name)
  await addRoom(eden, id, label)
  const page = await pageAs('editor')
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openChanges(page)
  await expect(page.getByTestId('changes-owner')).toHaveText(
    'Eden Editor’s draft',
  )
  // His own draft: no Request approval, Record as installed… straight away.
  const foot = page.getByTestId('changes-foot')
  await expect(foot).toHaveAttribute('data-foot', 'review-and-record')
  await expect(
    foot.getByRole('button', { name: 'Request approval' }),
  ).toHaveCount(0)
  await foot.getByRole('button', { name: 'Record as installed…' }).click()
  await expect(page.getByTestId('review-requester')).toHaveCount(0)
  await expect(page.getByTestId('review-recorded-by')).toContainText(
    'Eden Editor',
  )
  await expect(page.getByTestId('review-recorded-by')).not.toContainText(
    'requested it',
  )
  await expect(
    review(page).getByRole('button', { name: 'Send back…' }),
  ).toHaveCount(0)
  await review(page).getByLabel(/^Note/).fill('Fitted the room')
  await recordButton(page).click()
  const card = page.getByTestId('recorded-card')
  await expect(card).toContainText(`Recorded. ${name} is now Installed`)
  await expect(card).toContainText(/Recorded by Eden Editor$/)
  const saved = await getPlan(eden, id)
  expect(saved.recordedByUser).toMatchObject({ displayName: 'Eden Editor' })
  await page.context().close()
})
