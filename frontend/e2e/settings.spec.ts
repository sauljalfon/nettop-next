import { expect, test, type Page } from './fixtures'
import {
  fitted,
  findAggBb,
  oneRoute,
  openEquipmentPage,
  openPanel,
} from './helpers'
import {
  chooseFar,
  farJack,
  openPatching,
  pairs,
  patching,
  useRange,
} from './patching-helpers'

test.use({ viewport: { width: 1536, height: 864 } })

const theme = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute('data-theme'))
const radio = (page: Page, name: string) =>
  page.getByRole('radio', { name, exact: true })
const jack = (page: Page, id: string) =>
  page.locator(`[data-testid="face-endpoint"][data-endpoint-id="${id}"]`)
const numbers = (page: Page) => page.getByRole('group', { name: 'Numbers' })

async function openSettings(page: Page) {
  await openPanel(page, 'Settings')
  await expect(page.locator('.dock-head h2')).toHaveText('Settings')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await fitted(page)
})

test('ST-01 Settings has Theme (Light, Dark, Auto), Language (English, עברית) and HDFs and panels (Pairs, Pigtails) as radio groups; the header has no Light | Dark', async ({
  page,
}) => {
  await openSettings(page)
  const dock = page.locator('.dock')
  const themes = dock.getByRole('radiogroup', { name: 'Theme' })
  await expect(themes.getByRole('radio')).toHaveText(['Light', 'Dark', 'Auto'])
  const hdfs = dock.getByRole('radiogroup', { name: 'HDFs and panels' })
  await expect(hdfs.getByRole('radio')).toHaveText(['Pairs', 'Pigtails'])
  await expect(radio(page, 'Auto')).toHaveAttribute('aria-checked', 'true')
  await expect(radio(page, 'Pairs')).toHaveAttribute('aria-checked', 'true')
  // The chosen one is drawn as chosen: the ink fill, the others not.
  const fill = (name: string) =>
    radio(page, name).evaluate((b) => getComputedStyle(b).backgroundColor)
  expect(await fill('Auto')).not.toBe(await fill('Light'))
  expect(await fill('Pairs')).not.toBe(await fill('Pigtails'))
  // D62: the Language row, English until עברית is chosen.
  const languages = dock.getByRole('radiogroup', { name: 'Language' })
  await expect(languages.getByRole('radio')).toHaveText(['English', 'עברית'])
  await expect(radio(page, 'English')).toHaveAttribute('aria-checked', 'true')
  await expect(dock).toContainText('Kept in this browser.')
  await expect(
    page.locator('.studio-header').getByRole('group', { name: 'Theme' }),
  ).toHaveCount(0)
  // Arrow keys move the choice.
  await radio(page, 'Auto').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(radio(page, 'Dark')).toHaveAttribute('aria-checked', 'true')
  await expect(radio(page, 'Dark')).toBeFocused()
  expect(await theme(page)).toBe('dark')
})

test('ST-02 Dark sets the theme and survives a reload; Light after it too', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openSettings(page)
  await radio(page, 'Dark').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await fitted(page)
  expect(await theme(page)).toBe('dark')
  await openSettings(page)
  await expect(radio(page, 'Dark')).toHaveAttribute('aria-checked', 'true')
  // A stored choice beats the system.
  await radio(page, 'Light').click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await fitted(page)
  expect(await theme(page)).toBe('light')
})

test('ST-03 Auto follows the system live, and a stored light or dark stops following', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await openSettings(page)
  await radio(page, 'Auto').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await fitted(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await openSettings(page)
  await radio(page, 'Light').click()
  await page.emulateMedia({ colorScheme: 'light' })
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await theme(page)).toBe('light')
})

test('ST-04 a theme chosen in another tab reaches this one without a reload', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await fitted(page)
  expect(await theme(page)).toBe('dark')
  await openSettings(page)
  const other = await context.newPage()
  await other.goto('/')
  await fitted(other)
  await openSettings(other)
  await radio(other, 'Light').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(radio(page, 'Light')).toHaveAttribute('aria-checked', 'true')
  await other.close()
})

test('ST-05 with Auto and a dark system a route PNG still exports in the light theme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await fitted(page)
  expect(await theme(page)).toBe('dark')
  await findAggBb(page, 'EDGE-17')
  await oneRoute(page)
  // Record every theme attribute the capture sets below the root.
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { seenThemes: string[] }).seenThemes = seen
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement
        if (el !== document.documentElement && el.hasAttribute('data-theme'))
          seen.push(el.getAttribute('data-theme')!)
      }
    }).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-theme'],
    })
  })
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page
      .getByTestId('trace-bar')
      .getByRole('button', { name: 'PNG', exact: true })
      .click(),
  ])
  expect(file.suggestedFilename()).toMatch(/\.png$/)
  const seen = await page.evaluate(
    () => (window as unknown as { seenThemes: string[] }).seenThemes,
  )
  expect(seen).toContain('light')
  expect(seen).not.toContain('dark')
  expect(await theme(page)).toBe('dark')
})

test('ST-06 a flip is one HDF’s own: HDF-01 shows Pigtails on its page and on the Trace plate; HDF-02 keeps Pairs; a reload forgets it', async ({
  page,
}) => {
  await openEquipmentPage(page, 'HDF-01')
  const hdf01 = jack(page, 'hdf-01:sp-3C:5:f')
  await expect(hdf01).toHaveText('5')
  await numbers(page).getByRole('button', { name: 'Pigtails' }).click()
  await expect(hdf01.locator('.jack-line')).toHaveText(['9', '10'])
  // The default is untouched: HDF-02 is on Pairs.
  await openEquipmentPage(page, 'HDF-02')
  await expect(
    numbers(page).getByRole('button', { name: 'Pairs' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(jack(page, 'hdf-02:sp-1C:5:f')).toHaveText('5')
  await openSettings(page)
  await expect(radio(page, 'Pairs')).toHaveAttribute('aria-checked', 'true')
  // The Trace plate of HDF-01 reads Pigtails.
  await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
  await findAggBb(page, 'EDGE-17')
  await oneRoute(page)
  await expect(page.getByTestId('trace-walk')).toContainText('3C/9,10')
  // Reload: forgotten.
  await page.reload()
  await fitted(page)
  await openEquipmentPage(page, 'HDF-01')
  await expect(jack(page, 'hdf-01:sp-3C:5:f')).toHaveText('5')
})

test('ST-07 patching’s own switch flips both faces shown, and a face flipped back later is its own', async ({
  page,
  request,
}) => {
  await openPatching(page, request, {
    equipment: 'hdf-01',
    endpoint: 'hdf-01:sp-2B:1:r',
    mode: 'range',
    rear: true,
  })
  await useRange(page, 6)
  await chooseFar(
    page,
    {
      site: 'Main Campus',
      node: 'Main Distribution',
      rack: 'Rack Core 01',
      equipment: 'HDF-02',
    },
    'Rear',
  )
  await farJack(page, 'hdf-02:sp-1C:1:r').click()
  await expect(pairs(page)).toHaveCount(6)
  await expect(pairs(page).nth(0)).toContainText(
    '1. 2B/1 rear → HDF-02 · 1C/1 rear',
  )
  await patching(page).getByRole('button', { name: 'Pigtails' }).click()
  await expect(pairs(page).nth(0)).toContainText(
    '1. 2B/1,2 rear → HDF-02 · 1C/1,2 rear',
  )
  await patching(page).getByRole('button', { name: 'Close patching' }).click()
  await patching(page)
    .getByRole('button', { name: 'Close without connecting' })
    .click()
  await expect(patching(page)).toHaveCount(0)
  // HDF-02 flips back on its own page; HDF-01 stays on Pigtails.
  await openEquipmentPage(page, 'HDF-02')
  await expect(jack(page, 'hdf-02:sp-1C:5:f').locator('.jack-line')).toHaveText(
    ['9', '10'],
  )
  await numbers(page).getByRole('button', { name: 'Pairs' }).click()
  await expect(jack(page, 'hdf-02:sp-1C:5:f')).toHaveText('5')
  await openEquipmentPage(page, 'HDF-01')
  await expect(hdf01Jack(page).locator('.jack-line')).toHaveText(['9', '10'])
})

test('ST-08 the default for HDFs and panels is kept, and a flip stays over it', async ({
  page,
}) => {
  await openEquipmentPage(page, 'HDF-01')
  await numbers(page).getByRole('button', { name: 'Pigtails' }).click()
  await openSettings(page)
  await radio(page, 'Pigtails').click()
  await openEquipmentPage(page, 'HDF-02')
  await expect(jack(page, 'hdf-02:sp-1C:5:f').locator('.jack-line')).toHaveText(
    ['9', '10'],
  )
  await page.goto('/')
  await fitted(page)
  await openSettings(page)
  await expect(radio(page, 'Pigtails')).toHaveAttribute('aria-checked', 'true')
  await openEquipmentPage(page, 'HDF-01')
  await expect(hdf01Jack(page).locator('.jack-line')).toHaveText(['9', '10'])
})

const hdf01Jack = (page: Page) => jack(page, 'hdf-01:sp-3C:5:f')
