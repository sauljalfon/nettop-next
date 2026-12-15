import Icon from '../../shared/ui/Icon'

/**
 * Why a control is off (M7, the demo's `.why`): the lock and the reason, under
 * the control that stays in its place. Nothing when there is no reason.
 */
export default function WhyLine({ why, id }: { why?: string; id?: string }) {
  if (!why) return null
  return (
    <p className="why-line" id={id} data-testid="why-line">
      <Icon name="lock" />
      <span>{why}</span>
    </p>
  )
}
