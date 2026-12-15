import { useState } from 'react'
import { updateUser } from '../../shared/api'
import type { User } from '../../shared/types'
import Pieces from '../../shared/ui/Pieces'
import Modal from '../account/Modal'
import { en } from './strings'

/** Deactivate…: the user is signed out now and cannot sign in; their name stays on every entry. */
export default function DeactivateConfirm({
  user,
  openerKey,
  onClose,
  onDone,
  onRefused,
}: {
  user: User
  openerKey: string
  onClose: () => void
  onDone: (user: User) => void
  /** The server refused (the last Admin, oneself): the page shows it on the row. */
  onRefused: (error: unknown) => void
}) {
  const [sending, setSending] = useState(false)
  const deactivate = async () => {
    if (sending) return
    setSending(true)
    try {
      onDone(await updateUser(user.id, { active: false }))
    } catch (e) {
      onRefused(e)
    }
  }
  return (
    <Modal
      labelledBy="deactivate-title"
      testId="deactivate-user"
      openerKey={openerKey}
      onCancel={onClose}
    >
      <h2 id="deactivate-title">
        <Pieces pieces={en.deactivateDialog.title(user.displayName)} />
      </h2>
      <p>{en.deactivateDialog.text}</p>
      <div className="account-actions">
        <button
          type="button"
          className="btn danger"
          disabled={sending}
          onClick={() => void deactivate()}
        >
          {en.deactivateDialog.submit}
        </button>
        <button type="button" className="btn quiet" onClick={onClose}>
          {en.deactivateDialog.cancel}
        </button>
      </div>
    </Modal>
  )
}
