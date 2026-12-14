// M5d 4c, the UI research: Conceptual on the acceptance data. The tree as it
// opens; a problem kind picked and stepped with ‹ ›; a node chosen with its
// drawer (the rest dimmed) and a switch in it; the Key; List; Network B. Both
// themes, 1536×864 and 1280×720. Nothing is recorded.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/4c-conceptual.screens.spec.ts`
import { expect, test } from './fixtures'
import { BUILDING_A, fitted } from './helpers'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

const AREA = 'conceptual'

for (const theme of THEMES)
  for (const size of SIZES)
    test(`4c conceptual ${theme} ${size[0]}`, async ({ page }) => {
      test.setTimeout(300_000)
      await prepare(page, theme, size)
      const snap = (state: string, note: string) =>
        shot(page, AREA, state, 'acc', theme, size[0], note)
      const run = (state: string, body: () => Promise<void>) =>
        attempt(page, AREA, state, body)
      const root = page.locator('[data-view="hierarchy"]')
      const panel = page.locator('.hierarchy-panel')
      const drawer = page.getByTestId('hierarchy-drawer')
      const home = async () => {
        await page.goto('/')
        await fitted(page)
        await expect(root).toHaveAttribute('data-network', 'net-a')
      }

      await run('tree-default', async () => {
        await home()
        await snap('tree-default', 'Network A as it opens: BB, AGGs, nodes')
      })

      await run('problem-picked', async () => {
        await home()
        const noBB = panel.getByRole('button', { name: 'No BB 3', exact: true })
        await noBB.click()
        await expect(noBB).toHaveAttribute('aria-pressed', 'true')
        await snap('problem-picked', 'The No BB kind picked in the head')
      })

      await run('problem-next', async () => {
        await panel
          .getByRole('button', { name: 'Next problem: AGG-03' })
          .click()
        await expect(drawer).toBeVisible()
        await snap('problem-next', 'Stepped with › to AGG-03: its drawer')
      })

      await run('node-drawer', async () => {
        await home()
        await page.locator(`[data-card-key="${BUILDING_A}"]`).click()
        await expect(drawer).toBeVisible()
        await snap(
          'node-drawer',
          'Building A chosen: its drawer, its way up lit, the rest dimmed',
        )
      })

      await run('switch-drawer', async () => {
        await drawer.locator('[data-switch-id="edge-17"]').click()
        await expect(drawer).toContainText('EDGE-17')
        await snap('switch-drawer', 'EDGE-17 in the drawer: its way up rows')
      })

      await run('key-open', async () => {
        await home()
        await panel.getByRole('button', { name: 'Key', exact: true }).click()
        await expect(panel.locator('.hierarchy-legend')).toBeVisible()
        await snap('key-open', 'The Key open')
      })

      await run('list', async () => {
        await home()
        await panel
          .getByRole('group', { name: 'Show as' })
          .getByRole('button', { name: 'List', exact: true })
          .click()
        await expect(
          page.getByRole('tree', { name: 'Network A as a list' }),
        ).toBeVisible()
        await snap('list', 'Show as List')
      })

      await run('network-b', async () => {
        // List is kept per browser: back to Tree first.
        const tree = panel
          .getByRole('group', { name: 'Show as' })
          .getByRole('button', { name: 'Tree', exact: true })
        if (await tree.count()) await tree.click()
        await page
          .getByRole('combobox', { name: 'Show network' })
          .selectOption({ label: 'Network B' })
        await expect(root).toHaveAttribute('data-network', 'net-b')
        await fitted(page)
        await snap('network-b', 'Network B: no BB, AGG-12 over DR Access')
      })
    })
