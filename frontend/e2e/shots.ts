// M5d 4c, the UI research: the shared helper of the `4c-*.screens.spec.ts`
// pictures. It sets the theme before the first paint and the size, saves
// e2e-shots/4c/<area>-<state>-<data>-<theme>-<width>.png and appends one line
// per picture to that area's own index (e2e-shots/4c/index-<area>.md, or
// index-<area>-he.md for the Hebrew-shaped data), so specs on parallel lanes
// never write the same file. A state that cannot be reached is a MISSING line,
// never a failing test. Delete e2e-shots/4c/ before a fresh run: the indexes
// are appended to.
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { expect, useAccountTheme, type Page } from './fixtures'

export const SIZES: readonly [number, number][] = [
  [1536, 864],
  [1280, 720],
]
export const THEMES = ['light', 'dark'] as const
export type Theme = (typeof THEMES)[number]
export type Data = 'acc' | 'he'

const DIR = 'e2e-shots/4c'

const indexFile = (area: string, data: Data) =>
  `${DIR}/index-${area}${data === 'he' ? '-he' : ''}.md`

function append(area: string, data: Data, line: string) {
  mkdirSync(DIR, { recursive: true })
  const file = indexFile(area, data)
  if (!existsSync(file))
    appendFileSync(
      file,
      `| file | area | state | data | theme | width | note |\n| --- | --- | --- | --- | --- | --- | --- |\n`,
    )
  appendFileSync(file, `${line}\n`)
}

/** The theme (before any script of the page runs) and the viewport. Call before the first goto. */
export async function prepare(
  page: Page,
  theme: Theme,
  size: readonly [number, number],
) {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem('nettop-theme', t)
    } catch {
      /* private window */
    }
  }, theme)
  // The account's theme is put over the browser's at load (M7).
  await useAccountTheme(page, theme)
  await page.setViewportSize({ width: size[0], height: size[1] })
}

/**
 * Saves one picture once the caller has waited for the screen's own ready
 * signal: checks the document carries the asked theme, lets a dialog or menu
 * finish opening (300 ms), saves, and writes its index line.
 */
export async function shot(
  page: Page,
  area: string,
  state: string,
  data: Data,
  theme: string,
  width: number,
  note: string,
) {
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
  await page.waitForTimeout(300)
  const file = `${area}-${state}-${data}-${theme}-${width}.png`
  await page.screenshot({ path: `${DIR}/${file}` })
  append(
    area,
    data,
    `| ${file} | ${area} | ${state} | ${data} | ${theme} | ${width} | ${note.replace(/\|/g, '/')} |`,
  )
}

const said = new Set<string>()

/** A state that could not be produced: one MISSING line in the area's index (once per worker). */
export function missing(
  area: string,
  state: string,
  why: string,
  data: Data = 'acc',
) {
  const key = `${area}|${state}|${data}`
  if (said.has(key)) return
  said.add(key)
  const reason = why
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .filter(Boolean)
    .slice(0, 2)
    .join(' ')
    .slice(0, 300)
    .replace(/\|/g, '/')
  append(area, data, `MISSING ${area}-${state}: ${reason}`)
}

/**
 * Runs one state; a failure becomes a MISSING line and the test goes on. The
 * page is left wherever the failure left it: the next state starts from its
 * own goto. Escape closes whatever the failed step left open.
 */
export async function attempt(
  page: Page,
  area: string,
  state: string,
  body: () => Promise<void>,
  data: Data = 'acc',
) {
  try {
    await body()
  } catch (e) {
    missing(area, state, e instanceof Error ? e.message : String(e), data)
    await page.keyboard.press('Escape').catch(() => {})
  }
}

/**
 * A short timeout for a click or a fill, so one broken path costs seconds, not
 * the whole test: `test.use({ actionTimeout: STEP })` in every 4c spec.
 */
export const STEP = 15_000
