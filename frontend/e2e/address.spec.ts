import { expect, test, type Page } from './fixtures'
import {
  BUILDING_A,
  openEquipmentPage,
  openRackInPhysical,
  selectEquipment,
} from './helpers'
import { addRoom, addSwitch, command, newPlan, unique } from './plan-api'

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
  await expect(page).toHaveURL(/rack=/)
  await expect(page).toHaveURL(/side=rear/)
  await page.reload()
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    /equipment:hdf-01/,
  )
  await expect(explorer(page)).toHaveAttribute('data-side', 'rear')
  await expect(explorer(page)).toHaveAttribute('data-selected-endpoint', id)
})

test('AD-02 the browser Back steps through views and places, one entry at a time, and the app Back agrees', async ({
  page,
}) => {
  await page.goto('/')
  const urls = [page.url()]
  await view(page, 'Inventory').click()
  await page
    .getByRole('navigation', { name: 'Inventory lists' })
    .getByRole('button', { name: /^Cables/ })
    .click()
  await expect(page).toHaveURL(/list=cables/)
  urls.push(page.url())
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  const rackURL = page.url()
  // Each Back goes to exactly the entry before: rack, node, site, Sites, Inventory's Cables.
  const levels = ['node', 'site', 'sites']
  for (const level of levels) {
    await page.goBack()
    await expect(explorer(page)).toHaveAttribute('data-physical-level', level)
  }
  await page.goBack()
  await expect(page.locator('[data-inventory-list]')).toHaveAttribute(
    'data-inventory-list',
    'cables',
  )
  expect(page.url()).toBe(urls[1])
  await page.goForward()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'sites')
  expect(page.url()).not.toBe(rackURL)
})

test('AD-07 rack A, rack B, browser Back, Forward: the app Back shows A', async ({
  page,
}) => {
  await page.goto('/')
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 01',
  )
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    /rack:rack-core-01/,
  )
  // Straight to another rack (Find), so there is no node level between them.
  await page.keyboard.press('Control+k')
  await page
    .getByRole('combobox', { name: /^Find equipment/ })
    .fill('rack core 02')
  await page
    .getByRole('option', { name: /Rack Core 02/ })
    .first()
    .click()
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    /rack:rack-core-02/,
  )
  await page.goBack()
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    /rack:rack-core-01/,
  )
  await page.goForward()
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    /rack:rack-core-02/,
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    /rack:rack-core-01/,
  )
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

test('AD-08 a link to a deleted plan opens Installed with a message, and one Back leaves to the entry before', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Gone'))
  const gone = await request.delete(`/api/plans/${id}`)
  expect(gone.ok(), await gone.text()).toBe(true)
  await page.goto('/')
  await page.goto(`/?plan=${id}`)
  await expect(
    page.getByRole('button', { name: 'Installed', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(status(page)).toContainText('That plan is not an open draft.')
  await expect(page).not.toHaveURL(/plan=/)
  // One Back leaves for the entry before (another page load): no loop back into the link.
  await page.goBack()
  await expect(status(page)).not.toContainText('not an open draft')
  await page.waitForTimeout(500)
  await expect(page).not.toHaveURL(/plan=/)
  await expect(status(page)).not.toContainText('not an open draft')
})

test('AD-10 Review is a page and a browser step: Back returns to Changes, Forward to Review, ← Back too; with no plan it opens the map', async ({
  page,
  request,
}) => {
  const label = unique('Rv')
  const id = await newPlan(request, `Review ${label}`)
  await command(request, id, {
    type: 'add_site',
    site: { name: `${label} Site` },
  })
  await page.goto(`/?plan=${id}`)
  const drawer = page.getByRole('complementary', { name: 'Changes & plans' })
  if (!(await drawer.isVisible()))
    await page.getByRole('button', { name: /^Changes/ }).click()
  await drawer.getByRole('button', { name: 'Record as installed…' }).click()
  const review = page.getByTestId('review-step')
  await expect(review).toBeVisible()
  // Focus moves to the page's heading (its opener is in the hidden dock).
  await expect(review.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page).toHaveURL(/view=review/)
  await expect(page).toHaveURL(new RegExp(`plan=${id}`))
  // The page has no dock; Record is on screen.
  await expect(drawer).toBeHidden()
  await expect(
    review.getByRole('button', { name: /^Record 1 change as installed/ }),
  ).toBeInViewport()

  await page.goBack()
  await expect(review).toHaveCount(0)
  await expect(drawer).toBeVisible()
  await expect(page).not.toHaveURL(/view=review/)
  await page.goForward()
  await expect(review).toBeVisible()
  // ← Back is the browser's Back: Forward comes back to Review.
  await review.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(drawer).toBeVisible()
  await expect(page).not.toHaveURL(/view=review/)
  // Leaving, focus returns to Record as installed….
  await expect(
    drawer.getByRole('button', { name: 'Record as installed…' }),
  ).toBeFocused()
  await page.goForward()
  await expect(review).toBeVisible()

  // A reload keeps Review, and Back still finds Changes open under it.
  await page.reload()
  await expect(review).toBeVisible()
  await page.goBack()
  await expect(review).toHaveCount(0)
  await expect(drawer).toBeVisible()
  // Without a plan the address opens the map.
  await page.goto('/?view=review')
  await expect(review).toHaveCount(0)
  await expect(page).not.toHaveURL(/view=review/)
})
