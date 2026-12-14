import { expect, test, type Page } from './fixtures'
import { fitted, openPanel } from './helpers'

// D62 (M5d part 8, Task 1): the Language row in Settings. Choosing עברית sets
// <html lang dir> at once (no reload) and the Settings panel reads in Hebrew;
// the choice survives a reload and other tabs follow it. Ctrl K opens Find by
// the key's place too, so it works on a Hebrew keyboard.

test.use({ viewport: { width: 1536, height: 864 } })

const html = (page: Page) => page.locator('html')
const radio = (page: Page, name: string) =>
  page.getByRole('radio', { name, exact: true })

async function start(page: Page) {
  await page.goto('/')
  await fitted(page)
}

async function openSettings(page: Page) {
  await openPanel(page, 'Settings')
  await expect(page.locator('.dock .settings')).toBeVisible()
}

test('LANG-01 English until עברית is chosen: <html lang="en" dir="ltr">, each language written in itself', async ({
  page,
}) => {
  await start(page)
  await expect(html(page)).toHaveAttribute('lang', 'en')
  await expect(html(page)).toHaveAttribute('dir', 'ltr')
  await openSettings(page)
  const languages = page
    .locator('.dock')
    .getByRole('radiogroup', { name: 'Language' })
  await expect(languages.getByRole('radio')).toHaveText(['English', 'עברית'])
  await expect(radio(page, 'English')).toHaveAttribute('lang', 'en')
  await expect(radio(page, 'עברית')).toHaveAttribute('lang', 'he')
  await expect(radio(page, 'English')).toHaveAttribute('aria-checked', 'true')
})

test('LANG-02 choosing עברית sets lang he and dir rtl at once, and Settings reads in Hebrew', async ({
  page,
}) => {
  await start(page)
  await openSettings(page)
  await radio(page, 'עברית').click()
  await expect(html(page)).toHaveAttribute('lang', 'he')
  await expect(html(page)).toHaveAttribute('dir', 'rtl')
  const dock = page.locator('.dock')
  // The same panel, still open (no reload), now in Hebrew.
  await expect(dock.getByRole('radiogroup', { name: 'שפה' })).toBeVisible()
  await expect(
    dock.getByRole('radiogroup', { name: 'ערכת צבעים' }).getByRole('radio'),
  ).toHaveText(['בהירה', 'כהה', 'אוטומטית'])
  await expect(dock.locator('.settings')).toContainText('נשמר בדפדפן הזה.')
  await expect(dock.locator('.settings')).not.toContainText('Kept')
  await expect(radio(page, 'עברית')).toHaveAttribute('aria-checked', 'true')
  expect(
    await page.evaluate(() => localStorage.getItem('nettop-language')),
  ).toBe('he')
  // And back.
  await radio(page, 'English').click()
  await expect(html(page)).toHaveAttribute('dir', 'ltr')
  await expect(dock.locator('.settings')).toContainText('Kept in this browser.')
})

test('LANG-03 עברית survives a reload, set before the first paint', async ({
  page,
}) => {
  await start(page)
  await openSettings(page)
  await radio(page, 'עברית').click()
  await expect(html(page)).toHaveAttribute('dir', 'rtl')
  // The first value <html dir> gets on the reload: the first-paint script's
  // (index.html), set before the app's module runs.
  await page.addInitScript(() => {
    const w = window as unknown as { firstDir: string | null }
    w.firstDir = null
    // <html> may not exist yet when an init script runs: watch the document.
    new MutationObserver((records, observer) => {
      const r = records.find(
        (r) =>
          r.attributeName === 'dir' && r.target === document.documentElement,
      )
      if (!r) return
      w.firstDir = (r.target as Element).getAttribute('dir')
      observer.disconnect()
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['dir'],
    })
  })
  await page.reload()
  await fitted(page)
  expect(
    await page.evaluate(
      () => (window as unknown as { firstDir: string | null }).firstDir,
    ),
  ).toBe('rtl')
  await expect(html(page)).toHaveAttribute('lang', 'he')
  await expect(html(page)).toHaveAttribute('dir', 'rtl')
  await openSettings(page)
  await expect(radio(page, 'עברית')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.dock .settings')).toContainText('שפה')
})

test('LANG-04 a language chosen in another tab reaches this one without a reload', async ({
  page,
  context,
}) => {
  await start(page)
  await openSettings(page)
  const other = await context.newPage()
  await other.goto('/')
  await fitted(other)
  await openSettings(other)
  await radio(other, 'עברית').click()
  await expect(html(page)).toHaveAttribute('dir', 'rtl')
  await expect(html(page)).toHaveAttribute('lang', 'he')
  await expect(radio(page, 'עברית')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.dock .settings')).toContainText(
    'נשמר בדפדפן הזה.',
  )
  await other.close()
})

test('LANG-05 Ctrl K opens Find by the key place, so a Hebrew keyboard ("ל") opens it too', async ({
  page,
}) => {
  await start(page)
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ל',
        code: 'KeyK',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    ),
  )
  await expect(
    page.getByRole('dialog', { name: 'Find anything' }),
  ).toBeVisible()
})
