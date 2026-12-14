import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { statusLog } from '../frame/statusLog'
import ChangePasswordDialog, { ACCOUNT_OPENER } from './ChangePasswordDialog'
import { session, useSession } from './session'
import { en, initials, whoLine } from './strings'
import './account.css'

/**
 * The header's account button and its menu (the demo's step 2): who is signed
 * in, Settings, the Admin's pages (only with `can('admin')`), Change
 * password… and Sign out. Arrow keys move, Escape and an outside click close.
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
  if (state.state !== 'signed-in') return null
  const { user } = state.session
  const admin = session.can('admin')
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    const list = entries()
    const at = list.indexOf(document.activeElement as HTMLElement)
    const move = (to: number) => {
      event.preventDefault()
      list[(to + list.length) % list.length]?.focus()
    }
    if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp') move(at < 0 ? -1 : at - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(-1)
    else if (event.key === 'Tab') setOpen(false)
  }
  const items: { label: string; onSelect: () => void }[] = [
    { label: en.menu.settings, onSelect: onSettings },
    ...(admin
      ? [
          { label: en.menu.users, onSelect: () => onPage('users') },
          { label: en.menu.audit, onSelect: () => onPage('audit') },
          { label: en.menu.models, onSelect: onModels },
        ]
      : []),
    { label: en.menu.changePassword, onSelect: () => setChanging(true) },
    { label: en.menu.signOut, onSelect: () => void session.signOut() },
  ]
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
        onClick={() => setOpen(!open)}
      >
        <span className="account-initials" aria-hidden="true">
          {initials(user.displayName)}
        </span>
        <span className="account-who">
          <Name text={user.displayName} className="name-cut" />
          <small>{en.roles[user.role]}</small>
        </span>
      </button>
      {open && (
        <div className="account-list" data-testid="account-menu">
          <div className="account-head">
            <strong>
              <Name text={user.displayName} />
            </strong>
            <span>
              <Pieces pieces={whoLine(user.username, user.role)} />
            </span>
            <small>{en.roleSentences[user.role]}</small>
          </div>
          <div className="account-items" role="menu" aria-label={en.menu.label}>
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close()
                  item.onSelect()
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {changing && (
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
