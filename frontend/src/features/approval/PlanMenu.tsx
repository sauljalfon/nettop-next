import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import type { Context, Plan } from '../../shared/types'
import Icon from '../../shared/ui/Icon'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { menuKey } from '../../shared/menuKeys'
import { session, useSession, useWhyNot } from '../account/session'
import { planMenu } from './model'
import { en, requestedCount, revisionText } from './strings'
import './approval.css'

/**
 * The header's Plan menu (decision 13, in place of Installed | Plan): Installed
 * with its revision; for Editors and Admins Requested drafts with a count (also
 * on the button); the drafts with owner and state; New draft… (off for a
 * Viewer, with the server's sentence). Arrow keys move, Escape and an outside
 * click close, like the account menu.
 */
export default function PlanMenu({
  context,
  selectedPlan,
  plans,
  installedRevision,
  onInstalled,
  onOpenDraft,
  onRequested,
  onNewDraft,
}: {
  context: Context
  selectedPlan: Plan | undefined
  plans: readonly Plan[] | undefined
  installedRevision: string | undefined
  onInstalled: () => void
  onOpenDraft: (id: string) => void
  onRequested: () => void
  onNewDraft: () => void
}) {
  useSession()
  const [open, setOpen] = useState(false)
  const whyId = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = planMenu(plans ?? [], session.can)
  // M7 T6: New draft… reads its reason from the session (`whyNot`).
  const newWhy = useWhyNot('plan')
  const canPlan = !newWhy
  const inPlan = context === 'planned'
  const entries = () => [
    ...(wrap.current?.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="menuitemradio"]',
    ) ?? []),
  ]
  useEffect(() => {
    if (!open) return
    const list = entries()
    ;(
      list.find((e) => e.getAttribute('aria-checked') === 'true') ?? list[0]
    )?.focus()
    const outside = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [open])
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const choose = (then: () => void) => () => {
    close()
    then()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    const list = entries()
    const did = menuKey(
      event.key,
      list.indexOf(document.activeElement as HTMLElement),
      list.length,
    )
    if (!did) return
    if ('focus' in did) {
      event.preventDefault()
      list[did.focus]?.focus()
    } else if (did.close === 'to-button') {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else setOpen(false)
  }
  const count = menu.requested ?? 0
  return (
    <div className="plan-menu" ref={wrap} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className={`plan-button${inPlan ? ' in-plan' : ''}`}
        data-testid="plan-button"
        data-context={context}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {inPlan && <Icon name="plan" />}
        <span className="name-cut">
          {inPlan ? (
            <>
              {en.menu.plan}:{' '}
              {selectedPlan ? <Name text={selectedPlan.name} /> : null}
            </>
          ) : (
            en.menu.installed
          )}
        </span>
        {count > 0 && (
          <>
            <span
              className="plan-count"
              data-testid="plan-count"
              title={requestedCount(count)}
              aria-hidden="true"
            >
              {count}
            </span>
            <span className="sr-only">{requestedCount(count)}</span>
          </>
        )}
        <Icon name="expand" />
      </button>
      {open && (
        <div className="plan-list" data-testid="plan-menu">
          <div role="menu" aria-label={en.menu.plan}>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={!inPlan}
              tabIndex={-1}
              onClick={choose(onInstalled)}
            >
              <span>{en.menu.installed}</span>
              {installedRevision && (
                <span className="r">{revisionText(installedRevision)}</span>
              )}
            </button>
            <hr />
            {menu.requested !== undefined && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={choose(onRequested)}
                >
                  <span>{en.menu.requested}</span>
                  <span className="r">
                    {menu.requested > 0 ? (
                      <span className="plan-count">{menu.requested}</span>
                    ) : (
                      en.menu.none
                    )}
                  </span>
                </button>
                <hr />
              </>
            )}
            <div className="lbl" aria-hidden="true">
              {en.menu.drafts}
            </div>
            {menu.drafts.length === 0 && (
              <div className="sub">{en.menu.noDrafts}</div>
            )}
            <div role="group" aria-label={en.menu.drafts}>
              {menu.drafts.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={inPlan && selectedPlan?.id === d.id}
                  tabIndex={-1}
                  data-plan-id={d.id}
                  onClick={choose(() => onOpenDraft(d.id))}
                >
                  <Name text={d.name} />
                  <span className="r">
                    <Pieces pieces={d.state} />
                  </span>
                </button>
              ))}
            </div>
            <hr />
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={!canPlan || undefined}
              aria-describedby={canPlan ? undefined : whyId}
              title={newWhy}
              onClick={canPlan ? choose(onNewDraft) : undefined}
            >
              <span>{en.menu.newDraft}</span>
            </button>
          </div>
          {newWhy && (
            <div className="sub plan-menu-why" id={whyId}>
              <Icon name="lock" />
              <span>{newWhy}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
