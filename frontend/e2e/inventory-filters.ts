import { expect, type Page } from './fixtures'

/** A pill of a filtered column: "Site: Main Campus", "Site: Main Campus +1". */
export const filterPill = (page: Page, label: string) =>
  page.getByRole('button', { name: new RegExp(`^${label}: `) })

/** + Filter, before the column has a value. */
export const addFilter = (page: Page) =>
  page.getByRole('button', { name: 'Filter', exact: true })

/**
 * Opens a column's picker: its pill when the column is filtered, else + Filter
 * and the column. Returns the picker.
 */
export async function openFilter(page: Page, label: string) {
  const pill = filterPill(page, label)
  if (await pill.count()) await pill.click()
  else {
    await addFilter(page).click()
    await page
      .getByRole('menu', { name: 'Add a filter' })
      .getByRole('menuitem', { name: label, exact: true })
      .click()
  }
  const picker = page.getByRole('dialog', { name: `Filter ${label}` })
  await expect(picker).toBeVisible()
  return picker
}

/** Keeps only this value of the column (its picker's Only). */
export async function pickOnly(page: Page, label: string, value: string) {
  const picker = await openFilter(page, label)
  await picker
    .getByRole('button', { name: `Only ${value}`, exact: true })
    .click()
  await expect(picker).toHaveCount(0)
}
