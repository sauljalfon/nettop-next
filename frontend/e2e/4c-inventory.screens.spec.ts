// M5d 4c, the UI research: the Inventory on the acceptance data. Each list
// (Equipment, Ports and positions, Cables, Racks, Problems; the Work list in a
// draft), the + Filter menu, a value picker and its pill, two rows ticked with
// the batch bar and why Delete is off, Edit details… on them, Save view and a
// saved view, Group by. Both themes, 1536×864 and 1280×720. Only a draft is
// edited; nothing is recorded.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/4c-inventory.screens.spec.ts`
import { expect, test } from './fixtures'
import { addActiveDevices, fitted } from './helpers'
import { addFilter, openFilter } from './inventory-filters'
import { newPlan, unique } from './plan-api'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

const AREA = 'inventory'

for (const theme of THEMES)
  for (const size of SIZES)
    test(`4c inventory ${theme} ${size[0]}`, async ({ page, request }) => {
      test.setTimeout(300_000)
      await prepare(page, theme, size)
      const snap = (state: string, note: string) =>
        shot(page, AREA, state, 'acc', theme, size[0], note)
      const run = (state: string, body: () => Promise<void>) =>
        attempt(page, AREA, state, body)
      const root = page.locator('[data-inventory-list]')
      const lists = page.getByRole('navigation', { name: 'Inventory lists' })
      // The selection bar: the row commands while rows are ticked (D66 R8).
      const bar = page.getByRole('toolbar', { name: 'Selected rows' })
      const openInventory = async (url = '/') => {
        await page.goto(url)
        await fitted(page)
        await page
          .getByRole('group', { name: 'View' })
          .getByRole('button', { name: 'Inventory', exact: true })
          .click()
        await expect(root).toBeVisible()
        await expect(page.getByRole('table')).toBeVisible()
      }
      const chooseList = async (name: string, list: string) => {
        await lists
          .getByRole('button', { name: new RegExp(`^${name}`) })
          .click()
        await expect(root).toHaveAttribute('data-inventory-list', list)
        await expect(page.getByRole('table')).toBeVisible()
      }

      await run('equipment', async () => {
        await openInventory()
        await expect(root).toHaveAttribute('data-inventory-list', 'equipment')
        await snap('equipment', 'Equipment list, Installed')
      })

      for (const [name, list, note] of [
        ['Ports and positions', 'ports', 'Ports and positions list'],
        ['Cables', 'cables', 'Cables list'],
        ['Racks', 'racks', 'Racks list with free capacity'],
        ['Problems', 'problems', 'Problems list'],
      ] as const)
        await run(list, async () => {
          if (!(await root.count())) await openInventory()
          await chooseList(name, list)
          await snap(list, note)
        })

      await run('filter-menu', async () => {
        await openInventory()
        await addFilter(page).click()
        await expect(
          page.getByRole('menu', { name: 'Add a filter' }),
        ).toBeVisible()
        await snap('filter-menu', '+ Filter: the column menu')
        await page.keyboard.press('Escape')
      })

      await run('value-picker', async () => {
        await openInventory()
        await openFilter(page, 'Site')
        await snap('value-picker', 'The Site value picker')
      })

      await run('pill', async () => {
        const picker = page.getByRole('dialog', { name: 'Filter Site' })
        if (!(await picker.count())) {
          await openInventory()
          await openFilter(page, 'Site')
        }
        await picker
          .getByRole('button', { name: 'Only Main Campus', exact: true })
          .click()
        await expect(picker).toHaveCount(0)
        await expect(
          page.getByRole('button', { name: /^Site: / }),
        ).toBeVisible()
        await snap('pill', 'A Site pill: Main Campus')
      })

      await run('batch-two-rows', async () => {
        await openInventory()
        const rows = page.getByLabel(/^Select (?!all)/)
        await rows.nth(0).check()
        await rows.nth(1).check()
        await expect(page.locator('[data-inventory-batch]')).toBeVisible()
        await expect(page.locator('[data-inventory-why]')).not.toBeEmpty()
        await snap(
          'batch-two-rows',
          'Two rows ticked: the batch bar and why Delete is off',
        )
      })

      await run('batch-edit-details', async () => {
        await bar.getByRole('button', { name: 'Edit details…' }).click()
        await expect(page.getByTestId('what-changes')).toBeVisible()
        await snap('batch-edit-details', 'Edit details… on two rows')
        await page.keyboard.press('Escape')
      })

      await run('save-view-dialog', async () => {
        await openInventory()
        await page.getByRole('button', { name: 'Save view…' }).click()
        const dialog = page.getByRole('dialog', { name: 'Save view' })
        await expect(dialog).toBeVisible()
        await dialog.getByLabel('View name').fill('Main Campus switches')
        await snap('save-view-dialog', 'Save view… with a name typed')
      })

      await run('saved-view', async () => {
        const dialog = page.getByRole('dialog', { name: 'Save view' })
        await dialog.getByRole('button', { name: 'Save', exact: true }).click()
        await expect(dialog).toHaveCount(0)
        await expect(
          page
            .getByRole('navigation', { name: 'Saved views' })
            .getByRole('button', { name: 'Main Campus switches', exact: true }),
        ).toBeVisible()
        await snap('saved-view', 'A saved view in the Saved views list')
      })

      await run('group-by', async () => {
        await openInventory()
        await chooseList('Ports and positions', 'ports')
        await page.getByLabel('Group by').selectOption({ label: 'Equipment' })
        await expect(page.locator('tr.group-row').first()).toBeVisible()
        await snap('group-by', 'Ports grouped by Equipment')
      })

      await run('work-list', async () => {
        const plan = await newPlan(request, unique('Work'))
        await addActiveDevices(request, plan)
        await openInventory(`/?plan=${plan}`)
        await chooseList('Work list', 'work')
        await snap(
          'work-list',
          'Work list of a draft with the 2b devices and two cables',
        )
      })

      await run('equipment-plan', async () => {
        await chooseList('Equipment', 'equipment')
        await snap('equipment-plan', 'Equipment in a draft: Proposed rows')
      })
    })
