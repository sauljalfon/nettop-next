// M5d 4c, the UI research: the frame on the acceptance data. The dock closed and
// open (Details, Explore, Add in a plan), the status line in a plan, Settings,
// Find (empty, with results, with none) and the `?` shortcuts sheet; both
// themes, 1536×864 and 1280×720. Nothing is asserted beyond the screens
// opening; nothing is recorded. A state that does not open is a MISSING line.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/4c-frame.screens.spec.ts`
import { expect, test } from './fixtures'
import { fitted, openPanel, railButton, selectEdge17 } from './helpers'
import { addSwitch, command, freeUnit, newPlan, unique } from './plan-api'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

const AREA = 'frame'

for (const theme of THEMES)
  for (const size of SIZES)
    test(`4c frame ${theme} ${size[0]}`, async ({ page, request }) => {
      test.setTimeout(300_000)
      await prepare(page, theme, size)
      const snap = (state: string, note: string) =>
        shot(page, AREA, state, 'acc', theme, size[0], note)
      const run = (state: string, body: () => Promise<void>) =>
        attempt(page, AREA, state, body)
      const home = async (url = '/') => {
        await page.goto(url)
        await fitted(page)
      }
      const dockOpen = page.locator('.dock:not([hidden])')

      await run('dock-closed', async () => {
        await home()
        if (await dockOpen.count()) {
          const open = page
            .getByRole('toolbar', { name: 'Panels' })
            .locator('button[aria-expanded="true"]')
          await open.first().click()
        }
        await expect(dockOpen).toHaveCount(0)
        await snap('dock-closed', 'Installed, tree of Network A, dock closed')
      })

      await run('dock-details-empty', async () => {
        await home()
        // Defect 11: a selection kept from an earlier state would fill Details (AGG-03's
        // card). Esc on the tree clears it, so the picture shows the empty panel.
        await page.locator('body').click({ position: { x: 5, y: 5 } })
        await page.keyboard.press('Escape')
        await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
        await openPanel(page, 'Details')
        await expect(dockOpen).toBeVisible()
        await snap('dock-details-empty', 'Details open with nothing chosen')
      })

      await run('dock-inspector', async () => {
        await home()
        await selectEdge17(page)
        await expect(dockOpen).toBeVisible()
        await snap('dock-inspector', 'EDGE-17 chosen: the Inspector card')
      })

      await run('dock-explore', async () => {
        await home()
        await openPanel(page, 'Explore')
        await expect(
          page.getByRole('complementary', { name: 'Explore infrastructure' }),
        ).toBeVisible()
        await snap('dock-explore', 'Explore: the place tree')
      })

      let plan = ''
      await run('status-line-plan', async () => {
        plan = await newPlan(request, unique('Frame plan'))
        await addSwitch(
          request,
          plan,
          'rack-a03',
          unique('SW'),
          await freeUnit(request, 'rack-a03'),
        )
        await command(request, plan, {
          type: 'add_site',
          site: { name: unique('Frame site') },
        })
        await home(`/?plan=${plan}`)
        await expect(page.locator('footer.status-line')).toContainText('Plan')
        await snap(
          'status-line-plan',
          'A draft with two changes: the amber edge and the status line',
        )
      })

      await run('dock-add', async () => {
        if (!plan) throw new Error('no plan (status-line-plan failed)')
        await home(`/?plan=${plan}`)
        await openPanel(page, 'Add')
        await expect(page.getByTestId('library-item').first()).toBeVisible()
        await snap('dock-add', 'Add in a plan: the library')
      })

      await run('settings', async () => {
        await home()
        await openPanel(page, 'Settings')
        await expect(page.locator('.dock-head h2')).toHaveText('Settings')
        await snap('settings', 'Settings in the dock')
      })

      const find = page.getByRole('dialog', { name: 'Find anything' })
      await run('find-empty', async () => {
        await home()
        await page.keyboard.press('Control+k')
        await expect(find).toBeVisible()
        await snap('find-empty', 'Find (Ctrl K), nothing typed')
      })

      await run('find-results', async () => {
        if (!(await find.count())) {
          await home()
          await page.keyboard.press('Control+k')
        }
        await find.getByRole('combobox').fill('edge')
        await expect(find.getByRole('option').first()).toBeVisible()
        await snap('find-results', 'Find with "edge": results')
      })

      await run('find-none', async () => {
        if (!(await find.count())) {
          await home()
          await page.keyboard.press('Control+k')
        }
        await find.getByRole('combobox').fill('zzqqx')
        await expect(find.getByRole('option')).toHaveCount(0)
        await page.waitForTimeout(300)
        await snap('find-none', 'Find with no match')
        await page.keyboard.press('Escape')
      })

      await run('shortcuts', async () => {
        await home()
        await railButton(page, 'Explore').focus()
        await page.keyboard.press('?')
        const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
        await expect(sheet).toBeVisible()
        await snap('shortcuts', 'The ? shortcuts sheet')
        await page.keyboard.press('Escape')
      })
    })
