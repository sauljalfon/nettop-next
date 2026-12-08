import { expect, test, type Page } from './fixtures'
import { fitted } from './helpers'

const sheet = (page: Page) =>
  page.getByRole('dialog', { name: 'Keyboard shortcuts' })

async function start(page: Page) {
  await page.goto('/')
  await fitted(page)
}

test('KB-01 ? outside a field opens the shortcuts list; Esc closes it and returns focus', async ({
  page,
}) => {
  await start(page)
  const details = page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Explore', exact: true })
  await details.focus()
  await page.keyboard.press('?')
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page)).toContainText('Ctrl K')
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toHaveCount(0)
  await expect(details).toBeFocused()
})

test('KB-02 ? in a field types it and opens nothing', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Inventory', exact: true }).click()
  const search = page.getByRole('searchbox', { name: 'Filter for any field' })
  await search.click()
  await page.keyboard.type('?')
  await expect(search).toHaveValue('?')
  await expect(sheet(page)).toHaveCount(0)
})

test('KB-03 the first Tab reaches Skip to the page; Enter moves focus into main', async ({
  page,
}) => {
  await start(page)
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to the page' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.evaluate(() => !!document.activeElement?.closest('main')),
  ).resolves.toBe(true)
})

test('KB-04 on a node level each mini rack and each block is its own button, none inside another', async ({
  page,
}) => {
  await start(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await page.getByRole('button', { name: 'Open Main Campus' }).click()
  await page
    .locator('.node-card .node-name')
    .filter({ hasText: /^\s*Building A\s*$/ })
    .click()
  const racks = page.getByTestId('rack-preview')
  await expect(racks.first()).toBeVisible()
  const heading = racks.first().getByRole('button', { name: /^Open / })
  await expect(heading).toHaveCount(1)
  const nested = await page.evaluate(
    () =>
      document.querySelectorAll(
        'button button, [role="button"] button, button [role="button"], [role="button"] [role="button"]',
      ).length,
  )
  expect(nested).toBe(0)
  const block = page.locator('.mini-block').first()
  expect(await block.evaluate((el) => el.tagName)).toBe('BUTTON')
  const id = await block.getAttribute('data-equipment-id')
  await block.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('rack-preview')).toHaveCount(0)
  expect(id).toBeTruthy()
})
