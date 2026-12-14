// Opt-in review screenshots (A2): every view at the owner's sizes, light and dark,
// dock closed and open, with long Hebrew names. Nothing is asserted beyond the
// views opening. Run: `SHOTS=1 npm run test:e2e:remote -- e2e/look.screens.spec.ts`
// (pictures land in e2e-shots/, copied back to frontend/e2e-shots/, untracked).
import { expect, test, useAccountTheme } from './fixtures'
import {
  addActiveDevices,
  freeUnits9And10,
  findAggBb,
  fitted,
  leaveTrace,
  openEquipmentPage,
  openNodeRacks,
  openPanel,
  openRackInPhysical,
} from './helpers'
import { openModelsFromPlan } from './models-api'
import { addRoom, addSwitch, newPlan } from './plan-api'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')

const HE = 'חדר-תקשורת-ראשי-בניין-שתים-עשרה-אגף-מזרחי'
const SW = 'מתג-גישה-קומה-שלישית-חדר-שרתים-מזרחי-מספר-שבע'
const dir = 'e2e-shots'

for (const theme of ['light', 'dark'] as const)
  for (const [w, h] of [
    [1536, 864],
    [1920, 1080],
  ] as const)
    test(`look ${theme} ${w}x${h}`, async ({ page, request }) => {
      test.setTimeout(240_000)
      await page.addInitScript((t) => {
        try {
          localStorage.setItem('nettop-theme', t)
        } catch {
          /* private window */
        }
      }, theme)
      await useAccountTheme(page, theme)
      await page.setViewportSize({ width: w, height: h })
      const plan = await newPlan(request, 'תכנית בדיקה ארוכה')
      const room = await addRoom(request, plan, HE)
      await addSwitch(request, plan, room.rackId, SW, 10, 24)

      const inspector = page
        .getByRole('toolbar', { name: 'Panels' })
        .getByRole('button', { name: 'Details', exact: true })
      const shot = async (name: string, withDock = true) => {
        await page.waitForTimeout(400)
        await page.screenshot({
          path: `${dir}/${theme}-${w}-${name}-closed.png`,
        })
        if (!withDock) return
        await inspector.click()
        await expect(inspector).toHaveAttribute('aria-expanded', 'true')
        await page.waitForTimeout(400)
        await page.screenshot({ path: `${dir}/${theme}-${w}-${name}-open.png` })
        await inspector.click()
        await expect(inspector).toHaveAttribute('aria-expanded', 'false')
      }

      await page.goto(`/?plan=${plan}`)
      await fitted(page)
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await shot('01-tree')
      await page.getByRole('button', { name: 'Physical', exact: true }).click()
      await shot('02-sites')
      await page
        .getByRole('button', { name: `Open ${HE} Site`, exact: true })
        .click()
      await shot('03-site')
      await openNodeRacks(page, `${HE} Hall`)
      await shot('04-node')
      await page
        .getByRole('button', { name: `Open ${HE} R1`, exact: true })
        .click({ position: { x: 2, y: 2 } })
      await shot('05-rack-only')
      await page.locator('.rack-block', { hasText: SW }).click()
      await shot('06-rack-unit')
      await page.locator('.rack-block', { hasText: SW }).dblclick()
      await shot('07-equipment')
      await page.getByRole('button', { name: 'Inventory', exact: true }).click()
      await shot('08-inventory')

      await page.goto('/')
      await fitted(page)
      await findAggBb(page)
      await shot('09-trace', false)
      await leaveTrace(page)

      // A switch with cables and one faulty port: the link lights and the quiet fault.
      const fault = await request.patch('/api/installed/endpoints/edge-17:p4', {
        data: { details: { state: 'faulty' } },
      })
      expect(fault.ok()).toBe(true)
      // A fix through the API does not refresh an open page: load it again.
      await page.goto('/')
      await fitted(page)
      await openEquipmentPage(page, 'EDGE-17')
      await expect(
        page.locator('[data-endpoint-id="edge-17:p4"]'),
      ).toHaveAttribute('data-port-state', 'faulty')
      await shot('11-cabled')
      await request.patch('/api/installed/endpoints/edge-17:p4', {
        data: { details: { state: 'available' } },
      })

      await openModelsFromPlan(page, plan)
      await shot('10-models', false)

      // The frame (part 3): the plan with its status line, Settings, and Find with results.
      await page.goto(`/?plan=${plan}`)
      await fitted(page)
      await expect(page.locator('footer.status-line')).toContainText('Plan')
      await shot('12-frame-plan', false)
      await openPanel(page, 'Settings')
      await expect(page.locator('.dock-head h2')).toHaveText('Settings')
      await page.waitForTimeout(400)
      await page.screenshot({ path: `${dir}/${theme}-${w}-13-settings.png` })
      await page.keyboard.press('Control+k')
      const find = page.getByRole('dialog', { name: 'Find anything' })
      await find.getByRole('combobox').fill('edge')
      await expect(find.getByRole('option').first()).toBeVisible()
      await page.waitForTimeout(400)
      await page.screenshot({ path: `${dir}/${theme}-${w}-14-find.png` })
      await page.keyboard.press('Escape')

      // 2b: Rack A03 with devices on halves of a unit, a Lancast, a router with two networks.
      const halves = await newPlan(request, 'Halves')
      await freeUnits9And10(
        request,
        halves,
        await addActiveDevices(request, halves),
      )
      await page.goto(`/?plan=${halves}`)
      await fitted(page)
      await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
      await shot('15-rack-halves')

      // M5d.4a (D61): the rack level with a unit chosen and a cabled jack, then its page.
      const edge = page.locator('.rack-block[data-equipment-id="edge-17"]')
      await edge.click()
      await expect(page.getByTestId('rack-chosen')).toHaveAttribute(
        'data-equipment-id',
        'edge-17',
      )
      await page
        .getByTestId('rack-chosen')
        .locator('[data-endpoint-id="edge-17:p1"]')
        .click()
      await shot('16-rack-level')
      await edge.dblclick()
      await expect(
        page.locator('[data-endpoint-id="edge-17:p1"]'),
      ).toBeVisible()
      await shot('17-equipment-page')
    })
