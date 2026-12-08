import { expect, test } from './fixtures'
import { chooseMore, findAggBb, fitted, openEquipmentPage } from './helpers'
import { addSwitch, newPlan, unique } from './plan-api'

// A Hebrew name ending in a digit: in running text it must stay its own isolated run.
const HEBREW = 'אולם-מזרחי 3'

test('Names a toast shows a Hebrew name inside a bdi', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await page.getByRole('button', { name: 'New draft', exact: true }).click()
  await page.getByLabel('Draft name').fill(HEBREW)
  await page.getByRole('button', { name: 'Create draft', exact: true }).click()
  const toast = page.locator('footer.status-line').getByRole('status')
  await expect(toast).toContainText('revision')
  await expect(toast.locator('bdi')).toHaveText(HEBREW)
})

test('Names the delete confirm shows a Hebrew equipment name inside a bdi, in its title and its words', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('NAMES'))
  await addSwitch(request, id, 'rack-a03', HEBREW, 6)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openEquipmentPage(page, HEBREW)
  await chooseMore(page, 'Delete…')
  const dialog = page.getByRole('group', {
    name: 'Confirm delete',
    exact: true,
  })
  await expect(dialog).toContainText('is only in this plan')
  const names = dialog.locator('bdi', { hasText: HEBREW })
  await expect(names).toHaveCount(2)
  await expect(names.first()).toHaveAttribute('dir', 'auto')
})

test('Names are plain bold in an Inventory row and a Changes line, and chips on a tree card', async ({
  page,
  request,
}) => {
  const name = unique('PLAIN')
  const id = await newPlan(request, unique('NAMES'))
  await addSwitch(request, id, 'rack-a03', name, 6)
  await page.goto(`/?plan=${id}`)
  await fitted(page)

  // The tree card (the default view): a chip.
  const card = page.locator('.hcard-name bdi').first()
  await expect(card).toHaveClass(/name-chip/)
  await expect(card).not.toHaveClass(/name-plain/)

  // A Changes line: plain bold.
  await page.getByRole('button', { name: /^Changes/ }).click()
  const changed = page
    .getByTestId('change-line')
    .locator('bdi', { hasText: name })
    .first()
  await expect(changed).toHaveClass(/name-plain/)
  await expect(changed).toHaveCSS('font-weight', '600')

  // An Inventory row: plain bold.
  await page
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name: 'Inventory', exact: true })
    .click()
  const cell = page
    .getByRole('table')
    .locator('tbody tr bdi', { hasText: name })
    .first()
  await expect(cell).toHaveClass(/name-plain/)
  await expect(cell).not.toHaveClass(/name-chip/)
})

test('Names are chips on the tape of a path plate', async ({ page }) => {
  await page.goto('/')
  await fitted(page)
  await findAggBb(page)
  const tape = page.locator('.pn-top .tape bdi').first()
  await expect(tape).toBeVisible()
  await expect(tape).toHaveClass(/name-chip/)
})
