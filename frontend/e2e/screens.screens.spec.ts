// Opt-in review pictures of M5d part 4b's three screens, light and dark, at
// 1536×864: the tree with a problem kind picked and the Key open, the Inventory
// with a pill and two rows ticked, Changes on a draft with a removal. Nothing
// is asserted beyond the screens opening; nothing is recorded.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/screens.screens.spec.ts`
// (pictures land in e2e-shots/4b-<screen>-<theme>.png, untracked).
import { expect, test, useAccountTheme, type Page } from './fixtures'
import { fitted } from './helpers'
import { pickOnly } from './inventory-filters'
import { command, newPlan, unique } from './plan-api'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')

const dir = 'e2e-shots'

async function open(page: Page, theme: string, url: string) {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem('nettop-theme', t)
    } catch {
      /* private window */
    }
  }, theme)
  await useAccountTheme(page, theme as 'light' | 'dark')
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto(url)
  await fitted(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
}

const shot = async (page: Page, name: string, theme: string) => {
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${dir}/4b-${name}-${theme}.png` })
}

for (const theme of ['light', 'dark'] as const) {
  test(`4b tree ${theme}`, async ({ page }) => {
    await open(page, theme, '/')
    const panel = page.locator('.hierarchy-panel')
    const noBB = panel.getByRole('button', { name: 'No BB 3', exact: true })
    await noBB.click()
    await expect(noBB).toHaveAttribute('aria-pressed', 'true')
    await panel.getByRole('button', { name: 'Next problem: AGG-03' }).click()
    await expect(page.getByTestId('hierarchy-drawer')).toBeVisible()
    await panel.getByRole('button', { name: 'Key', exact: true }).click()
    await expect(panel.locator('.hierarchy-legend')).toBeVisible()
    await shot(page, 'tree', theme)
  })

  test(`4b inventory ${theme}`, async ({ page }) => {
    await open(page, theme, '/')
    await page
      .getByRole('group', { name: 'View' })
      .getByRole('button', { name: 'Inventory', exact: true })
      .click()
    await expect(page.locator('[data-inventory-list]')).toBeVisible()
    await pickOnly(page, 'Site', 'Main Campus')
    const rows = page.getByLabel(/^Select (?!all)/)
    await rows.nth(0).check()
    await rows.nth(1).check()
    await expect(page.locator('[data-inventory-why]')).not.toBeEmpty()
    await shot(page, 'inventory', theme)
  })

  test(`4b changes ${theme}`, async ({ page, request }) => {
    const id = await newPlan(request, unique('Cut'))
    await command(request, id, {
      type: 'delete_equipment',
      target: { id: 'panel-dr' },
    })
    await open(page, theme, `/?plan=${id}`)
    const drawer = page.getByRole('complementary', { name: 'Changes & plans' })
    if (!(await drawer.count()))
      await page.getByRole('button', { name: /^Changes/ }).click()
    await expect(page.getByTestId('lost-way-up')).toBeVisible()
    await shot(page, 'changes', theme)
  })
}
