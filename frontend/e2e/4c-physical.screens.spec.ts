// M5d 4c, the UI research: Physical on the acceptance data. Sites, a site, a
// node, a short (12U) and a tall (42U, added in a draft) rack, a unit chosen at
// the rack level; the equipment pages of a switch (a port chosen, Edit details,
// the ⋯ menu), an HDF in Pairs, Pigtails and Rear, a panel, a router, a server
// and a half-unit pair (the 2b devices in a draft); patching one at a time and
// range with a port chosen and the far-end picker; the Add library and add box;
// Move and Duplicate. Both themes, 1536×864 and 1280×720. Only drafts are
// edited; nothing is recorded.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/4c-physical.screens.spec.ts`
import { expect, test } from './fixtures'
import {
  addActiveDevices,
  chooseMore,
  fitted,
  openNodeRacks,
  openRackInPhysical,
} from './helpers'
import { BUILDING_A_RACK, addBox, openLibrary, pickAndOpenBox } from './add-box'
import {
  farJack,
  openPatching,
  patching,
  toHalf,
  useRange,
} from './patching-helpers'
import { addSwitch, command, freeUnit, newPlan, unique } from './plan-api'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

const AREA = 'physical'

for (const theme of THEMES)
  for (const size of SIZES)
    test(`4c physical ${theme} ${size[0]}`, async ({ page, request }) => {
      test.setTimeout(300_000)
      await prepare(page, theme, size)
      const snap = (state: string, note: string) =>
        shot(page, AREA, state, 'acc', theme, size[0], note)
      const run = (state: string, body: () => Promise<void>) =>
        attempt(page, AREA, state, body)
      const level = page.locator('[data-physical-level]')
      const bar = page.getByTestId('equipment-bar')
      const home = async (url = '/') => {
        await page.goto(url)
        await fitted(page)
      }
      /** An equipment page from its rack: open the rack, double-click the block. */
      const equipmentPage = async (
        url: string,
        where: [string, string, string],
        id: string,
        name: string,
      ) => {
        await home(url)
        await openRackInPhysical(page, ...where)
        await page.locator(`.rack-block[data-equipment-id="${id}"]`).dblclick()
        await expect(bar).toContainText(name)
        await expect(level).toHaveAttribute('data-physical-level', 'equipment')
      }
      const A03: [string, string, string] = [
        'Main Campus',
        'Building A',
        'Rack A03',
      ]

      await run('sites', async () => {
        await home()
        await page
          .getByRole('button', { name: 'Physical', exact: true })
          .click()
        await expect(level).toHaveAttribute('data-physical-level', 'sites')
        await snap('sites', 'Sites: the two site cards')
      })

      await run('site', async () => {
        await page
          .getByRole('button', { name: 'Open Main Campus', exact: true })
          .click()
        await expect(level).toHaveAttribute('data-physical-level', 'site')
        await snap('site', 'Main Campus: node cards and cable counts')
      })

      await run('node', async () => {
        await openNodeRacks(page, 'Building A')
        await expect(level).toHaveAttribute('data-physical-level', 'node')
        await expect(page.getByTestId('rack-preview').first()).toBeVisible()
        await snap('node', 'Building A: its mini racks')
      })

      await run('rack-short', async () => {
        await page
          .getByRole('button', { name: 'Open Rack A03', exact: true })
          .click({ position: { x: 2, y: 2 } })
        await expect(level).toHaveAttribute('data-physical-level', 'rack')
        await snap('rack-short', 'Rack A03, 12U, nothing chosen')
      })

      await run('rack-unit-chosen', async () => {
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
        await snap(
          'rack-unit-chosen',
          'EDGE-17 chosen at the rack level, a cabled jack',
        )
      })

      await run('rack-tall', async () => {
        const plan = await newPlan(request, unique('Tall rack'))
        const rack = (
          await command(request, plan, {
            type: 'add_rack',
            rack: { nodeId: 'node-building-a', name: 'Rack A04', units: 42 },
          })
        ).racks.at(-1).id as string
        await addSwitch(request, plan, rack, 'EDGE-40', 40, 48)
        await addSwitch(request, plan, rack, 'EDGE-39', 39, 48)
        await command(request, plan, {
          type: 'add_equipment',
          equipment: {
            name: 'PANEL-40',
            kind: 'panel',
            role: 'passive',
            rackId: rack,
            unit: 41,
            height: 1,
            portCount: 24,
          },
        })
        await command(request, plan, {
          type: 'add_hdf',
          hdf: { name: 'HDF-40', rackId: rack, unit: 30, height: 3, rows: 4 },
        })
        await home(`/?plan=${plan}`)
        await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A04')
        await expect(level).toHaveAttribute('data-physical-level', 'rack')
        await snap(
          'rack-tall',
          'A 42U rack in a draft: two switches, a panel, an HDF',
        )
      })

      await run('switch-page', async () => {
        await equipmentPage('/', A03, 'edge-17', 'EDGE-17')
        await snap('switch-page', 'EDGE-17 page, Installed, nothing chosen')
      })

      await run('switch-port', async () => {
        await page.locator('[data-endpoint-id="edge-17:p1"]').click()
        await expect(page.locator('.physical-explorer')).toHaveAttribute(
          'data-selected-endpoint',
          'edge-17:p1',
        )
        await snap('switch-port', 'EDGE-17 Port 1 chosen: the path card')
      })

      await run('switch-more-menu', async () => {
        await page.getByRole('button', { name: 'More actions' }).click()
        await expect(page.getByRole('menu')).toBeVisible()
        await snap('switch-more-menu', 'The ⋯ menu on Installed')
        await page.keyboard.press('Escape')
      })

      await run('switch-edit-details', async () => {
        await page
          .getByTestId('equipment-details')
          .getByRole('button', { name: 'Edit details' })
          .click()
        await expect(page.getByTestId('details-form')).toBeVisible()
        await snap('switch-edit-details', 'Edit details (a direct fix) form')
        await page.keyboard.press('Escape')
      })

      const SM01: [string, string, string] = [
        'Main Campus',
        'North Sub-main',
        'Rack SM01',
      ]
      const numbers = page.getByRole('group', { name: 'Numbers' })
      await run('hdf-pairs', async () => {
        await equipmentPage('/', SM01, 'hdf-01', 'HDF-01')
        await expect(
          numbers.getByRole('button', { name: 'Pairs' }),
        ).toHaveAttribute('aria-pressed', 'true')
        await snap('hdf-pairs', 'HDF-01 (96 positions), front, Pairs')
      })

      await run('hdf-pigtails', async () => {
        await numbers.getByRole('button', { name: 'Pigtails' }).click()
        await expect(
          numbers.getByRole('button', { name: 'Pigtails' }),
        ).toHaveAttribute('aria-pressed', 'true')
        await snap('hdf-pigtails', 'HDF-01, front, Pigtails')
      })

      await run('hdf-rear-position', async () => {
        await page.getByRole('button', { name: 'Rear', exact: true }).click()
        await page.locator('[data-endpoint-id="hdf-01:sp-3C:5:r"]').click()
        await expect(page.locator('.physical-explorer')).toHaveAttribute(
          'data-selected-endpoint',
          'hdf-01:sp-3C:5:r',
        )
        await snap('hdf-rear-position', 'HDF-01 rear, 3C/5 chosen: its circuit')
      })

      await run('panel-page', async () => {
        await equipmentPage('/', A03, 'panel-a', 'PANEL-A')
        await snap('panel-page', 'PANEL-A page, front')
      })

      // The 2b devices in a draft: a router, a firewall, servers, a half-unit pair.
      let devices: Awaited<ReturnType<typeof addActiveDevices>> | undefined
      let devicesPlan = ''
      await run('rack-halves', async () => {
        devicesPlan = await newPlan(request, unique('Devices'))
        devices = await addActiveDevices(request, devicesPlan)
        await home(`/?plan=${devicesPlan}`)
        await openRackInPhysical(page, ...A03)
        await expect(level).toHaveAttribute('data-physical-level', 'rack')
        await snap(
          'rack-halves',
          'Rack A03 in a draft: router, firewall, servers, two halves of U5',
        )
      })

      const devicePage = (
        state: string,
        key: 'router' | 'srv02' | 'srv01',
        name: string,
        note: string,
      ) =>
        run(state, async () => {
          if (!devices) throw new Error('no 2b devices (rack-halves failed)')
          await equipmentPage(`/?plan=${devicesPlan}`, A03, devices[key], name)
          await snap(state, note)
        })
      await devicePage(
        'router-page',
        'router',
        'RTR-01',
        'RTR-01, a router on Networks A and B',
      )
      await devicePage(
        'server-page',
        'srv02',
        'SRV-02',
        'SRV-02, a full-width server',
      )
      await devicePage(
        'half-unit-page',
        'srv01',
        'SRV-01',
        'SRV-01 on the left half of U5, WLC-01 beside it',
      )

      await run('patching-one', async () => {
        await openPatching(page, request, {
          equipment: 'edge-17',
          endpoint: 'edge-17:p4',
          mode: 'one',
        })
        await snap(
          'patching-one',
          'Patching one at a time from EDGE-17 Port 4, far end PANEL-A',
        )
      })

      await run('patching-far-picker', async () => {
        await expect(patching(page)).toBeVisible()
        await toHalf(page)
          .getByRole('button', { name: 'Change far end' })
          .click()
        await expect(
          toHalf(page).getByRole('group', { name: 'Far end' }),
        ).toBeVisible()
        await snap(
          'patching-far-picker',
          'The far-end picker (Site › Node › Rack › Equipment) open',
        )
      })

      await run('patching-range', async () => {
        await openPatching(page, request, {
          equipment: 'edge-17',
          endpoint: 'edge-17:p4',
          mode: 'range',
        })
        await useRange(page, 6)
        // The far start makes the pairs: dashed preview rows at the top of Made here.
        await farJack(page, 'panel-a:4:f').click()
        await expect(patching(page).getByTestId('range-pairs')).toBeVisible()
        await snap(
          'patching-range',
          'Patching a range of 6 from EDGE-17 Port 4',
        )
      })

      let addPlan = ''
      await run('add-library', async () => {
        addPlan = await newPlan(request, unique('Add'))
        await home(`/?plan=${addPlan}`)
        await openRackInPhysical(page, ...A03)
        await openLibrary(page)
        await snap('add-library', 'Add in a plan beside Rack A03: the library')
      })

      await run('add-box', async () => {
        if (!addPlan) throw new Error('no plan (add-library failed)')
        const unit = await freeUnit(request, 'rack-a03')
        await pickAndOpenBox(page, 'Patch panel', BUILDING_A_RACK, unit)
        await expect(addBox(page)).toBeVisible()
        await snap('add-box', `The add box at U${unit} for a patch panel`)
        await page.keyboard.press('Escape')
      })

      let movePlan = ''
      let moved = ''
      await run('move', async () => {
        movePlan = await newPlan(request, unique('Move'))
        moved = await addSwitch(
          request,
          movePlan,
          'rack-a03',
          'EDGE-19',
          await freeUnit(request, 'rack-a03'),
          24,
        )
        await equipmentPage(`/?plan=${movePlan}`, A03, moved, 'EDGE-19')
        await chooseMore(page, 'Move to another rack…')
        await expect(page.getByTestId('move-equipment')).toBeVisible()
        await snap('move', 'Move to another rack… on EDGE-19 in a draft')
        await page.keyboard.press('Escape')
      })

      await run('duplicate', async () => {
        if (!moved) throw new Error('no EDGE-19 (move failed)')
        await equipmentPage(`/?plan=${movePlan}`, A03, moved, 'EDGE-19')
        await chooseMore(page, 'Duplicate…')
        const dup = page.getByRole('group', { name: 'Duplicate', exact: true })
        await expect(dup).toBeVisible()
        await dup.getByLabel('Count').fill('2')
        await expect(dup.getByTestId('copy-preview').locator('li')).toHaveCount(
          2,
        )
        await snap('duplicate', 'Duplicate… ×2 of EDGE-19: the preview')
        await page.keyboard.press('Escape')
      })
    })
