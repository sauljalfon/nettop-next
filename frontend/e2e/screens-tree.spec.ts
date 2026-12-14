import { expect, test, type Page } from './fixtures'
import { fitted } from './helpers'

// M5d part 4b, the tree's screens (SC-…). The acceptance fixture's Network A:
// its three AGGs reach no BB, its one switch is clean. Nothing here is saved.
test.describe.configure({ mode: 'serial' })

const root = (page: Page) => page.locator('[data-view="hierarchy"]')
const panel = (page: Page) => page.locator('.hierarchy-panel')
const card = (page: Page, key: string) =>
  page.locator(`[data-card-key="${key}"]`)
const frame = (page: Page, groupKey: string) =>
  page.locator(`[data-frame-key="${groupKey}"]`)
const drawer = (page: Page) => page.getByTestId('hierarchy-drawer')
const count = (page: Page, name: string) =>
  panel(page).getByRole('button', { name, exact: true })
const BUILDING_A = 'agg-03+agg-08|node-building-a'

async function toTree(page: Page) {
  await page.goto('/')
  await fitted(page)
  await expect(root(page)).toHaveAttribute('data-network', 'net-a')
}

test('SC-01 the head of the tree: the network, its totals, a count per kind, a 0 greyed', async ({
  page,
}) => {
  await toTree(page)
  await expect(panel(page).locator('.network-badge')).toContainText('Network A')
  await expect(panel(page)).toContainText(
    'Backbone 1 · Aggregation 3 · Nodes 1 · Switches 1',
  )
  await expect(count(page, '3 problems')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(count(page, 'No BB 3')).toBeEnabled()
  for (const zero of [
    'No uplink 0',
    'Chained only 0',
    'Only another network 0',
  ])
    await expect(count(page, zero)).toBeDisabled()
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('– of 3')
  await expect(
    panel(page).getByRole('button', { name: 'Previous problem: AGG-15' }),
  ).toBeVisible()
})

test('SC-01 No BB keeps only those AGGs; › selects the next one and its drawer opens; a second click shows everything', async ({
  page,
}) => {
  await toTree(page)
  const noBB = count(page, 'No BB 3')
  await noBB.click()
  await expect(noBB).toHaveAttribute('aria-pressed', 'true')
  await expect(count(page, '3 problems')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(card(page, BUILDING_A)).toHaveCount(0)
  await expect(frame(page, 'agg-03+agg-08')).toBeVisible()
  await expect(frame(page, 'agg-15')).toBeVisible()
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('– of 3')

  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-03' })
    .click()
  await expect(card(page, 'agg-03')).toHaveAttribute('data-selected', 'true')
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'AGG-03',
  )
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('1 of 3')

  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-08' })
    .click()
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'AGG-08',
  )
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('2 of 3')
  await expect(
    panel(page).getByRole('button', { name: 'Previous problem: AGG-03' }),
  ).toBeVisible()

  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-15' })
    .click()
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'AGG-15',
  )
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('3 of 3')
  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-03' })
    .click()
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('1 of 3')

  await noBB.click()
  await expect(noBB).toHaveAttribute('aria-pressed', 'false')
  await expect(card(page, BUILDING_A)).toBeVisible()
})
