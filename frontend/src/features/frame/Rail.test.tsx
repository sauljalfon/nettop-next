import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Rail from './Rail'

const rail = (planned: boolean, addWhy?: string) =>
  renderToStaticMarkup(
    <Rail planned={planned} addWhy={addWhy} changes={0} onChoose={() => {}} />,
  )
const addButton = (html: string) =>
  html.match(/<button[^>]*aria-label="Add"[^>]*>.*?<\/button>/)?.[0] ?? ''

describe('Rail: Add by role (M7 T6)', () => {
  it('a Viewer’s Add is off, with the lock and the reason, also in a plan', () => {
    const why = 'Viewers can look and trace; ask an Admin for Planner access.'
    const add = addButton(rail(true, why))
    expect(add).toContain('aria-disabled="true"')
    expect(add).toContain(`title="${why}"`)
    expect(add).toContain('rail-lock')
  })
  it('a Planner outside a plan: off without the lock', () => {
    const add = addButton(rail(false))
    expect(add).toContain('aria-disabled="true"')
    expect(add).toContain(
      'title="Installed is read-only. Changes are made in a draft."',
    )
    expect(add).not.toContain('rail-lock')
  })
  it('a Planner in a plan: on', () => {
    const add = addButton(rail(true))
    expect(add).not.toContain('aria-disabled')
    expect(add).not.toContain('rail-lock')
  })
})
