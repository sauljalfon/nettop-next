import type { TextPiece } from '../../shared/textPieces'
import { plural } from '../physical/text'

/**
 * The approval words (M7, D67): English, in one place, for M5d part 8 to move.
 * A sentence with a name is a function that returns pieces, so the name stays
 * a `{ name }` piece.
 */
export const en = {
  back: 'Back',
  requests: {
    title: 'Requested drafts',
    noAccess: 'Only Editors and Admins review requested drafts.',
    waiting: 'waiting for an Editor',
    columns: {
      draft: 'Draft',
      by: 'Requested by',
      when: 'When',
      changes: 'Changes',
      note: 'Note',
    },
    noNote: 'No note',
    open: 'Open',
    empty: 'No draft waits for approval.',
    foot: 'Open shows the review step: record it as installed, or send it back with a note. Your own drafts you record directly from Changes.',
  },
  foot: {
    request: 'Request approval',
    requestAgain: 'Request approval again',
    requestHint:
      'An Editor reviews it and records it as installed. Only Editors record.',
    /** One's own draft (4c's words, D60 keeps "Record as installed"). */
    record: 'Record as installed…',
    review: 'Review',
    sendBack: 'Send back…',
  },
  requestForm: {
    title: 'Request approval',
    note: 'Note for the Editors (optional)',
    placeholder: 'e.g. EDGE-18 is in the rack and patched.',
    hint: 'Every Editor sees it in Requested drafts. Until one records it or sends it back, editing it withdraws the request.',
    submit: 'Request approval',
    sending: 'Requesting…',
    cancel: 'Cancel',
  },
  banner: {
    withdraw: 'Withdraw request',
    withdrawing: 'Withdrawing…',
    editWithdraws: 'Editing the draft withdraws the request too.',
    fixThen: 'Fix the draft, then request approval again.',
  },
  confirm: {
    body: 'Editing withdraws its approval request. The Editors no longer see it until you request approval again.',
    keep: 'Keep waiting',
    edit: 'Edit and withdraw',
  },
  review: {
    requestedBy: 'Requested by',
    when: 'When',
    note: 'Note',
    recordedBy: 'Recorded by',
    yourAccount: 'Your account.',
    sendBack: 'Send back…',
  },
  sendBack: {
    to: 'To',
    note: 'What needs to change (required)',
    placeholder: 'e.g. Port 1 goes to position 2 on site.',
    submit: 'Send back',
    sending: 'Sending back…',
    back: 'Back to review',
    noteRequired: 'Say what needs to change.',
  },
  takeOver: {
    button: 'Take over',
    taking: 'Taking over…',
    cancel: 'Cancel',
  },
  menu: {
    plan: 'Plan',
    installed: 'Installed',
    requested: 'Requested drafts',
    none: 'none',
    drafts: 'Drafts',
    noDrafts: 'No drafts.',
    newDraft: 'New draft…',
    /** The role's refusal for a Viewer (the server's sentence for `need: planner`). */
    waiting: 'Waiting for approval',
    sentBack: 'Sent back',
  },
} as const

/** "Pat Planner's draft" (the Changes head; absent for a draft from before accounts). */
export const ownersDraft = (owner: string): TextPiece[] => [
  { name: owner },
  { text: '’s draft' },
]

/** "Waiting for approval · requested by Pat to Editors". */
export const waitingTitle = (firstName: string): TextPiece[] => [
  { text: 'Waiting for approval · requested by ' },
  { name: firstName },
  { text: ' to Editors' },
]

/** "Sent back by Eden Editor". */
export const sentBackTitle = (by: string): TextPiece[] => [
  { text: 'Sent back by ' },
  { name: by },
]

/** The Plan menu's line under a draft: "Pat Planner · Waiting for approval". */
export const draftState = (
  owner: string | undefined,
  state: string,
): TextPiece[] =>
  owner ? [{ name: owner }, { text: ` · ${state}` }] : [{ text: state }]

export const changesText = (n: number) => plural(n, 'change')

/** "Edit Building A equipment?" */
export const confirmTitle = (draft: string): TextPiece[] => [
  { text: 'Edit ' },
  { name: draft },
  { text: '?' },
]

/** "Take over Building A equipment?" */
export const takeOverTitle = (draft: string): TextPiece[] => [
  { text: 'Take over ' },
  { name: draft },
  { text: '?' },
]

/** "Pat Planner can no longer work on this draft. You become its owner; …" */
export const takeOverBody = (owner: string): TextPiece[] => [
  { name: owner },
  {
    text: ' can no longer work on this draft. You become its owner; a waiting request or a send-back note is dropped.',
  },
]

/** "Send back Building A equipment" */
export const sendBackTitle = (draft: string): TextPiece[] => [
  { text: 'Send back ' },
  { name: draft },
]

/** "The draft goes back to Pat Planner with your note. Nothing is recorded." */
export const sendBackHint = (to: string): TextPiece[] => [
  { text: 'The draft goes back to ' },
  { name: to },
  { text: ' with your note. Nothing is recorded.' },
]

/** Review's Recorded by, for another's draft: "Pat Planner requested it; both are kept." */
export const bothKept = (requester: string): TextPiece[] => [
  { name: requester },
  { text: ' requested it; both are kept.' },
]

/** The status lines. */
export const status = {
  requested: (draft: string): TextPiece[] => [
    { text: 'Approval requested: ' },
    { name: draft },
    { text: '. Every Editor sees it.' },
  ],
  withdrawn: (draft: string, toEdit = false): TextPiece[] => [
    { text: 'Request withdrawn: ' },
    { name: draft },
    ...(toEdit ? [{ text: '. You can edit it now.' }] : []),
  ],
  sentBackTo: (to: string, draft: string): TextPiece[] => [
    { text: 'Sent back to ' },
    { name: to },
    { text: ': ' },
    { name: draft },
  ],
  sentBackBy: (by: string, draft: string): TextPiece[] => [
    { text: 'Sent back by ' },
    { name: by },
    { text: ': ' },
    { name: draft },
  ],
  /** "Recorded: X. Installed is now revision 12." and, when others need it, how many drafts need Update draft. */
  recorded: (draft: string, revision: string, others = 0): TextPiece[] => [
    { text: 'Recorded: ' },
    { name: draft },
    {
      text:
        `. Installed is now revision ${revision}.` +
        (others > 0
          ? ` ${plural(others, 'other draft')} now need${others === 1 ? 's' : ''} Update draft.`
          : ''),
    },
  ],
}

/** The recorded card: "Recorded. X is now Installed, revision 12." */
export const recordedTitle = (draft: string, revision: string): TextPiece[] => [
  { text: 'Recorded. ' },
  { name: draft },
  { text: ` is now Installed, revision ${revision}.` },
]

/** "Recorded by Eden Editor, requested by Pat Planner" (the requester only when another). */
export const recordedBy = (by: string, requester?: string): TextPiece[] => [
  { text: 'Recorded by ' },
  { name: by },
  ...(requester ? [{ text: ', requested by ' }, { name: requester }] : []),
]

/** Requested drafts' meta: "2 waiting for an Editor" or "None waiting". */
/** "revision r-12", beside Installed in the Plan menu (the revision is opaque). */
export const revisionText = (revision: string) => `revision ${revision}`

/** The Plan button's count, read aloud: "2 requested drafts". */
export const requestedCount = (n: number) =>
  `${n} requested draft${n === 1 ? '' : 's'}`
