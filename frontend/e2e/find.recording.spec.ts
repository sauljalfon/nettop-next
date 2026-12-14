import { APP_HEADERS, expect, test } from './fixtures'
import { fitted } from './helpers'
import { staleDraft } from './plan-api'

test('FD-20 a cable label finds the cable and opens its card with that label', async ({
  page,
}) => {
  const fix = await page.request.patch('/api/installed/links/cable-a03', {
    headers: APP_HEADERS,
    data: { details: { label: 'Lobby uplink' } },
  })
  expect(fix.ok(), await fix.text()).toBe(true)
  await page.goto('/')
  await fitted(page)
  await page.keyboard.press('Control+k')
  const find = page.getByRole('dialog', { name: 'Find anything' })
  await find.getByRole('combobox').fill('lobby uplink')
  await find.getByRole('option').first().click()
  const card = page.getByRole('dialog', { name: 'Cable cable-a03' })
  await expect(card).toBeVisible()
  await expect(card.getByRole('heading')).toContainText('Lobby uplink')
})

test('FD-22 on a stale draft’s card Ctrl K opens Find at once, Esc closes it, and View Installed does not reopen it', async ({
  page,
  request,
}) => {
  const id = await staleDraft(request)
  await page.goto(`/?plan=${id}`)
  await expect(page.getByTestId('stale-card')).toBeVisible()
  const find = page.getByRole('dialog', { name: 'Find anything' })
  await page.keyboard.press('Control+k')
  await expect(find).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(find).toHaveCount(0)
  await page
    .getByTestId('stale-card')
    .getByRole('button', { name: 'View Installed' })
    .click()
  await expect(
    page.getByRole('button', { name: 'Installed', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(500)
  await expect(find).toHaveCount(0)
})
