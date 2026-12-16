import { expect, test } from './fixtures'
import { fitted, openRackInPhysical } from './helpers'

// M5d part 7 (a): the one "Installed is read-only" hint, with Open draft and New draft.
test('RO-01 a jack on Installed shows the read-only hint; Open draft opens a draft', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await page.locator('.rack-block[data-equipment-id="edge-17"]').dblclick()
  await page.locator('[data-endpoint-id="edge-17:p4"]').click()
  const hint = page.getByTestId('read-only-hint').first()
  await expect(hint).toContainText(
    'Installed is read-only. Changes are made in a draft.',
  )
  await expect(hint.getByRole('button', { name: 'New draft' })).toBeVisible()
  await hint.getByRole('button', { name: 'Open draft' }).click()
  await expect(page).toHaveURL(/[?&]plan=/)
})
