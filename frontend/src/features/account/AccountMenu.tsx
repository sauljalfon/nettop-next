import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Icon from '../../shared/ui/Icon'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { menuKey } from '../../shared/menuKeys'
import { statusLog } from '../frame/statusLog'
import ChangePasswordDialog, { ACCOUNT_OPENER } from './ChangePasswordDialog'
import { circleName, menuEntries, type MenuKey } from './menuEntries'
import { session, useCan, useSession } from './session'
import { en, initials, whoLine } from './strings'
import './account.css'

/**
 * The header's account button and its menu (the demo's step 2): who is signed
 * in, Settings, the Admin's pages (only with `can('admin')`), Change
 * password… and Sign out. A guest's circle is a person (Guest Viewer): Sign in…
 * and Settings. Arrow keys move, Escape and an outside click close.
 */
export default function AccountMenu({
  onSettings,
  onPage,
  onModels,
}: {
  onSettings: () => void
  onPage: (page: 'users' | 'audit') => void
  onModels: () => void
}) {
  const state = useSession()
  const [open, setOpen] = useState(false)
  const [changing, setChanging] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const admin = useCan('admin')
  const entries = () => [
    ...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
  ]
  useEffect(() => {
    if (!open) return
    entries()[0]?.focus()
    const outside = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [open])
  // Back from the sign-in page: the focus returns to the circle that opened it.
  useEffect(() => {
    if (session.takeBackFocus()) button.current?.focus()
  }, [])
  if (state.state !== 'signed-in' && state.state !== 'guest') return null
  const user = state.state === 'signed-in' ? state.session.user : undefined
  const close = () => {
    setOpen(false)
    button.current?.focus()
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
  const select: Record<MenuKey, () => void> = {
    signIn: () => session.openSignIn(),
    settings: onSettings,
    users: () => onPage('users'),
    audit: () => onPage('audit'),
    models: onModels,
    changePassword: () => setChanging(true),
    signOut: () => void session.signOut(),
  }
  const items = menuEntries(user ? { guest: false, admin } : { guest: true })
  return (
    <div className="account-menu" ref={wrap} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className="account-button"
        data-opener={ACCOUNT_OPENER}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="account-button"
        aria-label={circleName({ guest: !user })}
        onClick={() => setOpen(!open)}
      >
        {user ? (
          <>
            <span className="account-initials" aria-hidden="true">
              {initials(user.displayName)}
            </span>
            <span className="account-who">
              <Name text={user.displayName} className="name-cut" />
              <small>{en.roles[user.role]}</small>
            </span>
          </>
        ) : (
          <>
            <span className="account-initials" aria-hidden="true">
              <Icon name="person" />
            </span>
            <span className="account-who" aria-hidden="true">
              {en.guest.label}
            </span>
          </>
        )}
      </button>
      {open && (
        <div className="account-list" data-testid="account-menu">
          {user ? (
            <div className="account-head">
              <strong>
                <Name text={user.displayName} />
              </strong>
              <span>
                <Pieces pieces={whoLine(user.username, user.role)} />
              </span>
              <small>{en.roleSentences[user.role]}</small>
            </div>
          ) : (
            <div className="account-head">
              <strong>{en.guest.circle}</strong>
              <small>{en.roleSentences.viewer}</small>
            </div>
          )}
          <div className="account-items" role="menu" aria-label={en.menu.label}>
            {items.map((item) => (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close()
                  select[item.key]()
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {changing && user && (
        <ChangePasswordDialog
          username={user.username}
          onClose={() => setChanging(false)}
          onChanged={() => {
            setChanging(false)
            statusLog.push([{ text: en.changePassword.done }])
          }}
        />
      )}
    </div>
  )
}
