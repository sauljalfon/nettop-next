import type { TextPiece } from '../../shared/textPieces'
import type { Ability, Plan, PlanAllowed, UserRef } from '../../shared/types'
import { shortWhen } from '../audit/when'
import { allowedOf } from './allowed'
import { changeCount } from '../planning/changeCount'
import { draftsOf } from '../planning/changes'
import {
  changesText,
  draftState,
  en,
  ownersDraft,
  sentBackTitle,
  status,
  takeOverBody,
  takeOverTitle,
  waitingTitle,
} from './strings'

/** The banner over a draft's changes: waiting for approval, or sent back. */
export type Banner =
  | {
      kind: 'waiting'
      title: TextPiece[]
      when?: string
      note?: string
      /** Only the owner withdraws. */
      withdraw: boolean
    }
  | { kind: 'sent-back'; title: TextPiece[]; when?: string; note?: string }

/** The foot of Changes, for this user and this draft (the demo's words). */
export type Foot =
  | { kind: 'request' | 'request-again'; disabled: boolean; why?: string }
  | { kind: 'review-and-record' }
  | { kind: 'review'; sendBack: boolean }
  /** Her own request waits: the banner holds Withdraw request. */
  | { kind: 'waiting' }
  | { kind: 'not-yours'; why: string }
  | { kind: 'locked'; why: string }

export interface ChangesView {
  /** "Pat Planner's draft"; empty for a draft from before accounts. */
  head: TextPiece[]
  /** The draft's changes can be edited here (Undo); the server's `allowed.edit`. */
  editable: boolean
  /** Why it cannot (the server's sentence), when it cannot. */
  why?: string
  banner?: Banner
  foot: Foot
  /** Take over (an Editor, when the server allows it): the confirm's title and body. */
  takeOver?: { title: TextPiece[]; body: TextPiece[] }
}

const firstName = (name: string) => name.split(' ')[0] || name

/**
 * What Changes shows for a draft (M7, the demo's steps 4–6): the owner, the
 * approval banner and the foot. Every on and off comes from the server (the
 * plan's `allowed`), never from a rule kept here.
 */
export function changesView(
  plan: Plan,
  me: UserRef | undefined,
  now: Date = new Date(),
): ChangesView {
  const allowed = allowedOf(plan)
  const mine = !!me && plan.createdBy?.id === me.id
  const approval = plan.approval
  const head = plan.createdBy ? ownersDraft(plan.createdBy.displayName) : []
  let banner: Banner | undefined
  if (approval?.state === 'requested') {
    const by = plan.requestedBy ?? plan.createdBy
    banner = {
      kind: 'waiting',
      title: waitingTitle(by ? firstName(by.displayName) : ''),
      when: approval.requestedAt && shortWhen(approval.requestedAt, now),
      note: approval.requestNote || undefined,
      withdraw: allowed.withdraw,
    }
  } else if (approval?.state === 'sent_back') {
    banner = {
      kind: 'sent-back',
      title: sentBackTitle(approval.sentBackBy?.displayName ?? ''),
      when: approval.sentBackAt && shortWhen(approval.sentBackAt, now),
      note: approval.sentBackNote || undefined,
    }
  }
  const editWhy = allowed.edit ? undefined : allowed.reasons.edit?.message
  const requestWhy = allowed.reasons.request
  const again = approval?.state === 'sent_back'
  // A role that may not plan at all (the server's `role` refusal): locked.
  const foot: Foot =
    allowed.reasons.edit?.code === 'role'
      ? {
          kind: 'locked',
          why: editWhy ?? requestWhy?.message ?? '',
        }
      : allowed.record
        ? approval?.state === 'requested' && !mine
          ? { kind: 'review', sendBack: allowed.sendBack }
          : { kind: 'review-and-record' }
        : allowed.request
          ? { kind: again ? 'request-again' : 'request', disabled: false }
          : approval?.state === 'requested' && mine
            ? { kind: 'waiting' }
            : requestWhy?.code === 'draft_empty' ||
                requestWhy?.code === 'draft_stale'
              ? {
                  kind: again ? 'request-again' : 'request',
                  disabled: true,
                  why: requestWhy.message,
                }
              : { kind: 'not-yours', why: requestWhy?.message ?? '' }
  return {
    head,
    editable: allowed.edit,
    ...(editWhy ? { why: editWhy } : {}),
    ...(banner ? { banner } : {}),
    foot,
    ...(allowed.takeOver
      ? {
          takeOver: {
            title: takeOverTitle(plan.name),
            body: takeOverBody(plan.createdBy?.displayName ?? ''),
          },
        }
      : {}),
  }
}

/** A draft's state in words: "Waiting for approval", "Sent back" or "3 changes". */
export const stateText = (plan: Plan) =>
  plan.approval?.state === 'requested'
    ? en.menu.waiting
    : plan.approval?.state === 'sent_back'
      ? en.menu.sentBack
      : changesText(changeCount(plan))

export interface MenuDraft {
  id: string
  name: string
  owner?: UserRef
  /** "{owner} · {state}", or the state alone for a draft from before accounts. */
  state: TextPiece[]
}

/**
 * The Plan menu (decision 13): the requested count for Editors and Admins, and
 * the drafts with their owner and state.
 */
export function planMenu(
  plans: readonly Plan[],
  can: (ability: Ability) => boolean,
): { requested?: number; drafts: MenuDraft[] } {
  const drafts = draftsOf(plans)
  return {
    ...(can('record') ? { requested: requestedDrafts(plans).length } : {}),
    drafts: drafts.map((p) => ({
      id: p.id,
      name: p.name,
      ...(p.createdBy ? { owner: p.createdBy } : {}),
      state: draftState(p.createdBy?.displayName, stateText(p)),
    })),
  }
}

/** The drafts waiting for an Editor, oldest request first. */
export const requestedDrafts = (plans: readonly Plan[]) =>
  draftsOf(plans)
    .filter((p) => p.approval?.state === 'requested')
    .sort((a, b) =>
      (a.approval?.requestedAt ?? '').localeCompare(
        b.approval?.requestedAt ?? '',
      ),
    )

/**
 * The status lines at a sign-in: one per own draft sent back since the
 * previous sign-in (every one, when there was none).
 */
export function sentBackSince(
  plans: readonly Plan[],
  me: UserRef,
  previousSignInAt: string | undefined,
): TextPiece[][] {
  const since = previousSignInAt ? Date.parse(previousSignInAt) : -Infinity
  return draftsOf(plans)
    .filter(
      (p) =>
        p.createdBy?.id === me.id &&
        p.approval?.state === 'sent_back' &&
        (p.approval.sentBackAt ? Date.parse(p.approval.sentBackAt) : 0) > since,
    )
    .map((p) =>
      status.sentBackBy(p.approval?.sentBackBy?.displayName ?? '', p.name),
    )
}
