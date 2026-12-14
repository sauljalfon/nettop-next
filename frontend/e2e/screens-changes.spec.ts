// M5d part 4b, Task 7: folding, find, and who loses its way up, in Changes.
// These specs only edit drafts of their own (nothing is recorded), so they run
// in any lane; the acceptance fixture is read, never changed.
import { expect, test, type Page } from './fixtures'
import { command, newPlan, unique } from './plan-api'

const drawer = (page: Page) =>
  page.getByRole('complementary', { name: 'Changes & plans' })

async function openChanges(page: Page, id: string) {
  await page.goto(`/?plan=${id}`)
  if (!(await drawer(page).count()))
    await page.getByRole('button', { name: /^Changes/ }).click()
  await expect(page.getByTestId('draft-summary')).toBeVisible()
}

test('SCR-23 a draft that removes PANEL-DR says where it was, and that EDGE-22 loses its only way up', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Cut'))
  await command(request, id, {
    type: 'delete_equipment',
    target: { id: 'panel-dr' },
  })
  await openChanges(page, id)
  const line = page.getByTestId('change-line').filter({ hasText: 'PANEL-DR' })
  await expect(line.locator('.what')).toHaveText(
    'PANEL-DR · Rack DR01 · U11, with 2 cables',
  )
  // The sentence sits under its line, in the demo's words.
  const cut = page
    .locator('.chg-item', { has: line })
    .getByTestId('lost-way-up')
  await expect(cut).toHaveText(
    'This cuts 1 circuit. EDGE-22 loses its only way up.',
  )
  await expect(cut.locator('bdi', { hasText: 'EDGE-22' })).toBeVisible()
  await expect(cut.getByRole('button', { name: 'Show all' })).toHaveCount(0)
})

test('SCR-24 a long group starts folded, the find box finds a Hebrew name and opens its group, Fold all folds again', async ({
  page,
  request,
}) => {
  const label = unique('Fold')
  const id = await newPlan(request, label)
  for (let n = 1; n <= 30; n++)
    await command(request, id, {
      type: 'add_site',
      site: { name: `${label} S${String(n).padStart(2, '0')}` },
    })
  const hebrew = `אולם-מזרחי ${label}`
  await command(request, id, { type: 'add_site', site: { name: hebrew } })
  await openChanges(page, id)

  const group = page
    .getByTestId('change-group')
    .filter({ hasText: /^Containers added · (\d+ of )?31/ })
  const fold = group.getByRole('button', { name: /^Containers added/ })
  // 31 lines: more than 20, so the group starts folded.
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await expect(group.getByTestId('change-line')).toHaveCount(0)
  await expect(page.getByTestId('fold-all')).toHaveText('Unfold all')

  // Above 30 lines the find box is there; it finds by name and opens the group.
  const find = page.getByRole('searchbox', { name: 'Find in the changes' })
  await find.fill('מזרח')
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(group.getByTestId('change-line')).toHaveCount(1)
  await expect(fold).toHaveText('Containers added · 1 of 31')
  await expect(
    group.getByTestId('change-line').locator('bdi', { hasText: hebrew }),
  ).toBeVisible()
  await find.fill('')
  await expect(group.getByTestId('change-line')).toHaveCount(0)

  await page.getByTestId('fold-all').click()
  await expect(group.getByTestId('change-line')).toHaveCount(31)
  await expect(page.getByTestId('fold-all')).toHaveText('Fold all')
  await fold.click()
  await expect(group.getByTestId('change-line')).toHaveCount(0)
})
