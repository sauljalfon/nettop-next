import { useEffect, useRef, useSyncExternalStore } from 'react'
import Pieces from '../../shared/ui/Pieces'
import Modal from '../account/Modal'
import { confirmTitle, en } from './strings'
import { withdrawConfirm } from './withdrawConfirm'

/**
 * "Edit {draft}?" (M7, the demo's step 4): asked before any edit of one's own
 * requested draft, from wherever it came (Undo, Drop, the add box, patching,
 * a ⋯ menu, a drag). Mounted once in the frame; `withdrawConfirm` asks it.
 */
export default function WithdrawEditConfirm() {
  const asked = useSyncExternalStore(
    withdrawConfirm.subscribe,
    withdrawConfirm.get,
    withdrawConfirm.get,
  )
  if (!asked) return null
  return (
    <Question
      key={`${asked.plan.id}@${asked.plan.revision}`}
      name={asked.plan.name}
    />
  )
}

function Question({ name }: { name: string }) {
  // The control that started the edit gets focus back (it has no opener key).
  const before = useRef<Element | null>(document.activeElement)
  useEffect(() => {
    const el = before.current
    return () => {
      queueMicrotask(() => {
        if (el instanceof HTMLElement && el.isConnected) el.focus()
      })
    }
  }, [])
  return (
    <Modal
      labelledBy="withdraw-edit-title"
      testId="withdraw-edit"
      openerKey="withdraw-edit"
      onCancel={() => withdrawConfirm.answer(false)}
    >
      <h2 id="withdraw-edit-title">
        <Pieces pieces={confirmTitle(name)} />
      </h2>
      <p>{en.confirm.body}</p>
      <div className="account-actions">
        {/* The demo's order: Keep waiting, then Edit and withdraw. */}
        <button
          type="button"
          className="btn quiet"
          onClick={() => withdrawConfirm.answer(false)}
        >
          {en.confirm.keep}
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => withdrawConfirm.answer(true)}
        >
          {en.confirm.edit}
        </button>
      </div>
    </Modal>
  )
}
