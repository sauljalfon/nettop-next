// M5d 4c, the UI research: plans on the acceptance data. Installed and the same
// screen in a draft (the amber edge); Changes; a long draft folded and with a
// find; a removal that cuts a way up; Delete draft…; a stale draft's card and
// its conflicts (`staleDraft`); Review before Record, filled; the recorded
// plan's row on Installed. Both themes, 1536×864 and 1280×720.
// This spec records (Review → Record, and `staleDraft`), in rooms of its own:
// the lane's Installed grows by those rooms, as in the *.recording specs. Every
// state makes its drafts just before it uses them, on the revision it finds.
// Run: `SHOTS=1 npm run test:e2e:remote -- e2e/4c-plans.screens.spec.ts`
import { expect, test } from './fixtures'
import { addActiveDevices, fitted, railButton } from './helpers'
import {
  addRoom,
  addSwitch,
  command,
  newPlan,
  staleDraft,
  unique,
} from './plan-api'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

const AREA = 'plans'

for (const theme of THEMES)
  for (const size of SIZES)
    test(`4c plans ${theme} ${size[0]}`, async ({ page, request }) => {
      test.setTimeout(300_000)
      await prepare(page, theme, size)
      const snap = (state: string, note: string) =>
        shot(page, AREA, state, 'acc', theme, size[0], note)
      const run = (state: string, body: () => Promise<void>) =>
        attempt(page, AREA, state, body)
      const drawer = page.getByRole('complementary', {
        name: 'Changes & plans',
      })
      const home = async (url = '/') => {
        await page.goto(url)
        await fitted(page)
      }
      const openChanges = async (id: string) => {
        await home(`/?plan=${id}`)
        if (!(await drawer.count())) await railButton(page, /^Changes/).click()
        await expect(page.getByTestId('draft-summary')).toBeVisible()
      }

      await run('installed', async () => {
        await home()
        await snap('installed', 'Installed: the tree, no plan')
      })

      let devicesPlan = ''
      await run('plan-tree', async () => {
        devicesPlan = await newPlan(request, unique('Devices'))
        await addActiveDevices(request, devicesPlan)
        await home(`/?plan=${devicesPlan}`)
        await expect(page.locator('footer.status-line')).toContainText('Plan')
        await snap(
          'plan-tree',
          'The same tree in a draft with the 2b devices: the amber edge',
        )
      })

      await run('changes', async () => {
        if (!devicesPlan) throw new Error('no draft (plan-tree failed)')
        await openChanges(devicesPlan)
        await snap('changes', 'Changes & plans on that draft')
      })

      let foldPlan = ''
      await run('changes-folded', async () => {
        const label = unique('Fold')
        foldPlan = await newPlan(request, label)
        for (let n = 1; n <= 30; n++)
          await command(request, foldPlan, {
            type: 'add_site',
            site: { name: `${label} S${String(n).padStart(2, '0')}` },
          })
        await command(request, foldPlan, {
          type: 'add_site',
          site: { name: `אולם-מזרחי-בניין-המעבדות-הישן-קומה-שנייה ${label}` },
        })
        await openChanges(foldPlan)
        await expect(page.getByTestId('fold-all')).toHaveText('Unfold all')
        await snap(
          'changes-folded',
          'A draft with 31 sites: the group starts folded',
        )
      })

      await run('changes-find', async () => {
        if (!foldPlan) throw new Error('no draft (changes-folded failed)')
        const find = page.getByRole('searchbox', {
          name: 'Find in the changes',
        })
        await find.fill('מזרח')
        await expect(page.getByTestId('change-line')).toHaveCount(1)
        await snap(
          'changes-find',
          'The find box with a Hebrew word: its group opens',
        )
      })

      await run('removal-cuts-way-up', async () => {
        const id = await newPlan(request, unique('Cut'))
        await command(request, id, {
          type: 'delete_equipment',
          target: { id: 'panel-dr' },
        })
        await openChanges(id)
        await expect(page.getByTestId('lost-way-up')).toBeVisible()
        await snap(
          'removal-cuts-way-up',
          'Removing PANEL-DR: EDGE-22 loses its only way up',
        )
      })

      await run('delete-draft', async () => {
        const id = await newPlan(request, unique('Throwaway'))
        await command(request, id, {
          type: 'add_site',
          site: { name: unique('Site') },
        })
        await openChanges(id)
        await page.getByRole('button', { name: 'Delete draft…' }).click()
        await expect(
          page.getByRole('group', { name: 'Delete draft' }),
        ).toBeVisible()
        await snap('delete-draft', 'Delete draft… asks first')
        await page.keyboard.press('Escape')
      })

      let stale = ''
      await run('stale-card', async () => {
        stale = await staleDraft(request)
        await page.goto(`/?plan=${stale}`)
        await expect(page.getByTestId('stale-card')).toBeVisible()
        await snap(
          'stale-card',
          'A stale draft: the card that replaces the map',
        )
      })

      await run('stale-conflicts', async () => {
        if (!stale) throw new Error('no stale draft (stale-card failed)')
        const card = page.getByTestId('stale-card')
        if (!(await card.count())) await page.goto(`/?plan=${stale}`)
        await card.getByRole('button', { name: 'Open Changes' }).click()
        await expect(page.getByTestId('stale-banner')).toBeVisible()
        await expect(page.getByTestId('conflict')).toHaveCount(1)
        await snap(
          'stale-conflicts',
          'Its banner and the one conflict, with Drop and Update draft',
        )
      })

      const review = page.getByTestId('review-step')
      let recordName = ''
      await run('review', async () => {
        const label = unique('Rec')
        recordName = `Record ${label}`
        const id = await newPlan(request, recordName)
        const room = await addRoom(request, id, label)
        const a = await addSwitch(request, id, room.rackId, `SW-A ${label}`, 1)
        const b = await addSwitch(request, id, room.rackId, `SW-B ${label}`, 2)
        await command(request, id, {
          type: 'add_cable',
          cable: { a: `${a}:p1`, b: `${b}:p1` },
        })
        await openChanges(id)
        await page.getByRole('button', { name: 'Record as installed…' }).click()
        await expect(page.getByTestId('review-check')).toContainText(
          'No problems found.',
        )
        await snap(
          'review',
          'Review before Record: the check, the list, empty fields',
        )
      })

      await run('review-filled', async () => {
        await expect(review).toBeVisible()
        await review
          .getByLabel(/^Note/)
          .fill('Installed the room and patched the two switches')
        await review.getByLabel(/^Recorded by/).fill('Dana Cohen')
        const record = review.getByRole('button', {
          name: /^Record \d+ change/,
        })
        await expect(record).toBeEnabled()
        await snap('review-filled', 'Review filled: Record is on')
      })

      await run('recorded-toast', async () => {
        await review.getByRole('button', { name: /^Record \d+ change/ }).click()
        await expect(
          page.getByRole('button', { name: 'Installed', exact: true }),
        ).toHaveAttribute('aria-pressed', 'true')
        await expect(
          page.getByRole('status').filter({ hasText: 'Recorded' }),
        ).toBeVisible()
        await snap('recorded-toast', 'Recorded: back on Installed, the toast')
      })

      await run('recorded-row', async () => {
        if (!recordName) throw new Error('nothing recorded (review failed)')
        await home()
        if (!(await drawer.count())) await railButton(page, /^Changes/).click()
        const row = page
          .getByTestId('recorded-row')
          .filter({ hasText: recordName })
        await expect(row).toBeVisible()
        await row.getByRole('button', { name: /^Show \d+ change/ }).click()
        await expect(row.getByTestId('recorded-changes')).toBeVisible()
        await snap(
          'recorded-row',
          'The recorded plan on Installed, its changes shown',
        )
      })
    })
