import type { Ability, Plan, Session } from '../../shared/types'
import { allowedOf } from '../approval/allowed'
import { en } from './strings'

/**
 * What a control needs (the role matrix, D60): `plan` changes a draft, `fix`
 * a direct fix, `rebase` is Update draft, `layout` saves the site screen's positions (answer 5a),
 * `record` records a plan; the Admin's four are by route group.
 */
export type Need =
  | 'plan'
  | 'fix'
  | 'rebase'
  | 'layout'
  | 'record'
  | 'users'
  | 'audit'
  | 'networks'
  | 'models'

export const NEEDS: readonly Need[] = [
  'plan',
  'fix',
  'rebase',
  'layout',
  'record',
  'users',
  'audit',
  'networks',
  'models',
]

const ABILITY: Record<Need, Ability> = {
  plan: 'plan',
  fix: 'fix',
  rebase: 'plan',
  layout: 'plan',
  record: 'record',
  users: 'admin',
  audit: 'admin',
  networks: 'admin',
  models: 'admin',
}

const ROLE_WHY: Record<Need, string> = {
  plan: en.why.planner,
  fix: en.why.planner,
  rebase: en.why.planner,
  layout: en.why.planner,
  record: en.why.editor,
  users: en.why.users,
  audit: en.why.audit,
  networks: en.why.networks,
  models: en.why.models,
}

/**
 * Why this account cannot do `need` (with `plan`, on that plan), or undefined
 * when it can. Read from the server only: the session's `can`, then the plan's
 * `allowed` and its sentence. The role comes first, so a Viewer always reads
 * the role's sentence. The server still refuses on its own; this only says why
 * a control is off. A guest (`'guest'`: no session, the server lets guests
 * read) reads "Sign in to change this." for every need.
 */
export function whyNot(
  session: Session | 'guest' | undefined,
  need: Need,
  plan?: Plan,
): string | undefined {
  // Guest Viewer: signing in is what would help, whatever the need.
  if (session === 'guest') return en.guest.why
  if (!session?.can.includes(ABILITY[need])) return ROLE_WHY[need]
  if (plan?.status !== 'draft') return undefined
  // A draft without the server's `allowed` is closed (final review M4).
  const allowed = allowedOf(plan)
  if (need === 'plan' && !allowed.edit)
    return allowed.reasons.edit?.message || en.why.locked
  if (need === 'rebase' && !allowed.rebase)
    return allowed.reasons.rebase?.message || en.why.locked
  if (need === 'record' && !allowed.record)
    return allowed.reasons.record?.message || en.why.locked
  return undefined
}
