import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { Plan } from '../../shared/types'
import DeleteDraft from './DeleteDraft'

const plan = {
  id: 'p1',
  name: [{ text: 'Rack swap' }],
  status: 'draft',
  revision: 'r1',
  baseRevision: 'b1',
  commands: [],
} as unknown as Plan
const refused = {
  ...plan,
  allowed: {
    edit: false,
    rebase: false,
    request: false,
    withdraw: false,
    sendBack: false,
    record: false,
    delete: false,
    takeOver: false,
    reasons: {
      delete: {
        code: 'draft_owner',
        message:
          'Pat Planner’s draft. Only Pat Planner or an Editor deletes it.',
      },
    },
  },
} as unknown as Plan

it('review minor 5: Delete draft follows allowed.delete, with the server’s sentence', () => {
  const on = renderToStaticMarkup(
    <DeleteDraft plan={plan} onDeleted={() => {}} as="icon" />,
  )
  expect(on).not.toContain('aria-disabled')
  const off = renderToStaticMarkup(
    <DeleteDraft plan={refused} onDeleted={() => {}} as="icon" />,
  )
  expect(off).toContain('aria-disabled="true"')
  expect(off).toContain(
    'title="Pat Planner’s draft. Only Pat Planner or an Editor deletes it."',
  )
  const menu = renderToStaticMarkup(
    <DeleteDraft plan={refused} onDeleted={() => {}} as="button" />,
  )
  expect(menu).toContain('disabled=""')
  expect(menu).toContain('Only Pat Planner or an Editor deletes it.')
})
