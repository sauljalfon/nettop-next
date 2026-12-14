// M5d 4c, the UI research: the pages and the states between them, on the
// acceptance data. The Trace page (All routes, One route) and the route chip;
// Device models; Manage networks; an equipment's History; empty results (the
// Inventory, Explore); a failed first load, a failed refresh, the first load
// while it runs. Both themes, 1536×864 and 1280×720. A direct fix gives AGG-12
// a history; Network A is renamed and put back. Nothing is recorded.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/4c-pages.screens.spec.ts`
import { expect, test, type Route } from './fixtures'
import {
  chooseMore,
  findAggBb,
  fitted,
  leaveTrace,
  oneRoute,
  openEquipmentPage,
  openExplore,
  traceRoutes,
} from './helpers'
import {
  createModel,
  fixes,
  modelInput,
  openModelsFromPlan,
} from './models-api'
import { newPlan, unique } from './plan-api'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

test.afterEach(async ({ request }) => {
  await request.patch('/api/networks/net-a', {
    data: { name: 'Network A', color: '#2f6fdb' },
  })
})

for (const theme of THEMES)
  for (const size of SIZES)
    test(`4c pages ${theme} ${size[0]}`, async ({ page, request }) => {
      test.setTimeout(300_000)
      await prepare(page, theme, size)
      // One index per area: trace, models, networks, history, states.
      const snap = (area: string, state: string, note: string) =>
        shot(page, area, state, 'acc', theme, size[0], note)
      const run = (area: string, state: string, body: () => Promise<void>) =>
        attempt(page, area, state, body)
      const home = async (url = '/') => {
        await page.goto(url)
        await fitted(page)
      }

      await run('trace', 'all-routes', async () => {
        await home()
        await findAggBb(page)
        await expect(traceRoutes(page)).toHaveCount(3)
        await snap(
          'trace',
          'all-routes',
          'Find AGG / BB from EDGE-17: All routes',
        )
      })

      await run('trace', 'one-route', async () => {
        await expect(page.getByTestId('trace-page')).toBeVisible()
        await oneRoute(page)
        await snap('trace', 'one-route', 'One route: the drawing and its walk')
      })

      await run('trace', 'route-chip', async () => {
        await leaveTrace(page)
        await expect(page.getByTestId('route-chip')).toBeVisible()
        await snap(
          'trace',
          'route-chip',
          'Back on the tree: the route lit, the route chip',
        )
      })

      await run('models', 'models-page', async () => {
        await createModel(request, {
          ...modelInput(unique('C9300-48P')),
          deviceType: 'switch',
        })
        const plan = await newPlan(request, unique('Models'))
        await openModelsFromPlan(page, plan)
        await snap(
          'models',
          'models-page',
          'Device models (Manage models… from Add)',
        )
      })

      await run('networks', 'manage-networks', async () => {
        await home()
        await page
          .getByRole('combobox', { name: 'Show network' })
          .selectOption({ label: 'Manage networks…' })
        await expect(
          page.getByLabel('Manage networks', { exact: true }),
        ).toBeVisible()
        await snap('networks', 'manage-networks', 'Manage networks in the dock')
      })

      await run('history', 'equipment-history', async () => {
        await fixes(
          request,
          [
            {
              kind: 'equipment',
              id: 'agg-12',
              details: { manufacturer: 'Cisco', serialNumber: 'FD-SN-4C-12' },
            },
          ],
          'Asset audit',
        )
        await home()
        await openEquipmentPage(page, 'AGG-12')
        await chooseMore(page, 'History')
        await expect(
          page.getByRole('complementary', { name: 'Equipment history' }),
        ).toBeVisible()
        await expect(page.getByTestId('history-fixes')).toBeVisible()
        await snap(
          'history',
          'equipment-history',
          'AGG-12 History after a direct fix',
        )
      })

      await run('states', 'inventory-no-match', async () => {
        await home()
        await page
          .getByRole('group', { name: 'View' })
          .getByRole('button', { name: 'Inventory', exact: true })
          .click()
        await expect(page.locator('[data-inventory-list]')).toBeVisible()
        await page.getByLabel('Filter for any field').fill('zzqqx')
        await expect(page.getByText('No records match.')).toBeVisible()
        await snap(
          'states',
          'inventory-no-match',
          'The Inventory with a search that matches nothing',
        )
      })

      await run('states', 'explore-no-match', async () => {
        await home()
        await openExplore(page)
        await page.getByLabel('Find equipment').fill('zzqqx')
        await expect(page.getByText('No equipment matches.')).toBeVisible()
        await snap(
          'states',
          'explore-no-match',
          'Explore with a search that matches nothing',
        )
      })

      await run('states', 'load-failed', async () => {
        const fail = (route: Route) =>
          route.fulfill({ status: 500, body: 'down' })
        await page.route('**/api/topology*', fail)
        try {
          await page.goto('/')
          await expect(
            page.getByText('Cannot load the workspace'),
          ).toBeVisible()
          await snap(
            'states',
            'load-failed',
            'The first load fails (500 on /api/topology)',
          )
        } finally {
          await page.unroute('**/api/topology*', fail)
        }
      })

      await run('states', 'refresh-failed', async () => {
        await home()
        await page
          .getByRole('combobox', { name: 'Show network' })
          .selectOption({ label: 'Manage networks…' })
        const drawer = page.getByLabel('Manage networks', { exact: true })
        await expect(drawer).toBeVisible()
        const fail = (route: Route) =>
          route.fulfill({ status: 500, body: 'down' })
        await page.route('**/api/topology*', fail)
        try {
          await drawer.getByRole('button', { name: 'Rename Network A' }).click()
          await drawer.getByLabel('Network name').fill('Network A2')
          await drawer.getByRole('button', { name: 'Save name' }).click()
          await expect(
            page.getByRole('status').filter({ hasText: 'Could not refresh.' }),
          ).toBeVisible()
          await snap(
            'states',
            'refresh-failed',
            'A refresh fails: the status line says so, with Retry',
          )
        } finally {
          await page.unroute('**/api/topology*', fail)
          await request.patch('/api/networks/net-a', {
            data: { name: 'Network A', color: '#2f6fdb' },
          })
        }
      })

      await run('states', 'loading', async () => {
        const hold = async (route: Route) => {
          await new Promise((r) => setTimeout(r, 4000))
          await route.continue().catch(() => {})
        }
        await page.route('**/api/topology*', hold)
        try {
          await page.goto('/', { waitUntil: 'domcontentloaded' })
          await expect(page.getByText('Loading infrastructure…')).toBeVisible()
          await snap(
            'states',
            'loading',
            'The first load while it runs (held 4 s)',
          )
        } finally {
          await page.unroute('**/api/topology*', hold)
        }
        await fitted(page)
      })
    })
