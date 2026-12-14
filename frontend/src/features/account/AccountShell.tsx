import type { ReactNode } from 'react'
import { BrandMark } from '../../shared/ui/Icon'
import { en } from './strings'
import './account.css'

/** The frame of the pages shown before the app (sign in, a new password): the brand over one card. */
export default function AccountShell({
  title,
  testId,
  children,
}: {
  title: string
  testId: string
  children: ReactNode
}) {
  return (
    <main className="account-page" data-testid={testId}>
      <div className="account-card">
        <div className="account-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          {en.brand}
        </div>
        <h1 className="account-title">{title}</h1>
        {children}
      </div>
    </main>
  )
}
