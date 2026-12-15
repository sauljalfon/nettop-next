import { useCallback, useState } from 'react'
import { fixInstalledMany } from '../../shared/api'
import type { Snapshot, SwitchModel } from '../../shared/types'
import PageHead from '../../shared/ui/PageHead'
import Name from '../../shared/ui/Name'
import { EditError } from '../planning/ConfirmShell'
import DiscardConfirm from '../planning/DiscardConfirm'
import { OPENER } from '../planning/useInlineDialog'
import { useAsyncAction } from '../planning/useAsyncAction'
import {
  MODEL_TYPE_LABEL,
  modelPortCount,
  modelType,
  renameTargets,
} from './model'
import ModelEditor from './ModelEditor'
import { useSwitchModels } from './useSwitchModels'
import './models.css'
import { useWhyNot } from '../account/session'
import WhyLine from '../account/WhyLine'
import { en } from './strings'
import type { TextPiece } from '../../shared/textPieces'

interface Props {
  /** Installed: the switches a rename offers to update are found here, whichever context is open. */
  installed: Snapshot
  /** A plan is open: models are shared, and a rename can only say where to update the switches. */
  inPlan: boolean
  /** Start on a new model (from the library's + New model…). */
  startNew?: boolean
  onBack: () => void
  /** After a direct fix: refetch and toast. */
  onFixed: (message: readonly TextPiece[]) => Promise<void>
}

interface Offer {
  oldName: string
  newName: string
  ids: string[]
}

const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? '' : word.endsWith('ch') ? 'es' : 's'}`

/**
 * The Device models page (D51): the library's models beside the editor of the
 * chosen one. A full page like the Trace page, with ← Back. Models are shared
 * library data: they are not part of any plan and never change a switch that
 * was added from them, except by the rename offer (Installed only).
 */
export default function ModelsPage({
  installed,
  inPlan,
  startNew,
  onBack,
  onFixed,
}: Props) {
  const api = useSwitchModels()
  // M7 T6 (D60): only Admins add and edit models; anyone else reads them.
  const why = useWhyNot('models')
  const [choice, setChoice] = useState<string | undefined>(
    startNew && !why ? 'new' : undefined,
  )
  const [offer, setOffer] = useState<Offer>()
  const update = useAsyncAction()
  const models = api.models ?? []
  const chosen: SwitchModel | 'new' | undefined =
    choice === 'new' && !why
      ? 'new'
      : (models.find((m) => m.id === choice) ?? models[0])
  const used = offer?.ids.length ?? 0

  // Typing in the editor that is not saved, and what the person was about to do.
  const [dirty, setDirty] = useState<{ name: string }>()
  const [leaving, setLeaving] = useState<{ go: () => void; opener: string }>()
  const onDirty = useCallback(
    (d: { name: string } | undefined) => setDirty(d),
    [],
  )
  /** Goes where the person asked, or asks first when the editor has unsaved typing. */
  const guard = (opener: string, go: () => void) =>
    dirty ? setLeaving({ go, opener }) : go()
  const choose = (id: string) =>
    guard(`model:${id}`, () => {
      setOffer(undefined)
      setChoice(id)
    })

  return (
    <div className="models-page" data-testid="models-page">
      <PageHead
        back={{
          label: 'Back',
          opener: 'models:back',
          onClick: () => guard('models:back', onBack),
        }}
        crumbs={[{ pieces: [{ text: 'Device models' }] }]}
        title="Device models"
        meta={inPlan && 'Models are shared; they are not part of the plan'}
      />
      <div className="mp-body">
        <div className="mp-side">
          <div className="model-list card">
            {api.loading ? (
              <p className="muted mp-empty">Loading the models…</p>
            ) : models.length === 0 ? (
              <p className="muted mp-empty">No models yet.</p>
            ) : (
              models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="model-item"
                  data-testid="model-item"
                  {...{ [OPENER]: `model:${m.id}` }}
                  aria-current={chosen !== 'new' && chosen?.id === m.id}
                  onClick={() => choose(m.id)}
                >
                  <b>
                    <Name text={m.name} className="name-cut" />
                  </b>
                  <span>
                    {m.manufacturer ? <Name text={m.manufacturer} /> : '—'} ·{' '}
                    {m.height}U · {modelPortCount(m)} ports ·{' '}
                    {MODEL_TYPE_LABEL[modelType(m)]}
                    {modelType(m) === 'other' && m.deviceText && (
                      <>
                        {' · '}
                        <Name text={m.deviceText} />
                      </>
                    )}
                  </span>
                </button>
              ))
            )}
          </div>
          {!why && (
            <button
              type="button"
              className="btn"
              {...{ [OPENER]: 'model:new' }}
              onClick={() => choose('new')}
            >
              + New model
            </button>
          )}
          <WhyLine why={why} />
          {api.error && (
            <p className="model-error" role="alert">
              {api.error}
            </p>
          )}
          <p className="muted mp-hint">
            A device copies its model&apos;s ports when it is added. Editing or
            deleting a model never changes devices already added.
          </p>
        </div>
        <div className="mp-main">
          {offer && (
            <div className="rename-offer" data-testid="rename-offer">
              <p>
                {plural(used, 'device')} {used === 1 ? 'says' : 'say'}{' '}
                <Name text={offer.oldName} />.{' '}
                {inPlan
                  ? 'Update them from Installed.'
                  : 'Update their Model detail too?'}
              </p>
              {!inPlan && (
                <div className="form-actions">
                  <button
                    type="button"
                    className="btn primary"
                    disabled={update.pending}
                    onClick={() =>
                      void update
                        .run(async () => {
                          await fixInstalledMany(
                            offer.ids.map((id) => ({
                              kind: 'equipment' as const,
                              id,
                              details: { model: offer.newName },
                            })),
                            `Model renamed to ${offer.newName}`,
                          )
                          await onFixed([
                            {
                              text: `Updated the Model detail of ${plural(offer.ids.length, 'device')}.`,
                            },
                          ])
                          return true
                        })
                        .then((done) => done && setOffer(undefined))
                    }
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setOffer(undefined)}
                  >
                    Not now
                  </button>
                </div>
              )}
              <EditError message={update.error} />
            </div>
          )}
          {leaving && dirty && (
            <DiscardConfirm
              question={
                dirty.name
                  ? [
                      { text: 'Discard the changes to ' },
                      { name: dirty.name },
                      { text: '?' },
                    ]
                  : [{ text: 'Discard the changes to the new model?' }]
              }
              openerKey={leaving.opener}
              onDiscard={() => {
                const { go } = leaving
                setLeaving(undefined)
                go()
              }}
              onKeep={() => setLeaving(undefined)}
            />
          )}
          {chosen ? (
            <ModelEditor
              onDirty={onDirty}
              readOnly={!!why}
              key={chosen === 'new' ? 'new' : chosen.id}
              model={chosen === 'new' ? undefined : chosen}
              onCreate={api.create}
              onUpdate={api.update}
              onDelete={api.remove}
              onSaved={(saved, oldName) => {
                setChoice(saved.id)
                const ids = oldName
                  ? renameTargets(installed.equipment, oldName).map((e) => e.id)
                  : []
                setOffer(
                  oldName && ids.length > 0
                    ? { oldName, newName: saved.name, ids }
                    : undefined,
                )
              }}
              onDeleted={() => {
                setOffer(undefined)
                setChoice(undefined)
              }}
            />
          ) : (
            !api.loading && (
              <div className="model-editor card muted">
                {why ? en.chooseOnly : 'Choose a model or make a new one.'}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}
