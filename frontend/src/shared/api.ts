import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type {
  AccountSettings,
  AuditPage,
  Role,
  User,
  BatchCommand,
  BatchResult,
  ChangeLogEntry,
  ChangeLogKind,
  Context,
  DirectFix,
  DirectFixItem,
  Network,
  SwitchModel,
  SwitchModelInput,
  NodePosition,
  NodeRackLayout,
  RackPlace,
  Plan,
  PlanCommand,
  CheckResult,
  Health,
  PlanConflict,
  NetworkUsage,
  RecordResult,
  RemoveChangeResult,
  Session,
  Snapshot,
  SiteLayout,
  TraceRequest,
  TraceResult,
} from './types'

/** The names and numbers a refusal's sentence names (D62), for logic only. */
export interface ErrorFields {
  owner?: string
  need?: 'planner' | 'editor' | 'admin'
  group?: 'users' | 'audit' | 'networks' | 'models'
  username?: string
  count?: number
  /** Guest Viewer: on a 401, the server lets guests read without signing in. */
  guest?: boolean
}

export class APIError extends Error {
  /** The stable code of a refusal (M7): for logic only, never to word the message. */
  code?: string
  fields?: ErrorFields
  constructor(
    public status: number,
    message: string,
    /** Set by Update draft (409): every change that cannot move. */
    public conflicts?: PlanConflict[],
    /** Set by removing a network that is in use (409): what uses it. */
    public usage?: NetworkUsage,
  ) {
    super(message)
  }
}

/** Marks a timer-driven call: it does not keep the session alive (M7). */
const BACKGROUND = { 'X-Net-Top-Background': '1' }

/**
 * Every call to the API carries `X-Net-Top: 1`: the server refuses a change
 * without it (403 csrf), since a cross-site form cannot send it.
 */
function apiFetch(path: string, init?: RequestInit) {
  return fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init?.headers as Record<string, string> | undefined),
      'X-Net-Top': '1',
    },
  })
}

let refusalListener: ((error: APIError, stale: boolean) => void) | undefined
/** Counts sign-ins on this page: a refusal of a request sent before the latest one is stale. */
let epoch = 0
/** A sign-in happened: requests still in flight belong to the old session. */
export function newEpoch(): void {
  epoch++
}

/**
 * Hears every refusal the API answers (the session store: a 401 signs out, a
 * 403 for the role goes to the status line). Returns the function that stops it.
 */
export function setRefusalListener(
  listener: (error: APIError, stale: boolean) => void,
): () => void {
  refusalListener = listener
  return () => {
    if (refusalListener === listener) refusalListener = undefined
  }
}

const refusalHooks = new Set<(error: APIError, stale: boolean) => void>()
/**
 * Hears every refusal too, beside the session's listener (M7 T7: a governance
 * refusal refetches the plans). Returns the function that stops it.
 */
export function addRefusalHook(
  hook: (error: APIError, stale: boolean) => void,
): () => void {
  refusalHooks.add(hook)
  return () => {
    refusalHooks.delete(hook)
  }
}

/** The APIError of a failed answer, with the server's sentence, code and fields. */
async function failure(response: Response, sent: number): Promise<APIError> {
  const body = await response.json().catch(() => null)
  const error = new APIError(
    response.status,
    body?.error ??
      `API request failed (${response.status}). Check the Go server is running.`,
    Array.isArray(body?.conflicts) ? body.conflicts : undefined,
    body?.usage && typeof body.usage === 'object' ? body.usage : undefined,
  )
  if (typeof body?.code === 'string') error.code = body.code
  if (body?.fields && typeof body.fields === 'object')
    error.fields = body.fields
  refusalListener?.(error, sent !== epoch)
  refusalHooks.forEach((hook) => hook(error, sent !== epoch))
  return error
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const sent = epoch
  const response = await apiFetch(path, init)
  if (!response.ok) throw await failure(response, sent)
  return response.json() as Promise<T>
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

/** A call answered with no body (204). */
async function noContent(path: string, init?: RequestInit): Promise<void> {
  const sent = epoch
  const response = await apiFetch(path, init)
  if (!response.ok) throw await failure(response, sent)
}

function contextQuery(context: Context, planID?: string, revision?: string) {
  const query = new URLSearchParams({ context })
  if (context === 'planned' && planID) query.set('planId', planID)
  if (revision) query.set('expectedRevision', revision)
  return query.toString()
}
/** Who is signed in (M7); `background` for the minute's check, so it keeps no session alive. */
export const getSession = (background = false, signal?: AbortSignal) =>
  request<Session>('/session', {
    signal,
    ...(background ? { headers: BACKGROUND } : {}),
  })
/** Sign in; the answer sets the session cookie. A wrong password is 401 `bad_credentials`. */
export const signIn = (username: string, password: string) =>
  request<Session>('/session', json('POST', { username, password }))
export const signOut = () => noContent('/session', { method: 'DELETE' })
/** One's own password; `current` may be left out only while a new one is required. */
export const changePassword = (password: string, current?: string) =>
  noContent(
    '/session/password',
    json('PUT', current === undefined ? { password } : { password, current }),
  )
/** Merges the fields sent into the account's settings; answers them all. */
export const saveSettings = (settings: AccountSettings) =>
  request<AccountSettings>('/session/settings', json('PUT', settings))

/** Every account (Admins only), by display name. */
export const getUsers = (signal?: AbortSignal) =>
  request<User[]>('/users', { signal })
/** A new account; its first password must be changed at the first sign-in. */
export const createUser = (input: {
  username: string
  displayName: string
  role: Role
  password: string
}) => request<User>('/users', json('POST', input))
/** A role, a display name, or active: one change per call from the page. */
export const updateUser = (
  id: string,
  change: { displayName?: string; role?: Role; active?: boolean },
) => request<User>(`/users/${encodeURIComponent(id)}`, json('PATCH', change))
/** An Admin's reset: the user is signed out and chooses a new password at the next sign-in. */
export const resetUserPassword = (id: string, password: string) =>
  noContent(
    `/users/${encodeURIComponent(id)}/password`,
    json('POST', { password }),
  )
/** One page of the audit trail, newest first (`features/audit/query` builds the query). */
export const getAudit = (params: URLSearchParams, signal?: AbortSignal) =>
  request<AuditPage>(`/audit?${params.toString()}`, { signal })

/** The API's health and environment; the header reads the environment once. */
export const getHealth = (signal?: AbortSignal) =>
  request<Health>('/health', { signal })
export const getSnapshot = (
  context: Context,
  signal?: AbortSignal,
  planID?: string,
) => request<Snapshot>(`/topology?${contextQuery(context, planID)}`, { signal })
export const trace = (
  context: Context,
  body: TraceRequest,
  planID?: string,
  revision?: string,
) =>
  request<TraceResult>(`/traces?${contextQuery(context, planID, revision)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

/** Every plan; `background` for the minute's refresh of Requested drafts (it keeps no session alive). */
export const getPlans = (signal?: AbortSignal, background = false) =>
  request<Plan[]>('/plans', {
    signal,
    ...(background ? { headers: BACKGROUND } : {}),
  })
export const createPlan = (name: string, expectedBaseRevision: string) =>
  request<Plan>('/plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, expectedBaseRevision }),
  })
export const sendPlanCommand = (id: string, command: PlanCommand) =>
  request<Plan>(`/plans/${encodeURIComponent(id)}/commands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
/**
 * Record a draft as installed. `note` (1–500 characters) is required; Recorded
 * by is the signed-in account (M7), so no name is sent.
 */
export const recordPlan = (
  id: string,
  expectedRevision: string,
  note: string,
) =>
  request<RecordResult>(`/plans/${encodeURIComponent(id)}/record`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedRevision, note }),
  })
const planStep = (id: string, step: string, body: object) =>
  request<Plan>(`/plans/${encodeURIComponent(id)}/${step}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
/** Request approval of one's own draft as it is at `expectedRevision` (M7). */
export const requestApproval = (
  id: string,
  expectedRevision: string,
  note?: string,
) =>
  planStep(
    id,
    'request',
    note === undefined ? { expectedRevision } : { expectedRevision, note },
  )
/** Withdraw one's own approval request (M7). */
export const withdrawRequest = (id: string) => planStep(id, 'withdraw', {})
/** Send a requested draft back to its owner with a note (an Editor, M7). */
export const sendBack = (id: string, note: string) =>
  planStep(id, 'send-back', { note })
/** Take over a draft whose owner was deactivated or is no longer a Planner (an Editor, M7). */
export const takeOver = (id: string) => planStep(id, 'take-over', {})
/**
 * Undo or drop one change of a draft, named by a conflict's `change` key or a
 * summary line's key. Allowed on a stale draft.
 */
export const removeChange = (
  id: string,
  expectedRevision: string,
  key: string,
) =>
  request<RemoveChangeResult>(`/plans/${encodeURIComponent(id)}/commands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'remove_change',
      expectedRevision,
      change: { key },
    }),
  })
/**
 * Applies 1–500 commands in order, all or nothing, with one revision bump. The
 * answer lists the IDs the server allocated, one per command ("" for commands
 * that create nothing). A failing command is a 422 that names its 1-based
 * position and why; nothing is saved then.
 */
export const sendBatch = (
  id: string,
  expectedRevision: string,
  commands: BatchCommand[],
) =>
  request<BatchResult>(`/plans/${encodeURIComponent(id)}/commands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'batch',
      expectedRevision,
      batch: { commands },
    }),
  })
/** Read-only check of a draft against the current installed topology. */
export const checkPlan = (id: string, background = false) =>
  request<CheckResult>(`/plans/${encodeURIComponent(id)}/check`, {
    method: 'POST',
    ...(background ? { headers: BACKGROUND } : {}),
  })
/** Recorded plans that added, moved or removed an object, newest first. */
export const recordedPlansFor = (objectId: string, signal?: AbortSignal) =>
  request<Plan[]>(`/plans?objectId=${encodeURIComponent(objectId)}`, { signal })
/** Update draft: move a draft to the current installed revision. */
export const rebasePlan = (id: string, expectedRevision: string) =>
  request<Plan>(`/plans/${encodeURIComponent(id)}/rebase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedRevision }),
  })

export const getSiteLayout = (siteID: string, signal?: AbortSignal) =>
  request<SiteLayout>(`/sites/${encodeURIComponent(siteID)}/layout`, {
    signal,
  })
/** Last write wins per node; the server validates the node belongs to the site. */
export const saveNodePosition = (
  siteID: string,
  nodeID: string,
  position: { x: number; y: number },
) =>
  request<NodePosition>(
    `/sites/${encodeURIComponent(siteID)}/layout/nodes/${encodeURIComponent(nodeID)}`,
    json('PUT', position),
  )
export const resetSiteLayout = (siteID: string) =>
  noContent(`/sites/${encodeURIComponent(siteID)}/layout`, { method: 'DELETE' })

export const nodeRackLayoutKey = (nodeID: string) =>
  ['node-rack-layout', nodeID] as const
export const getNodeRackLayout = (nodeID: string, signal?: AbortSignal) =>
  request<NodeRackLayout>(`/nodes/${encodeURIComponent(nodeID)}/rack-layout`, {
    signal,
  })
/** Replaces the node's whole arrangement (204); the last write wins. */
export const saveNodeRackLayout = async (
  nodeID: string,
  places: RackPlace[],
) => {
  await noContent(
    `/nodes/${encodeURIComponent(nodeID)}/rack-layout`,
    json('PUT', { nodeId: nodeID, places }),
  )
}
/** After a save, the node's places are read again. */
export const rackLayoutSaved = (client: QueryClient, nodeID: string) =>
  client.invalidateQueries({ queryKey: nodeRackLayoutKey(nodeID) })
/** The saved rack places of an installed node; off for a node only in a plan. */
export const useNodeRackLayout = (nodeID: string, enabled = true) =>
  useQuery({
    queryKey: nodeRackLayoutKey(nodeID),
    queryFn: ({ signal }) => getNodeRackLayout(nodeID, signal),
    enabled,
  })
/** Saves the whole arrangement once (Done), then refreshes the read. */
export const useSaveNodeRackLayout = (nodeID: string) => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (places: RackPlace[]) => saveNodeRackLayout(nodeID, places),
    onSuccess: () => rackLayoutSaved(client, nodeID),
  })
}

/** Deletes a draft (204); a recorded plan answers 409, an unknown one 404. */
export async function deletePlan(id: string): Promise<void> {
  await noContent(`/plans/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** What uses a network: installed switches and switches added by drafts. */
export const networkUsage = (id: string) =>
  request<NetworkUsage>(`/networks/${encodeURIComponent(id)}/usage`)

/** Removes an unused network (204); in use answers 409 with `error.usage`. */
export async function deleteNetwork(id: string): Promise<void> {
  await noContent(`/networks/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export const createNetwork = (name: string, color?: string) =>
  request<Network>(
    '/networks',
    json('POST', color === undefined ? { name } : { name, color }),
  )
export const updateNetwork = (
  id: string,
  change: { name?: string; color?: string },
) =>
  request<Network>(`/networks/${encodeURIComponent(id)}`, json('PATCH', change))

export const switchModels = (signal?: AbortSignal) =>
  request<SwitchModel[]>('/switch-models', { signal })
export const createSwitchModel = (input: SwitchModelInput) =>
  request<SwitchModel>('/switch-models', json('POST', input))
export const updateSwitchModel = (id: string, input: SwitchModelInput) =>
  request<SwitchModel>(
    `/switch-models/${encodeURIComponent(id)}`,
    json('PUT', input),
  )
export async function deleteSwitchModel(id: string): Promise<void> {
  await noContent(`/switch-models/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

const FIX_PATH: Record<ChangeLogKind, string> = {
  equipment: 'equipment',
  endpoint: 'endpoints',
  link: 'links',
  site: 'sites',
  node: 'nodes',
  rack: 'racks',
}
/**
 * A direct fix of installed names and details (never topology): the server
 * writes one change-log row per changed field and keeps the topology revision,
 * so drafts stay current. 404 unknown object, 409 duplicate name, 422 invalid.
 */
export const fixInstalled = (kind: ChangeLogKind, id: string, fix: DirectFix) =>
  request<{ changes: ChangeLogEntry[] }>(
    `/installed/${FIX_PATH[kind]}/${encodeURIComponent(id)}`,
    json('PATCH', fix),
  )
/**
 * Up to 500 direct fixes of details in one request, applied in order and all
 * or nothing: any refusal (422, naming the fix by its position) writes
 * nothing. The note goes on every change-log row.
 */
export const fixInstalledMany = (fixes: DirectFixItem[], note?: string) =>
  request<{ changes: ChangeLogEntry[] }>(
    '/installed/fixes',
    json('POST', {
      fixes: fixes.map((f) => ({ ...f, kind: FIX_PATH[f.kind] })),
      ...(note === undefined ? {} : { note }),
    }),
  )
/** An object's direct fixes, newest first; `withPorts` (equipment only) adds its ports' fixes. */
export const getChangeLog = (
  kind: ChangeLogKind,
  id: string,
  signal?: AbortSignal,
  options: { withPorts?: boolean } = {},
) =>
  request<ChangeLogEntry[]>(
    `/change-log?entityKind=${kind}&entityId=${encodeURIComponent(id)}${
      options.withPorts ? '&withPorts=true' : ''
    }`,
    { signal },
  )
