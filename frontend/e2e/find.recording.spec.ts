import { expect, test } from './fixtures'
import { fitted } from './helpers'

test('FD-20 a cable label finds the cable and opens its card with that label', async ({
  page,
}) => {
  const fix = await page.request.patch('/api/installed/links/cable-a03', {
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
