import { expect, test, type Page } from './fixtures'
import {
  addActiveDevices,
  freeUnits9And10,
  fitted,
  openNodeRacks,
  openRackInPhysical,
} from './helpers'
import { command, newPlan, unique } from './plan-api'

// Rack A03 (12U) in the fixture: UPS-A03 U1–2, EDGE-17 U8, PANEL-A U11 and
// CM-A03 U12; U3–7 and U9–10 are free.

const card = (page: Page) =>
  page.locator('[data-testid="rack-preview"][data-rack-id="rack-a03"]')

/** Physical › Main Campus › Building A: the node's rack cards. */
async function openBuildingA(page: Page) {
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  // Physical loads on first use: count the crumbs only once it is drawn.
  await expect(page.locator('.physical-explorer')).toBeVisible()
  const sites = page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Sites', exact: true })
  if (await sites.count()) await sites.click()
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await openNodeRacks(page, 'Building A')
}

async function openRackA03(page: Page) {
  await page
    .getByRole('button', { name: 'Open Rack A03', exact: true })
    .click({ position: { x: 2, y: 2 } })
}

test('PS-01 Rack A03’s heading and its node card read how full it is', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openBuildingA(page)
  await expect(card(page).getByTestId('rack-card-fill')).toHaveText(
    '5U used · 7U free',
  )
  await openRackA03(page)
  // R6: the head's facts strip, each value over its label.
  await expect(page.getByTestId('rack-fill').locator('dd')).toHaveText([
    '12U',
    '5U',
    '7U',
    '5U',
  ])
  await expect(page.getByTestId('rack-fill').locator('dt')).toHaveText([
    'height',
    'used',
    'free',
    'largest gap (U3–7)',
  ])
})

test('PS-01 in a draft the heading and the node card count the proposed halves', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Fill'))
  // RTR-01 U3, FW-01 U4, SRV-01 left and WLC-01 right of U5, SRV-02 U6, LC-01 U7
  // (SRV-09 and SRV-04 taken out: U9 and U10 free);
  // without WLC-01 the right half of U5 is free: half a unit.
  const added = await addActiveDevices(request, id)
  await freeUnits9And10(request, id, added)
  await command(request, id, {
    type: 'delete_equipment',
    target: { id: added.wlc01 },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openBuildingA(page)
  await expect(card(page).getByTestId('rack-card-fill')).toHaveText(
    '9.5U used · 2.5U free · 5 proposed',
  )
  await openRackA03(page)
  // R6: the head's facts strip, each value over its label.
  await expect(page.getByTestId('rack-fill').locator('dd')).toHaveText([
    '12U',
    '9.5U',
    '2.5U',
    '2U',
  ])
  await expect(page.getByTestId('rack-fill').locator('dt').last()).toHaveText(
    'largest gap (U9–10)',
  )

  // The Inventory's Racks list counts the same.
  await page
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name: 'Inventory', exact: true })
    .click()
  const inventory = page.locator('[data-inventory-list]')
  await expect(inventory).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Inventory lists' })
    .getByRole('button', { name: /^Racks/ })
    .click()
  await expect(inventory).toHaveAttribute('data-inventory-list', 'racks')
  const row = page.getByRole('table').getByRole('row', { name: /Rack A03/ })
  await expect(row).toContainText('9.5U')
  await expect(row).toContainText('2.5U')
  await expect(row).toContainText('2U, U9–10')

  // Installed ignores the plan.
  await page.getByRole('button', { name: 'Installed', exact: true }).click()
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  // R6: the head's facts strip, each value over its label.
  await expect(page.getByTestId('rack-fill').locator('dd')).toHaveText([
    '12U',
    '5U',
    '7U',
    '5U',
  ])
  await expect(page.getByTestId('rack-fill').locator('dt').last()).toHaveText(
    'largest gap (U3–7)',
  )
})
