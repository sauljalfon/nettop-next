import { expect, test, type Page } from './fixtures'
import { fitted } from './helpers'
import { addFilter, filterPill, openFilter } from './inventory-filters'

// M5d part 4b, Task 4: the Inventory's pills, counts and numbers (call 4, D64).

const root = (page: Page) => page.locator('[data-inventory-list]')
const total = async (page: Page) =>
  Number(await root(page).getAttribute('data-inventory-total'))
const lists = (page: Page) =>
  page.getByRole('navigation', { name: 'Inventory lists' })
const menuCount = (page: Page, name: string) =>
  lists(page)
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .locator('.count')
const headerNetwork = (page: Page) =>
  page.getByRole('combobox', { name: 'Show network' })

async function openInventory(page: Page) {
  await page.goto('/')
  await fitted(page)
  await page
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name: 'Inventory', exact: true })
    .click()
  await expect(root(page)).toBeVisible()
}

/** A picker's value row: its tick, its words, its count and Only. */
const valueRow = (picker: ReturnType<Page['getByRole']>, text: string) =>
  picker.locator('.inv-value').filter({
    has: picker.page().getByLabel(text, { exact: true }),
  })

test('SC-10 the Site picker counts each value; Only picks it alone; the pill reads "Site: Main Campus"', async ({
  page,
}) => {
  await openInventory(page)
  // No value chosen: no Site pill, only + Filter.
  await expect(filterPill(page, 'Site')).toHaveCount(0)
  await expect(addFilter(page)).toBeVisible()
  const picker = await openFilter(page, 'Site')
  const main = valueRow(picker, 'Main Campus')
  await expect(main.locator('.inv-num')).toHaveText(/^\d+$/)
  const n = Number(await main.locator('.inv-num').textContent())
  expect(n).toBeGreaterThan(0)
  await expect(
    main.getByRole('button', { name: 'Only Main Campus' }),
  ).toBeVisible()

  await picker
    .getByRole('button', { name: 'Only Main Campus', exact: true })
    .click()
  await expect(picker).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Site: Main Campus', exact: true }),
  ).toBeVisible()
  await expect(root(page)).toHaveAttribute(
    'data-inventory-filters',
    JSON.stringify({ site: ['Main Campus'] }),
  )
  expect(await total(page)).toBe(n)
  // The menu's Equipment count is the "Showing … of N" total.
  await expect(page.getByText(`of ${n} records.`)).toBeVisible()
  await expect(menuCount(page, 'Equipment')).toHaveText(String(n))
  await expect(lists(page)).toContainText('Counts follow the filters.')

  // × removes the pill; every row is back.
  await page.getByRole('button', { name: 'Remove the Site filter' }).click()
  await expect(filterPill(page, 'Site')).toHaveCount(0)
  await expect(root(page)).toHaveAttribute('data-inventory-filters', '{}')
  expect(await total(page)).toBeGreaterThan(n)
})

test('SC-11 under Network A the menu and the picker count Network A’s rows; zero values are last', async ({
  page,
}) => {
  await openInventory(page)
  const all = Number(await menuCount(page, 'Equipment').textContent())
  await headerNetwork(page).selectOption({ label: 'Network A' })
  await expect(
    page.getByRole('button', { name: 'Network: Network A', exact: true }),
  ).toBeVisible()
  await expect(lists(page)).toContainText(
    'Counts follow Network A and the filters.',
  )
  const shown = await total(page)
  expect(shown).toBeLessThan(all)
  await expect(menuCount(page, 'Equipment')).toHaveText(String(shown))

  // The Ports count is what the Ports list shows under Network A.
  const ports = Number(
    await menuCount(page, 'Ports and positions').textContent(),
  )
  await lists(page)
    .getByRole('button', { name: /^Ports and positions/ })
    .click()
  await expect(root(page)).toHaveAttribute('data-inventory-list', 'ports')
  expect(await total(page)).toBe(ports)
  await lists(page)
    .getByRole('button', { name: /^Equipment/ })
    .click()
  await expect(root(page)).toHaveAttribute('data-inventory-list', 'equipment')

  // The Site picker counts Network A's equipment: each row has one site.
  const picker = await openFilter(page, 'Site')
  const rows = picker.locator('.inv-value')
  const counts = (await rows.locator('.inv-num').allTextContents()).map(Number)
  expect(counts.reduce((a, b) => a + b, 0)).toBe(shown)
  // Every value with no row comes after every value with rows, and is greyed.
  const zero = await rows.evaluateAll((els) =>
    els.map((e) => e.classList.contains('zero')),
  )
  expect(zero).toEqual([...zero].sort((a, b) => Number(a) - Number(b)))
  zero.forEach((z, i) => expect(z).toBe(counts[i] === 0))

  // The numbers stand right in even digits.
  const num = rows.first().locator('.inv-num')
  await expect(num).toHaveCSS('font-variant-numeric', 'tabular-nums')
  await expect(num).toHaveCSS('text-align', 'right')
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
})

test('SC-12 two values read "Node: … +1"; Select the N shown follows the find box', async ({
  page,
}) => {
  await openInventory(page)
  let picker = await openFilter(page, 'Node')
  const names = await picker.locator('.inv-value label').allTextContents()
  // Two of more than two: a real filter, not all of them.
  expect(names.length).toBeGreaterThan(2)
  await picker.getByLabel(/^Select the \d+ shown$/).uncheck()
  await picker.getByLabel(names[0], { exact: true }).check()
  await picker.getByLabel(names[1], { exact: true }).check()
  await picker.getByRole('button', { name: 'Apply' }).click()
  await expect(
    page.getByRole('button', { name: `Node: ${names[0]} +1`, exact: true }),
  ).toBeVisible()

  // Ports and positions: the Equipment picker has a find box; the select-all
  // line counts the values the find box leaves.
  await lists(page)
    .getByRole('button', { name: /^Ports and positions/ })
    .click()
  await expect(root(page)).toHaveAttribute('data-inventory-list', 'ports')
  picker = await openFilter(page, 'Equipment')
  const every = await picker.locator('.inv-value').count()
  // The picker opens with every value ticked: untick them all first.
  const selectAll = picker.getByLabel(`Select the ${every} shown`, {
    exact: true,
  })
  await expect(selectAll).toBeChecked()
  await selectAll.uncheck()
  await picker.getByLabel('Find a value').fill('EDGE')
  const found = await picker.locator('.inv-value').count()
  expect(found).toBeGreaterThan(0)
  expect(found).toBeLessThan(every)
  const select = picker.getByLabel(`Select the ${found} shown`, {
    exact: true,
  })
  await expect(select).not.toBeChecked()
  await select.check()
  await picker.getByLabel('Find a value').fill('')
  await picker.getByRole('button', { name: 'Apply' }).click()
  // Only the EDGE values were ticked: the pill holds them.
  const filters = JSON.parse(
    (await root(page).getAttribute('data-inventory-filters'))!,
  ) as Record<string, string[]>
  expect(filters.equipment).toHaveLength(found)
  expect(filters.equipment.every((v) => v.includes('EDGE'))).toBe(true)
})

test('SC-13 numbers sit right in their columns, digits aligned (INV-33)', async ({
  page,
}) => {
  await openInventory(page)
  for (const name of ['U', 'Ports used', 'Ports free']) {
    const head = page.getByRole('columnheader', {
      name: new RegExp(`^${name}`),
    })
    await expect(head).toHaveCSS('text-align', 'right')
  }
  const cell = root(page).locator('tbody td.inv-numeric').first()
  await expect(cell).toHaveCSS('text-align', 'right')
  await expect(cell).toHaveCSS('font-variant-numeric', 'tabular-nums')
})
