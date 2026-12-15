// M7 Task 5's review pictures: the sign-in page (and its notes), the
// new-password page, the open account menu and Change password…, in both
// themes at 1536×864 and 1280×720. Nothing is recorded; a state that does not
// open is a MISSING line. Run:
// `SHOTS=1 npm run test:e2e:remote -- e2e/account.screens.spec.ts`
import {
  E2E_PASSWORD,
  expect,
  openSignIn,
  restorePassword,
  test,
  type Page,
} from './fixtures'
import { fitted } from './helpers'
import { attempt, prepare, shot, SIZES, STEP, THEMES } from './shots'

test.skip(!process.env.SHOTS, 'review screenshots: set SHOTS=1')
test.use({ actionTimeout: STEP })

const AREA = 'account'

for (const theme of THEMES)
  for (const size of SIZES)
    test(`M7 account ${theme} ${size[0]}`, async ({
      page,
      browser,
      laneURL,
      request,
    }) => {
      test.setTimeout(240_000)
      const snap = (p: Page, state: string, note: string) =>
        shot(p, AREA, state, 'acc', theme, size[0], note)

      // A guest (Guest Viewer): the theme comes from this browser only.
      const out = await browser.newContext({
        baseURL: laneURL,
        viewport: { width: size[0], height: size[1] },
        storageState: { cookies: [], origins: [] },
      })
      const guest = await out.newPage()
      await guest.addInitScript((t) => {
        localStorage.setItem('nettop-theme', t)
      }, theme)
      await attempt(guest, AREA, 'guest-menu', async () => {
        await guest.goto('/')
        await fitted(guest)
        await guest.getByTestId('account-button').click()
        await expect(guest.getByTestId('account-menu')).toBeVisible()
        await snap(guest, 'guest-menu', 'the guest’s circle: Sign in…')
        await guest.keyboard.press('Escape')
      })
      await attempt(guest, AREA, 'sign-in', async () => {
        await openSignIn(guest)
        await snap(guest, 'sign-in', 'empty, focus in Username, Back')
      })
      await attempt(guest, AREA, 'sign-in-wrong', async () => {
        await guest.getByLabel('Username').fill('viewer.e2e')
        await guest.getByLabel('Password').fill('not the password at all')
        await guest.getByRole('button', { name: 'Sign in' }).click()
        await expect(guest.getByRole('alert')).toBeVisible()
        await snap(guest, 'sign-in-wrong', 'the server’s sentence')
      })
      const temporary = 'a temporary password from the Admin'
      // True from the reset until the lane's password is back.
      let reset = false
      await attempt(guest, AREA, 'new-password', async () => {
        const users = (await (await request.get('/api/users')).json()) as {
          id: string
          username: string
        }[]
        const viewer = users.find((u) => u.username === 'viewer.e2e')!
        await request.post(`/api/users/${viewer.id}/password`, {
          data: { password: temporary },
        })
        reset = true
        await guest.getByLabel('Password').fill(temporary)
        await guest.getByRole('button', { name: 'Sign in' }).click()
        const fresh = guest.getByTestId('new-password')
        await expect(fresh).toBeVisible()
        await snap(guest, 'new-password', 'after an Admin’s reset')
        // The lane's password again, for the other specs.
        await fresh.getByLabel('New password').fill(E2E_PASSWORD)
        await fresh.getByLabel('Repeat it').fill(E2E_PASSWORD)
        await fresh.getByRole('button', { name: 'Save and go on' }).click()
        await expect(guest.getByTestId('account-button')).toBeVisible()
        reset = false
      })
      // Whatever happened above, viewer.e2e signs in with the lane's password
      // again (only when needed: a wrong sign-in counts toward the lockout).
      if (reset) await restorePassword('viewer', temporary, laneURL)
      await attempt(guest, AREA, 'signed-out', async () => {
        await guest.getByTestId('account-button').click()
        await guest.getByRole('menuitem', { name: 'Sign out' }).click()
        await expect(guest.locator('.status-line')).toContainText(
          'You signed out.',
        )
        await snap(guest, 'signed-out', 'a guest again: You signed out.')
      })
      await out.close()

      // Signed in as the worker's Admin.
      await prepare(page, theme, size)
      await attempt(page, AREA, 'menu', async () => {
        await page.goto('/')
        await fitted(page)
        await page.getByTestId('account-button').click()
        await expect(page.getByTestId('account-menu')).toBeVisible()
        await snap(page, 'menu', 'the Admin’s account menu')
        await page.keyboard.press('Escape')
      })
      await attempt(page, AREA, 'change-password', async () => {
        await page.getByTestId('account-button').click()
        await page.getByRole('menuitem', { name: 'Change password…' }).click()
        await expect(
          page.getByRole('dialog', { name: 'Change password' }),
        ).toBeVisible()
        await snap(page, 'change-password', 'empty')
        await page.keyboard.press('Escape')
      })
      // The Users page itself, its dialogs and Audit: admin.screens.spec.ts (T8).
    })
