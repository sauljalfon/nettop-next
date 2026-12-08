import { expect, test, type Page } from './fixtures'
import {
  BUILDING_A,
  openEquipmentPage,
  openRackInPhysical,
  selectEquipment,
} from './helpers'
import { addRoom, addSwitch, newPlan, unique } from './plan-api'

const explorer = (page: Page) => page.locator('.physical-explorer')
const view = (page: Page, name: string) =>
  page
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name, exact: true })
const status = (page: Page) => page.locator('footer.status-line')

test('AD-01 a reload keeps the equipment page, its side and its jack', async ({
  page,
}) => {
  await page.goto('/')
  await openEquipmentPage(page, 'HDF-01')
  await page.getByRole('button', { name: 'Rear', exact: true }).click()
  const jack = page
    .locator('[data-testid="face-endpoint"]:not([disabled])')
    .first()
  const id = (await jack.getAttribute('data-endpoint-id'))!
  await jack.click()
  await expect(explorer(page)).toHaveAttribute('data-selected-endpoint', id)
  await expect(page).toHaveURL(/view=physical/)
  await expect(page).toHaveURL(/eq=hdf-01/)
  await expect(page).toHaveURL(/side=rear/)
  await page.reload()
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    /equipment:hdf-01/,
  )
  await expect(explorer(page)).toHaveAttribute('data-side', 'rear')
  await expect(explorer(page)).toHaveAttribute('data-selected-endpoint', id)
})

test('AD-02 the browser Back steps through views and places, and the app Back agrees', async ({
  page,
}) => {
  await page.goto('/')
  await view(page, 'Inventory').click()
  await page
    .getByRole('navigation', { name: 'Inventory lists' })
    .getByRole('button', { name: /^Cables/ })
    .click()
  await expect(page).toHaveURL(/list=cables/)
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  const rackURL = page.url()
  await page.goBack()
  // Back from the rack steps to the node, the site, then the Inventory's Cables.
  for (let i = 0; i < 6 && !/list=cables/.test(page.url()); i++)
    await page.goBack()
  await expect(page.locator('[data-inventory-list]')).toHaveAttribute(
    'data-inventory-list',
    'cables',
  )
  await page.goForward()
  await expect(explorer(page)).toBeVisible()
  expect(page.url()).not.toBe(rackURL)
})

test('AD-03 after a browser Back, the app Back shows the page before it', async ({
  page,
}) => {
  await page.goto('/')
  await view(page, 'Physical').click()
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
  await page
    .locator('.node-card .node-name')
    .filter({ hasText: 'North Sub-main' })
    .click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
  await page
    .getByRole('button', { name: 'Open Rack SM01', exact: true })
    .click({ position: { x: 2, y: 2 } })
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  await page.goBack()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
})

test('AD-04 a link to equipment that exists only in a draft opens the nearest place and says so', async ({
  page,
  request,
}) => {
  const planId = await newPlan(request, unique('Link'))
  const room = await addRoom(request, planId, unique('Room'))
  const eq = await addSwitch(request, planId, room.rackId, unique('SW'), 1)
  await page.goto(`/?view=physical&eq=${eq}`)
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'sites')
  await expect(status(page)).toContainText(eq)
  await expect(status(page)).toContainText('not in Installed')
  // The same link with the plan opens the page.
  await page.goto(`/?view=physical&plan=${planId}&eq=${eq}`)
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    new RegExp(`equipment:${eq}`),
  )
})

test('AD-05 Back from Installed after leaving a plan returns to the plan', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await expect(page).toHaveURL(/plan=/)
  await page.getByRole('button', { name: 'Installed', exact: true }).click()
  await expect(page).not.toHaveURL(/plan=/)
  await page.goBack()
  await expect(page).toHaveURL(/plan=/)
  await expect(
    page.getByRole('button', { name: 'Plan: Expansion' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(
    page.getByRole('button', { name: 'Installed', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('AD-06 the tree’s selected switch survives a reload', async ({ page }) => {
  await page.goto('/')
  await selectEquipment(page, 'EDGE-17')
  await expect(page).toHaveURL(/sel=edge-17/)
  await page.reload()
  await expect(page.locator(`[data-card-key="${BUILDING_A}"]`)).toHaveAttribute(
    'data-open',
    'true',
  )
})
