import { Check, X } from 'lucide-react'

/** The text field with ✓ (save) and ✕ (cancel); Enter saves. Escape is the dialog's. */
export default function InlineField({
  label,
  value,
  busy,
  invalid,
  cancelLabel,
  onChange,
  onSave,
  onCancel,
}: {
  label: string
  value: string
  busy: boolean
  invalid: boolean
  cancelLabel: string
  onChange: (value: string) => void
  onSave: () => void
  onCancel: () => void
}) {
  return (
    <>
      <input
        className="network-input"
        aria-label={label}
        aria-invalid={invalid}
        value={value}
        disabled={busy}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSave()
        }}
      />
      <span className="network-edit-actions">
        <button
          className="row-action"
          aria-label="Save name"
          title="Save name"
          disabled={busy}
          onClick={onSave}
        >
          <Check size={14} />
        </button>
        <button
          className="row-action"
          aria-label={cancelLabel}
          title={cancelLabel}
          disabled={busy}
          onClick={onCancel}
        >
          <X size={14} />
        </button>
      </span>
    </>
  )
}
