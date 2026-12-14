// M5d 4c, the UI research: the telling screens on data shaped like the owner's
// (`he-data.ts`: long Hebrew names, a 48-port switch, a 96-position HDF, three
// racks in one node). The tree with the new switch's node and its drawer;
// Physical's site, node, the 42U rack, the switch's and the HDF's pages;
// patching from the switch to the HDF with a port chosen; the Inventory's
// Equipment and Ports filtered to the site; Changes of a draft that removes the
// panel. Both themes, 1536×864 and 1280×720.
// beforeAll records the Hebrew site on this lane's Installed (once: a retry
// finds it); the drafts the tests make are never recorded.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/4c-he.screens.spec.ts`
import { expect, test } from './fixtures'
import {
  fitted,
  openNodeRacks,
  openRackInPhysical,
  railButton,
} from './helpers'
import { buildHebrewSite, HE, type HebrewSite } from './he-data'
import { pickOnly } from './inventory-filters'
import { chooseFar, patching } from './patching-helpers'
import { command, newPlan, unique } from './plan-api'
import { attempt, missing, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

type Area = 'conceptual' | 'physical' | 'inventory' | 'plans'
let ids: HebrewSite | undefined
let failed = ''

test.beforeAll(async ({ playwright, laneURL }) => {
  test.setTimeout(180_000)
  const request = await playwright.request.newContext({ baseURL: laneURL })
  try {
    ids = await buildHebrewSite(request)
  } catch (e) {
    failed = e instanceof Error ? e.message : String(e)
  } finally {
    await request.dispose()
  }
})

for (const theme of THEMES)
  for (const size of SIZES)
    test(`4c he ${theme} ${size[0]}`, async ({ page, request }) => {
      test.setTimeout(300_000)
      if (!ids) {
        missing(
          'physical',
          'all',
          `the Hebrew-shaped data was not built: ${failed}`,
          'he',
        )
        return
      }
      const he = ids
      await prepare(page, theme, size)
      // The areas of the acceptance pictures; the 'he' data keeps its own indexes.
      const snap = (area: Area, state: string, note: string) =>
        shot(page, area, state, 'he', theme, size[0], note)
      const run = (area: Area, state: string, body: () => Promise<void>) =>
        attempt(page, area, state, body, 'he')
      const level = page.locator('[data-physical-level]')
      const bar = page.getByTestId('equipment-bar')
      const home = async (url = '/') => {
        await page.goto(url)
        await fitted(page)
      }
      const RACK1: [string, string, string] = [HE.site, HE.node, HE.racks[0]]
      const equipmentPage = async (url: string, id: string, name: string) => {
        await home(url)
        await openRackInPhysical(page, ...RACK1)
        await page.locator(`.rack-block[data-equipment-id="${id}"]`).dblclick()
        await expect(bar).toContainText(name)
      }

      await run('conceptual', 'tree', async () => {
        await home()
        await expect(
          page.locator(`[data-card-key$="|${he.node}"]`).first(),
        ).toBeVisible()
        await snap(
          'conceptual',
          'tree',
          'Network A with the Hebrew node under AGG-15',
        )
      })

      await run('conceptual', 'tree-node', async () => {
        await page.locator(`[data-card-key$="|${he.node}"]`).first().click()
        await expect(page.getByTestId('hierarchy-drawer')).toBeVisible()
        await snap(
          'conceptual',
          'tree-node',
          'The Hebrew node chosen: its drawer, two switches',
        )
      })

      await run('physical', 'site', async () => {
        await home()
        await page
          .getByRole('button', { name: 'Physical', exact: true })
          .click()
        await page
          .getByRole('button', { name: `Open ${HE.site}`, exact: true })
          .click()
        await expect(level).toHaveAttribute('data-physical-level', 'site')
        await snap('physical', 'site', 'The Hebrew site: one node card')
      })

      await run('physical', 'node', async () => {
        await openNodeRacks(page, HE.node)
        await expect(level).toHaveAttribute('data-physical-level', 'node')
        await expect(page.getByTestId('rack-preview').first()).toBeVisible()
        await snap(
          'physical',
          'node',
          'The Hebrew node: three racks, 42U and 24U',
        )
      })

      await run('physical', 'rack', async () => {
        await home()
        await openRackInPhysical(page, ...RACK1)
        await expect(level).toHaveAttribute('data-physical-level', 'rack')
        await snap(
          'physical',
          'rack',
          'The 42U rack: the switch, the panel, the HDF',
        )
      })

      await run('physical', 'switch-page', async () => {
        await equipmentPage('/', he.switch48, HE.switch48)
        await snap(
          'physical',
          'switch-page',
          'The 48-port switch, 12 ports cabled',
        )
      })

      await run('physical', 'switch-port', async () => {
        await page.locator(`[data-endpoint-id="${he.switch48}:p1"]`).click()
        await expect(page.locator('.physical-explorer')).toHaveAttribute(
          'data-selected-endpoint',
          `${he.switch48}:p1`,
        )
        await snap(
          'physical',
          'switch-port',
          'Port 1 chosen: the path to AGG-15 with the long names',
        )
      })

      await run('physical', 'hdf-page', async () => {
        await equipmentPage('/', he.hdf96, HE.hdf96)
        await snap('physical', 'hdf-page', 'The 96-position HDF, front')
      })

      await run('physical', 'hdf-rear', async () => {
        await page.getByRole('button', { name: 'Rear', exact: true }).click()
        await page.waitForTimeout(300)
        await snap(
          'physical',
          'hdf-rear',
          'The HDF, rear: 13 positions cabled from the panel',
        )
      })

      await run('physical', 'patching', async () => {
        const plan = await newPlan(request, unique('תכנית-חיבורים'))
        await equipmentPage(`/?plan=${plan}`, he.switch48, HE.switch48)
        const port = `${he.switch48}:p13`
        await page.locator(`[data-endpoint-id="${port}"]`).click()
        await expect(page.locator('.physical-explorer')).toHaveAttribute(
          'data-selected-endpoint',
          port,
        )
        const popover = page.getByTestId('connect-popover')
        await page.getByRole('button', { name: 'Connect…' }).click()
        if (await popover.isVisible())
          await popover.getByRole('button', { name: 'Choose far end…' }).click()
        await expect(patching(page)).toBeVisible()
        await chooseFar(page, {
          site: HE.site,
          node: HE.node,
          rack: HE.racks[0],
          equipment: HE.hdf96,
        })
        await snap(
          'physical',
          'patching',
          'Patching from the switch Port 13 to the HDF',
        )
      })

      const openInventory = async () => {
        await home()
        await page
          .getByRole('group', { name: 'View' })
          .getByRole('button', { name: 'Inventory', exact: true })
          .click()
        await expect(page.locator('[data-inventory-list]')).toBeVisible()
      }
      await run('inventory', 'equipment', async () => {
        await openInventory()
        await pickOnly(page, 'Site', HE.site)
        await expect(page.getByRole('table')).toContainText(HE.switch48)
        await snap(
          'inventory',
          'equipment',
          'Equipment filtered to the Hebrew site',
        )
      })

      await run('inventory', 'ports', async () => {
        if (!(await page.locator('[data-inventory-list]').count()))
          await openInventory()
        await page
          .getByRole('navigation', { name: 'Inventory lists' })
          .getByRole('button', { name: /^Ports and positions/ })
          .click()
        await expect(page.locator('[data-inventory-list]')).toHaveAttribute(
          'data-inventory-list',
          'ports',
        )
        if (!(await page.getByRole('button', { name: /^Site: / }).count()))
          await pickOnly(page, 'Site', HE.site)
        await expect(page.getByRole('table')).toBeVisible()
        await snap(
          'inventory',
          'ports',
          'Ports and positions filtered to the Hebrew site',
        )
      })

      await run('plans', 'changes-remove-panel', async () => {
        const plan = await newPlan(request, unique('הסרת-לוח-ניתוב'))
        await command(request, plan, {
          type: 'delete_equipment',
          target: { id: he.panel },
        })
        await home(`/?plan=${plan}`)
        if (
          !(await page
            .getByRole('complementary', { name: 'Changes & plans' })
            .count())
        )
          await railButton(page, /^Changes/).click()
        await expect(page.getByTestId('draft-summary')).toBeVisible()
        await snap(
          'plans',
          'changes-remove-panel',
          'A draft that removes the panel: who loses its way up',
        )
      })
    })
