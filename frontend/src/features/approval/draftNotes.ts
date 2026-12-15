/** The forms whose typed note is kept: Review's record note, Send back's, Request approval's. */
export type NoteForm = 'record' | 'sendBack' | 'request'

/**
 * The notes typed on a draft's forms, kept for the session by draft (4c review
 * M5): Review is a browser step, so Back, Forward, ← Back or a switch of panel
 * must not lose what was typed. A note goes once its form succeeded, or at a
 * sign-out. Session only: a reload starts empty.
 */
export function createDraftNotes() {
  let notes = new Map<string, string>()
  const key = (planId: string, form: NoteForm) => `${planId}\u0000${form}`
  return {
    get: (planId: string, form: NoteForm) => notes.get(key(planId, form)) ?? '',
    has: (planId: string, form: NoteForm) => notes.has(key(planId, form)),
    set(planId: string, form: NoteForm, text: string) {
      if (text) notes.set(key(planId, form), text)
      else notes.delete(key(planId, form))
    },
    /** One form's note, or every note of the draft. */
    clear(planId: string, form?: NoteForm) {
      if (form) notes.delete(key(planId, form))
      else
        for (const k of [...notes.keys()])
          if (k.startsWith(`${planId}\u0000`)) notes.delete(k)
    },
    reset() {
      notes = new Map()
    },
  }
}

export const draftNotes = createDraftNotes()
