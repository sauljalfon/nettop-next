import { expect, test, type Page } from './fixtures'
import { fitted, openEquipmentPage } from './helpers'
import { addSwitch, newPlan, record, unique } from './plan-api'

const footer = (page: Page) => page.locator('footer.status-line')
const message = (page: Page) => footer(page).getByRole('status')

test('FR-20 a direct fix says Fixed in the status line, stays after 6 s, and a click lists it', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openEquipmentPage(page, 'BB-01')
  await page
    .getByTestId('equipment-details')
    .getByRole('button', { name: 'Edit details' })
    .click()
  const form = page.getByTestId('details-form')
  await form.getByLabel('Serial number').fill(unique('SN'))
  await form.getByRole('button', { name: 'Save fix' }).click()
  await expect(form).toHaveCount(0)
  await expect(message(page)).toContainText('Fixed BB-01')
  await page.waitForTimeout(6000)
  await expect(message(page)).toContainText('Fixed BB-01')
  await message(page).getByRole('button').click()
  const list = page.getByRole('region', { name: 'Recent messages' })
  await expect(list).toContainText('Fixed BB-01')
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(message(page).getByRole('button')).toBeFocused()
})

test('FR-24 a stale draft shows its conflicts count in the status line', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('STALE'))
  await addSwitch(request, id, 'rack-a03', unique('SW'), 9)
  // Another draft takes the same unit and is recorded first, so this one is on an
  // older Installed and its switch no longer fits. (U9: no other recording spec
  // records there; specs on one lane share its Installed.)
  const other = await newPlan(request, unique('OTHER'))
  await addSwitch(request, other, 'rack-a03', unique('SW2'), 9)
  await record(request, other)
  await page.goto(`/?plan=${id}`)
  await expect(page.getByTestId('stale-card')).toBeVisible()
  await expect(page.getByTestId('status-conflicts')).toContainText('conflict')
})

test('FR-25 dropping the conflicting change refreshes the conflicts count', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('STALE'))
  await addSwitch(request, id, 'rack-core-03', unique('SW'), 11)
  const other = await newPlan(request, unique('OTHER'))
  await addSwitch(request, other, 'rack-core-03', unique('SW2'), 11)
  await record(request, other)
  await page.goto(`/?plan=${id}`)
  await expect(page.getByTestId('status-conflicts')).toContainText('1 conflict')
  await page
    .getByTestId('stale-card')
    .getByRole('button', { name: 'Update draft' })
    .click()
  await page
    .getByRole('button', { name: /^Drop:/ })
    .first()
    .click()
  await expect(page.getByTestId('status-conflicts')).toContainText(
    '0 conflicts',
  )
})
