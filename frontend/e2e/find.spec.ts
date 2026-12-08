import { expect, test, type Page } from './fixtures'
import { fitted, railButton } from './helpers'

const dialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Find anything' })
const box = (page: Page) =>
  dialog(page).getByRole('combobox', { name: /^Find equipment/ })

async function start(page: Page) {
  await page.goto('/')
  await fitted(page)
}

test('FD-10 Ctrl K opens Find with focus in its box; typing EDGE-17, Down and Enter opens its page', async ({
  page,
}) => {
  await start(page)
  await page.keyboard.press('Control+k')
  await expect(dialog(page)).toBeVisible()
  await expect(box(page)).toBeFocused()
  await box(page).fill('EDGE-17')
  await expect(
    dialog(page)
      .getByRole('option', { name: /EDGE-17/ })
      .first(),
  ).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByTestId('equipment-bar')).toContainText('EDGE-17')
})

test('FD-11 the header box opens Find, and a port opens its page with the jack chosen', async ({
  page,
}) => {
  await start(page)
  await page.getByRole('button', { name: /Find equipment, a port/ }).click()
  await box(page).fill('edge 17 p4')
  const options = dialog(page).getByRole('option')
  await expect(options.first()).toContainText('Port 4')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('equipment-bar')).toContainText('EDGE-17')
  await expect(page.locator('[data-endpoint-id="edge-17:p4"]')).toHaveAttribute(
    'data-selected',
    'true',
  )
})

test('FD-12 a cable result opens its first end with the cable card', async ({
  page,
}) => {
  await start(page)
  await page.keyboard.press('Control+k')
  await box(page).fill('cable-a03')
  await dialog(page).locator('[data-find-kind="cable"]').first().click()
  await expect(page.getByTestId('equipment-bar')).toContainText('HDF-01')
  await expect(
    page.getByRole('dialog', { name: /^Cable cable-a03/ }),
  ).toBeVisible()
})

test('FD-13 a rack result opens it in Physical, from the map', async ({
  page,
}) => {
  await start(page)
  await page.keyboard.press('Control+k')
  await box(page).fill('rack a03')
  await dialog(page)
    .getByRole('option', { name: /Rack A03/ })
    .first()
    .click()
  await expect(page.locator('[data-physical-level]')).toHaveAttribute(
    'data-physical-level',
    'rack',
  )
})

test('FD-14 Show on map on a switch row selects it on the tree', async ({
  page,
}) => {
  await start(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await page.keyboard.press('Control+k')
  await box(page).fill('EDGE-17')
  // The button sits beside the list, never inside the listbox.
  await expect(
    dialog(page).getByRole('listbox').getByRole('button'),
  ).toHaveCount(0)
  await dialog(page).getByRole('button', { name: 'Show on map' }).click()
  await expect(page.locator('[data-view="hierarchy"]')).toBeVisible()
  await expect(
    page.locator('[data-card-key="agg-03+agg-08|node-building-a"]'),
  ).toHaveAttribute('data-lit', 'true')
})

test('FD-15 "/" in a field types it and opens nothing, Ctrl K there opens Find, Esc returns focus to the field', async ({
  page,
}) => {
  await start(page)
  await page
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name: 'Inventory', exact: true })
    .click()
  const filter = page.getByPlaceholder('Filter for any field...')
  await filter.click()
  await page.keyboard.type('a/b')
  await expect(filter).toHaveValue('a/b')
  await expect(dialog(page)).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(filter).toBeFocused()
})

test('FD-16 "/" outside a field opens Find; the box is a combobox over a listbox that follows the arrows', async ({
  page,
}) => {
  await start(page)
  await page.locator('body').press('/')
  await expect(dialog(page)).toBeVisible()
  await box(page).fill('edge')
  await expect(dialog(page).getByRole('listbox')).toBeVisible()
  const first = await box(page).getAttribute('aria-activedescendant')
  expect(first).toBeTruthy()
  await page.keyboard.press('ArrowDown')
  const second = await box(page).getAttribute('aria-activedescendant')
  expect(second).not.toBe(first)
  await expect(page.locator(`[id="${second}"]`)).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page.keyboard.press('ArrowUp')
  await expect(box(page)).toHaveAttribute('aria-activedescendant', first!)
})

test('FD-17 more than eight matches say how many more', async ({ page }) => {
  await start(page)
  await page.keyboard.press('Control+k')
  await box(page).fill('edge-17')
  await expect(
    dialog(page).getByRole('group', { name: 'Ports' }).getByRole('option'),
  ).toHaveCount(8)
  await expect(dialog(page).getByText(/and \d+ more/)).toBeVisible()
})

test('FD-18 Alt+Enter on a switch row shows it on the map', async ({
  page,
}) => {
  await start(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await page.keyboard.press('Control+k')
  await box(page).fill('EDGE-17')
  await page.keyboard.press('Alt+Enter')
  await expect(page.locator('[data-view="hierarchy"]')).toBeVisible()
})

test('FD-19 with the first end already chosen, Find the cable opens its card; later navigation opens none', async ({
  page,
}) => {
  await start(page)
  const card = page.getByRole('dialog', { name: /^Cable cable-a03/ })
  const findCable = async () => {
    await page.keyboard.press('Control+k')
    await box(page).fill('cable-a03')
    await dialog(page).locator('[data-find-kind="cable"]').first().click()
    await expect(card).toBeVisible()
  }
  await findCable()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  // The page is on the cable's first end, with its jack chosen: Find again opens the card.
  await findCable()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  // Elsewhere and back: no card opens by itself.
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Sites', exact: true })
    .click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByTestId('equipment-bar')).toContainText('HDF-01')
  await page.waitForTimeout(500)
  await expect(card).toHaveCount(0)
})

test('FD-21 Esc in Find closes Find and leaves the status list open', async ({
  page,
}) => {
  await start(page)
  // Installed: Add says why in the status line.
  await railButton(page, 'Add').click({ force: true })
  const footer = page.locator('footer.status-line')
  await footer.getByRole('status').getByRole('button').click()
  const list = page.getByRole('region', { name: 'Recent messages' })
  await expect(list).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(list).toBeVisible()
})
