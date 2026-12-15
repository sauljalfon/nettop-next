import { expect, test, type Page } from './fixtures'
import { fitted } from './helpers'
import {
  addFilter,
  filterPill,
  openFilter,
  pickOnly,
} from './inventory-filters'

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

test('SCR-10 the Site picker counts each value; Only picks it alone; the pill reads "Site: Main Campus"', async ({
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

test('SCR-11 under Network A the menu and the picker count Network A’s rows; zero values are last', async ({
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

test('SCR-12 two values read "Node: … +1"; Select the N shown follows the find box', async ({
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

test('SCR-13 numbers sit right in their columns, digits aligned (INV-33)', async ({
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

// M5d part 4b, Task 5: saved views, Select all matching, why a command is off,
// the frozen column (calls 5 and 6, D64).

/** The selection bar: the row commands, in the filter row's place while rows are ticked (D66 R8). */
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Selected rows' })
const batch = (page: Page) => page.locator('[data-inventory-batch]')
const selLine = (page: Page) => page.locator('[data-inventory-selline]')
const views = (page: Page) =>
  page.getByRole('navigation', { name: 'Saved views' })
const search = (page: Page) => page.getByLabel('Filter for any field')
const VIEWS_KEY = 'net-top-next.inventory-views'
const stored = (page: Page) =>
  page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) ?? '[]') as {
        name: string
        search: string
      }[],
    VIEWS_KEY,
  )

test('SCR-14 tick a page, Select all N matching, the bar counts them; a filter change says what it hides and never grows the selection', async ({
  page,
}) => {
  await openInventory(page)
  await lists(page)
    .getByRole('button', { name: /^Ports and positions/ })
    .click()
  await expect(root(page)).toHaveAttribute('data-inventory-list', 'ports')
  // The acceptance fixture lists 600 ports: more than one batch (500).
  const all = await total(page)
  expect(all).toBeGreaterThan(500)
  const head = page.getByLabel('Select all on this page')
  // The selection bar takes the filter row's place at its height (D66 R8):
  // the table's top does not move on the first tick.
  const tableTop = async () =>
    (await root(page).locator('.inv-scroll').boundingBox())!.y
  const before = await tableTop()
  const firstRow = page.getByLabel(/^Select (?!all)/).first()
  await firstRow.check()
  await expect(batch(page)).toBeVisible()
  expect(await tableTop()).toBeCloseTo(before, 0)
  await firstRow.uncheck()
  await expect(batch(page)).toHaveCount(0)
  // 600 match: tick the page; Select all is off and says why.
  await head.check()
  await expect(selLine(page)).toContainText('All 50 on this page are selected.')
  await expect(
    selLine(page).getByRole('button', {
      name: `${all} match; a batch is up to 500. Narrow the filters.`,
    }),
  ).toBeDisabled()
  await expect(selLine(page)).not.toContainText('Select all')
  await batch(page).getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(batch(page)).toHaveCount(0)
  // The bar went away with focus in it: the search box in its place takes it.
  await expect(search(page)).toBeFocused()

  // Narrow with a pill to one node (more than a page, at most a batch).
  await pickOnly(page, 'Node', 'Main Distribution')
  await expect.poll(() => total(page)).toBeLessThan(all)
  const n = await total(page)
  expect(n).toBeGreaterThan(50)
  expect(n).toBeLessThanOrEqual(500)

  await page
    .getByLabel(/^Select (?!all)/)
    .first()
    .check()
  // Some ticked: the header checkbox shows a dash.
  expect(
    await head.evaluate((el) => (el as HTMLInputElement).indeterminate),
  ).toBe(true)
  await expect(batch(page)).toContainText('1 selected')

  await head.check()
  await expect(selLine(page)).toContainText(
    `All ${Math.min(50, n)} on this page are selected.`,
  )
  await selLine(page)
    .getByRole('button', { name: `Select all ${n} matching`, exact: true })
    .click()
  await expect(batch(page).locator('b')).toHaveText(`${n} selected`)
  await expect(selLine(page)).toContainText(`All ${n} matching are selected.`)

  // A narrower filter: the bar counts the rows shown and says how many it hides.
  // While rows are ticked the filter row is hidden (D66 R8); the header's
  // network still filters the list (D37).
  await expect(search(page)).toHaveCount(0)
  await headerNetwork(page).selectOption({ label: 'Network A' })
  await expect.poll(() => total(page)).toBeLessThan(n)
  const shown = await total(page)
  expect(shown).toBeGreaterThan(0)
  await expect(batch(page).locator('b')).toHaveText(`${shown} selected`)
  await expect(batch(page)).toContainText(
    `(${n - shown} more hidden by filters)`,
  )
  // Edit details… says it leaves the hidden rows out.
  await bar(page).getByRole('button', { name: 'Edit details…' }).click()
  const pane = page.getByRole('dialog', { name: /^Edit details of / })
  await expect(pane).toContainText(
    `${n - shown} more selected rows are hidden by filters and not edited.`,
  )
  await pane.getByRole('button', { name: 'Cancel' }).click()

  // Back to every row: nothing was added, nothing is hidden.
  await headerNetwork(page).selectOption({ label: 'All networks' })
  await expect.poll(() => total(page)).toBe(n)
  await expect(batch(page).locator('b')).toHaveText(`${n} selected`)
  await expect(batch(page)).not.toContainText('hidden by filters')

  // Clear empties the selection, hidden rows included.
  await batch(page).getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(batch(page)).toHaveCount(0)
  await expect(head).not.toBeChecked()
  // The filter row is back.
  await expect(search(page)).toBeVisible()
})

test('SCR-15 in Installed, Delete… is off with its sentence in the selection bar and as its description', async ({
  page,
}) => {
  await openInventory(page)
  const rows = page.getByLabel(/^Select (?!all)/)
  await rows.nth(0).check()
  await rows.nth(1).check()
  await expect(batch(page).locator('b')).toHaveText('2 selected')
  const del = bar(page).getByRole('button', { name: 'Delete…', exact: true })
  // Off but focusable (aria-disabled), so focus can show the reason.
  await expect(del).toHaveAttribute('aria-disabled', 'true')
  const sentence =
    "Delete is off: the selection holds installed equipment, and Installed is read-only. Open the plan's rows instead."
  await expect(del).toHaveAccessibleDescription(sentence)
  // One line of reasons, at the bar's end, whole in its tooltip.
  const why = bar(page).locator('[data-inventory-why]')
  await expect(why).toContainText(sentence)
  await expect(why).toContainText(
    'Open details, Show on map and Show in Physical need one row.',
  )
  await expect(why).toHaveAttribute('title', /^Delete is off: /)
  // Edit details… and Set model… are on: no reason for them.
  await expect(
    bar(page).getByRole('button', { name: 'Edit details…' }),
  ).toBeEnabled()
  await expect(
    bar(page).getByRole('button', { name: 'Set model…' }),
  ).toBeEnabled()
})

test('SCR-16 a saved view says "· changed"; Update keeps the name; Save as new… asks before replacing', async ({
  page,
}) => {
  await openInventory(page)
  await pickOnly(page, 'Site', 'Main Campus')
  await page.getByRole('button', { name: 'Save view…' }).click()
  let dialog = page.getByRole('dialog', { name: 'Save view' })
  await dialog.getByLabel('View name').fill('Building A switches')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const entry = views(page).getByRole('button', {
    name: 'Building A switches',
    exact: true,
  })
  await expect(entry).toHaveAttribute('aria-current', 'page')
  await expect(views(page)).not.toContainText('changed')

  // The search differs from the view: "· changed", Update and Save as new….
  await search(page).fill('EDGE')
  await expect(views(page)).toContainText('· changed')
  await expect(entry).toHaveAccessibleDescription('· changed')
  const update = views(page).getByRole('button', {
    name: 'Update "Building A switches"',
    exact: true,
  })
  await update.click()
  await expect(views(page)).not.toContainText('changed')
  await expect(update).toHaveCount(0)
  expect(await stored(page)).toEqual([
    expect.objectContaining({ name: 'Building A switches', search: 'EDGE' }),
  ])

  // Changed again; Save as new… under the same name asks first.
  await search(page).fill('AGG')
  await views(page)
    .getByRole('button', { name: 'Save as new…', exact: true })
    .click()
  dialog = page.getByRole('dialog', { name: 'Save view' })
  await dialog.getByLabel('View name').fill('Building A switches')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText(
    'Replace the saved view "Building A switches"?',
  )
  // Cancel goes back to the name; nothing is saved.
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  expect((await stored(page))[0].search).toBe('EDGE')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.getByRole('button', { name: 'Replace', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(await stored(page)).toEqual([
    expect.objectContaining({ name: 'Building A switches', search: 'AGG' }),
  ])
})

for (const [width, height] of [
  [1536, 864],
  [1280, 720],
] as const)
  test(`SCR-17 at ${width}×${height} the first column stays put and no column sits under the ⋯ column unseen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await openInventory(page)
    const box = root(page).locator('.inv-scroll')
    const fits = () =>
      box.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
    for (const name of ['Ports and positions', 'Cables', 'Racks', 'Problems']) {
      await lists(page)
        .getByRole('button', { name: new RegExp(`^${name}`) })
        .click()
      // Every list but Equipment fits its panel at both sizes: nothing is under ⋯.
      expect([name, await fits()]).toEqual([name, true])
    }
    await lists(page)
      .getByRole('button', { name: /^Equipment/ })
      .click()
    // With its empty columns hidden (D66 R8) Equipment fits at both sizes too.
    expect(await fits()).toBe(true)
    if (width === 1280) {
      // Shown, the empty columns make it scroll at 1280: the ⋯ column's edge
      // says rows run under it.
      await root(page)
        .locator('[data-inventory-empty]')
        .getByRole('button', { name: 'Show' })
        .click()
      expect(await fits()).toBe(false)
      await expect(box).toHaveAttribute('data-under-right', 'true')
      const first = page.getByRole('columnheader', { name: /^Name/ })
      const before = (await first.boundingBox())!.x
      await box.evaluate((el) => el.scrollBy({ left: 400 }))
      await expect(box).toHaveAttribute('data-under-left', 'true')
      expect((await first.boundingBox())!.x).toBeCloseTo(before, 0)
      await box.evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
      await expect(box).not.toHaveAttribute('data-under-right', /.*/)
      // At the end the last column, Status, is in full view left of ⋯.
      const status = page.getByRole('columnheader', { name: /^Status/ })
      const more = page.getByRole('columnheader', { name: 'Row actions' })
      const s = (await status.boundingBox())!
      expect(s.x + s.width).toBeLessThanOrEqual(
        (await more.boundingBox())!.x + 1,
      )
    }
  })
