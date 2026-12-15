import { useWhyNot } from '../account/session'
import WhyLine from '../account/WhyLine'

/**
 * New draft in the Changes drawer (Plan's picker and Installed's list). A role
 * that cannot plan keeps it in its place, aria-disabled, with the reason (M7 T6).
 */
export default function NewDraftButton({
  onClick,
  className = 'btn',
  style,
}: {
  onClick: () => void
  className?: string
  style?: React.CSSProperties
}) {
  const why = useWhyNot('plan')
  return (
    <>
      <button
        className={className}
        style={style}
        data-opener="draft:new"
        aria-disabled={why ? true : undefined}
        aria-describedby={why ? 'draft-new-why' : undefined}
        title={why}
        onClick={() => {
          if (!why) onClick()
        }}
      >
        New draft
      </button>
      <WhyLine why={why} id="draft-new-why" />
    </>
  )
}
