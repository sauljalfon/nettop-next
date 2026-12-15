// M7 Task 8's review pictures: Users, its Add user, Reset password and
// Deactivate dialogs, Audit, and an equipment's History naming the user, in
// both themes at 1536×864 and 1280×720. Nothing is added or deactivated (each
// dialog is closed with Escape); the one direct fix (EDGE-17's serial, for the
// History) is put back at the end. A state that does not open is a MISSING
// line. Run: `SHOTS=1 npm run test:e2e:remote -- e2e/admin.screens.spec.ts`
import { expect, test, type Page } from './fixtures'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

const AREA = 'admin'

const viewerRow = (page: Page) =>
  page.locator('[data-testid="user-row"][data-username="viewer.e2e"]')

for (const theme of THEMES)
  for (const size of SIZES)
    test(`M7 admin ${theme} ${size[0]}`, async ({ page, request }) => {
      test.setTimeout(240_000)
      const snap = (state: string, note: string) =>
        shot(page, AREA, state, 'acc', theme, size[0], note)
      await prepare(page, theme, size)

      await attempt(page, AREA, 'users', async () => {
        await page.goto('/?view=users')
        await expect(page.getByTestId('users-table')).toBeVisible()
        await snap('users', 'the users, the Admins’ card and the foot')
      })
      await attempt(page, AREA, 'add-user', async () => {
        await page
          .getByTestId('users-page')
          .getByRole('button', { name: 'Add user' })
          .click()
        await expect(
          page.getByRole('dialog', { name: 'Add user' }),
        ).toBeVisible()
        await snap('add-user', 'empty, Viewer chosen')
        await page.keyboard.press('Escape')
      })
      await attempt(page, AREA, 'reset-password', async () => {
        await viewerRow(page)
          .getByRole('button', { name: 'Reset password…' })
          .click()
        await expect(page.getByTestId('reset-password')).toBeVisible()
        await snap('reset-password', 'Val Viewer')
        await page.keyboard.press('Escape')
      })
      await attempt(page, AREA, 'deactivate', async () => {
        await viewerRow(page)
          .getByRole('button', { name: 'Deactivate…' })
          .click()
        await expect(page.getByTestId('deactivate-user')).toBeVisible()
        await snap('deactivate', 'Val Viewer')
        await page.keyboard.press('Escape')
      })

      const installed = await (
        await request.get('/api/topology?context=installed')
      ).json()
      const before: string =
        installed.equipment.find((e: { id: string }) => e.id === 'edge-17')
          ?.serialNumber ?? ''
      await request.patch('/api/installed/equipment/edge-17', {
        data: { details: { serialNumber: 'FOC-SHOTS-1' } },
      })
      try {
        await attempt(page, AREA, 'audit', async () => {
          await page.goto('/?view=audit')
          await expect(page.getByTestId('audit-table')).toBeVisible()
          await snap('audit', 'every kind, all time')
        })
        await attempt(page, AREA, 'history', async () => {
          await page
            .getByTestId('audit-row')
            .first()
            .getByRole('button', { name: 'EDGE-17' })
            .click()
          await expect(
            page.getByRole('complementary', { name: 'Equipment history' }),
          ).toBeVisible()
          await snap('history', 'EDGE-17 History: Ada Admin on the fix')
        })
      } finally {
        await request.patch('/api/installed/equipment/edge-17', {
          data: { details: { serialNumber: before } },
        })
      }
    })
