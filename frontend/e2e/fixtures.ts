import {
  test as base,
  expect,
  request as apiRequest,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test'

export * from '@playwright/test'

/** The four users cmd/testserver creates in every lane, one per role. */
export type E2ERole = 'admin' | 'editor' | 'planner' | 'viewer'

/** Their one fictional password (cmd/testserver's testPassword). */
export const E2E_PASSWORD = 'net-top e2e password'

/**
 * The header every API call of the app carries. The browser context never
 * gets it from Playwright (so a call the app makes without it fails a spec);
 * a spec's own `page.request` change must send it.
 */
export const APP_HEADERS = { 'X-Net-Top': '1' }

type StorageState = Awaited<ReturnType<APIRequestContext['storageState']>>

/**
 * A signed-in API context of `role` on the lane, with the app's header.
 *
 * It starts with an empty `storageState` on purpose: inside a test or hook,
 * Playwright fills every option a new request context leaves out from the
 * test's `use` options, and `storageState` there is the worker's admin
 * session. Signing in with that cookie would end it (one cookie, one
 * session), and every later page of the worker would be signed out.
 */
export async function apiAs(
  role: E2ERole,
  laneURL: string,
): Promise<APIRequestContext> {
  const context = await apiRequest.newContext({
    baseURL: laneURL,
    extraHTTPHeaders: APP_HEADERS,
    storageState: { cookies: [], origins: [] },
  })
  const response = await context.post('/api/session', {
    data: { username: `${role}.e2e`, password: E2E_PASSWORD },
  })
  expect(response.status(), await response.text()).toBe(200)
  return context
}

/**
 * The theme saved to the account of `page`'s session (M7: Settings follow the
 * account, and the app puts the account's theme over the browser's at load).
 * A screenshot spec that wants a theme sets it here, before its first goto.
 */
export async function useAccountTheme(
  page: Page,
  theme: 'light' | 'dark' | 'auto',
): Promise<void> {
  const response = await page.request.put('/api/session/settings', {
    headers: APP_HEADERS,
    data: { theme },
  })
  expect(response.status(), await response.text()).toBe(200)
}

/**
 * Puts `role`'s password back to the lane's after a spec reset it to
 * `temporary` (in a `finally`, so a failed spec never leaves the account
 * locked out for the rest of the lane). Nothing to do when it is back already.
 */
export async function restorePassword(
  role: E2ERole,
  temporary: string,
  laneURL: string,
): Promise<void> {
  const context = await apiRequest.newContext({
    baseURL: laneURL,
    extraHTTPHeaders: APP_HEADERS,
    storageState: { cookies: [], origins: [] },
  })
  try {
    const signIn = await context.post('/api/session', {
      data: { username: `${role}.e2e`, password: temporary },
    })
    if (signIn.status() !== 200) return
    const change = await context.put('/api/session/password', {
      data: { password: E2E_PASSWORD },
    })
    expect(change.status(), await change.text()).toBe(204)
  } finally {
    await context.dispose()
  }
}

/**
 * A page in a new browser context with no session: a guest (Guest Viewer;
 * cmd/testserver runs with guests on), who reads as a Viewer.
 */
export async function guestPage(
  browser: Browser,
  laneURL: string,
  viewport: { width: number; height: number } | null,
): Promise<Page> {
  const context = await browser.newContext({
    baseURL: laneURL,
    viewport,
    storageState: { cookies: [], origins: [] },
  })
  return context.newPage()
}

/** A guest's account circle → Sign in…: the sign-in page, in the frame's place. */
export async function openSignIn(page: Page): Promise<Locator> {
  await page.getByTestId('account-button').click()
  await page.getByRole('menuitem', { name: 'Sign in…' }).click()
  const form = page.getByTestId('sign-in')
  await expect(form).toBeVisible()
  return form
}

/** The session cookie of a fresh sign-in as `role`, for a browser context. */
async function signedInState(
  role: E2ERole,
  laneURL: string,
): Promise<StorageState> {
  const context = await apiAs(role, laneURL)
  const state = await context.storageState()
  await context.dispose()
  return state
}

/**
 * The specs' `test`: every worker talks to its own lane (playwright.config.ts),
 * so the configured base URL's port is moved up by the worker's index. `laneURL`
 * is worker-scoped, for `beforeAll` / `afterAll` that make their own request
 * context (through `apiAs`).
 *
 * Each worker signs in once as `admin.e2e`: the browser context starts with
 * that session (`storageState`), and the test's `request` is an API context on
 * the same session with the app's `X-Net-Top` header. `pageAs(role)` opens a
 * page in a new browser context signed in as another role.
 *
 * Settings live in the account (M7), and every test of a worker shares
 * `admin.e2e`: before each test its settings go back to what a fresh browser
 * had (`freshSettings`: Auto, Pairs), so a choice made in one test never
 * reaches the next. A spec that never signs `admin.e2e` out keeps the worker's
 * session: sign out only in a `pageAs` page.
 */
export const test = base.extend<
  {
    pageAs: (role: E2ERole) => Promise<Page>
    freshSettings: void
  },
  { laneURL: string; adminState: StorageState }
>({
  laneURL: [
    async ({}, use, workerInfo) => {
      const url = new URL(workerInfo.project.use.baseURL!)
      url.port = String(Number(url.port) + workerInfo.parallelIndex)
      await use(url.origin)
    },
    { scope: 'worker' },
  ],
  adminState: [
    async ({ laneURL }, use) => use(await signedInState('admin', laneURL)),
    { scope: 'worker' },
  ],
  baseURL: async ({ laneURL }, use) => use(laneURL),
  storageState: async ({ adminState }, use) => use(adminState),
  request: async ({ laneURL, adminState }, use) => {
    const context = await apiRequest.newContext({
      baseURL: laneURL,
      storageState: adminState,
      extraHTTPHeaders: APP_HEADERS,
    })
    await use(context)
    await context.dispose()
  },
  freshSettings: [
    async ({ request }, use) => {
      const response = await request.put('/api/session/settings', {
        data: { theme: 'auto', numbering: 'pairs' },
      })
      expect(response.status(), await response.text()).toBe(200)
      await use()
    },
    { auto: true },
  ],
  pageAs: async ({ browser, laneURL, viewport }, use) => {
    const contexts: BrowserContext[] = []
    await use(async (role) => {
      const context = await browser.newContext({
        baseURL: laneURL,
        viewport,
        storageState: await signedInState(role, laneURL),
      })
      contexts.push(context)
      return context.newPage()
    })
    for (const context of contexts) await context.close()
  },
})
