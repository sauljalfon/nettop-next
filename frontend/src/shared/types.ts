// Mirrors api/openapi.yaml. Generate these when the write contract stabilizes.
export type Context = 'installed' | 'planned'

/** The environment the API was started with (APP_ENV). */
export type AppEnvironment = 'dev' | 'test' | 'prod'

/** GET /api/health. */
export interface Health {
  status: string
  storage: string
  environment: AppEnvironment
  /** How the deployment serves HTTPS (e.g. "self-signed"); missing when not told. */
  tls?: string
}

/** An account's role; each has everything of the one before it. */
export type Role = 'viewer' | 'planner' | 'editor' | 'admin'

/** What a role may do beyond reading (GET /api/session's `can`). */
export type Ability = 'plan' | 'fix' | 'record' | 'admin'

/** The account's own settings; a missing field keeps the app's default. */
export interface AccountSettings {
  theme?: 'light' | 'dark' | 'auto'
  language?: 'en' | 'he'
  numbering?: 'pairs' | 'pigtails'
}

/** Who is signed in. */
export interface SessionUser {
  id: string
  username: string
  displayName: string
  role: Role
  /** Until a new password is chosen only the session routes answer. */
  mustChangePassword: boolean
}

/** GET /api/session, and the answer of POST /api/session (sign-in). */
export interface Session {
  user: SessionUser
  settings: AccountSettings
  can: Ability[]
  /** Only in the sign-in's answer, when the user signed in before. */
  previousSignInAt?: string
}

/** GET /api/users (Admins only). */
export interface User {
  id: string
  username: string
  displayName: string
  role: Role
  active: boolean
  lastSignInAt?: string
  createdAt: string
}

export type AuditKind =
  'fix' | 'approval' | 'record' | 'network' | 'model' | 'user'

/** One audit entry; `actor` null is the server command (cmd/db). */
export interface AuditRow {
  id: number
  at: string
  actor: { id: string; displayName: string } | null
  kind: AuditKind
  action: string
  objectKind: string
  objectId: string
  objectLabel: string
  details: Record<string, unknown>
}

/** GET /api/audit: one page, newest first. */
export interface AuditPage {
  entries: AuditRow[]
  /** The `before` cursor of the next page; missing on the last. */
  next?: number
  matching: number
  total: number
}

export interface Placement {
  equipmentId: string
  rackId: string
  unit: number
  /** The half of the unit the device takes; absent for the whole width (move_equipment: the destination's half). */
  half?: 'left' | 'right'
}
/** IDs of installed objects a plan removes (omitted lists are empty). */
export interface Removals {
  equipment?: string[]
  links?: string[]
  racks?: string[]
  nodes?: string[]
  sites?: string[]
}
/** Kind switch: switch, router, firewall, server or other; kind panel: panel or lancast. */
export type DeviceType =
  'switch' | 'router' | 'firewall' | 'server' | 'other' | 'panel' | 'lancast'
/** The type of a rack item (kind rack_item). */
export type RackItemType = 'ups' | 'pdu' | 'shelf' | 'cable-manager' | 'other'
/**
 * Optional details of an object (step 11). Flat optional strings; absent means
 * not set. Descriptive data only: nothing that follows continuity reads them.
 * Value sets: equipment status active/inactive/maintenance; port type
 * copper/fiber; port state available/reserved/disabled/faulty; cable status
 * active/inactive/testing; rack type standard/wall-mount/open-frame. Text is at
 * most 200 characters (1,000 for description and notes); ipAddress is IPv4 or
 * IPv6; serialNumber is unique among filled values, ignoring case.
 */
export interface EquipmentDetails {
  manufacturer?: string
  model?: string
  serialNumber?: string
  ipAddress?: string
  status?: 'active' | 'inactive' | 'maintenance'
  description?: string
  /** Rack items only (required on one). Leaving 'other' must send itemText: ''. */
  itemType?: RackItemType
  /** Rack items only: what it is, 1–100 characters; required for 'other', empty otherwise. */
  itemText?: string
  /** Other devices only: what it is, 1–100 characters. */
  deviceText?: string
}
export interface PortDetails {
  portType?: 'copper' | 'fiber'
  /** Free text; RJ45, LC, SC, ST, SFP, SFP+ and QSFP are suggestions. */
  connector?: string
  /** Free text such as "10G". */
  speed?: string
  state?: 'available' | 'reserved' | 'disabled' | 'faulty'
  description?: string
}
/** Cables only; a bridge carries none. */
export interface CableDetails {
  label?: string
  status?: 'active' | 'inactive' | 'testing'
  notes?: string
}
export interface PlaceDetails {
  location?: string
  description?: string
}
export interface RackDetails extends PlaceDetails {
  rackType?: 'standard' | 'wall-mount' | 'open-frame'
}
/**
 * The `details` payload of a command: any subset of the detail fields. An empty
 * string clears a field; an unknown name is a 400, a field that does not apply
 * to the object a 422.
 */
export type Details = EquipmentDetails &
  PortDetails &
  CableDetails &
  RackDetails

/** change_log's entity kinds (singular); the PATCH path uses the plural. */
export type ChangeLogKind =
  'equipment' | 'endpoint' | 'link' | 'site' | 'node' | 'rack'

/** One field changed by a direct fix (GET /change-log, PATCH /installed/...). */
export interface ChangeLogEntry {
  id: number
  at: string
  entityKind: ChangeLogKind
  entityId: string
  field: string
  oldValue: string
  newValue: string
  note?: string
  /** Who made the fix; absent before accounts or for the server command (M7). */
  user?: UserRef
}

/** An account by its ID and its current display name (M7). */
export interface UserRef {
  id: string
  displayName: string
}

/** A draft's approval state; absent on a plain draft and on every recorded plan. */
export interface Approval {
  state: 'requested' | 'sent_back'
  requestedAt?: string
  requestNote?: string
  sentBackBy?: UserRef
  sentBackAt?: string
  sentBackNote?: string
}

/**
 * What the signed-in user may do with a plan, computed by the server per
 * request. `reasons` holds one refusal per action that is off, keyed like the
 * flags. `reason` is the code of the first refused of the actions that matter
 * most to this user (a Viewer or Planner: edit, then request; an Editor or
 * Admin: record, then edit, then request); absent when none of those is off.
 * It need not explain the first button: for a button's own reason, read
 * `reasons`.
 */
export interface PlanAllowed {
  edit: boolean
  rebase: boolean
  request: boolean
  withdraw: boolean
  sendBack: boolean
  record: boolean
  delete: boolean
  takeOver: boolean
  reason?: string
  reasons: Partial<Record<PlanAction, PlanRefusal>>
}

/** The actions of a plan, as `PlanAllowed` names them. */
export type PlanAction =
  | 'edit'
  | 'rebase'
  | 'request'
  | 'withdraw'
  | 'sendBack'
  | 'record'
  | 'delete'
  | 'takeOver'

/** Why one action is off: a stable code, the English sentence, its names. */
export interface PlanRefusal {
  code: string
  message: string
  /** owner (draft_waiting, draft_owner, owner_active) or need (role). */
  fields?: Record<string, string>
}

/**
 * A direct fix of an installed object: its name (a switch port's label) and
 * detail fields only, never topology. An empty string clears a detail.
 */
export interface DirectFix {
  name?: string
  details?: Details
  /** A switch port's group, 1–8 (endpoint fixes; the port needs a position). */
  portGroup?: number
  note?: string
}

/** One fix of POST /installed/fixes: details, and a switch port's name and group. */
export interface DirectFixItem {
  kind: ChangeLogKind
  id: string
  /** A switch port's new name: for ports (kind endpoint) only; other kinds are renamed one at a time. */
  name?: string
  details?: Details
  /** A switch port's group, 1–8 (endpoints with a position only). */
  portGroup?: number
}

/** Up to 500 direct fixes applied in order, all or nothing. */
export interface DirectFixMany {
  fixes: DirectFixItem[]
  note?: string
}

/** update_details changes on objects the plan adds, one entry per object. */
export interface DetailUpdate {
  id: string
  details: Details
}

/** The proposed name of one piece of equipment the plan adds (rename_equipment). */
export interface Rename {
  id: string
  name: string
}

export interface Plan {
  id: string
  name: string
  baseRevision: string
  revision: string
  /** A recorded plan is read-only and keeps its note as the record. */
  status: 'draft' | 'recorded'
  recordedAt?: string
  recordNote?: string
  /**
   * The name shown as Recorded by: typed before accounts (M7), the recording
   * account's display name since.
   */
  recordedBy?: string
  /** The draft's owner; absent on a plan from before accounts. */
  createdBy?: UserRef
  approval?: Approval
  /** Who requested approval; kept after recording. */
  requestedBy?: UserRef
  recordedByUser?: UserRef
  allowed?: PlanAllowed
  /**
   * Names of the objects the plan touches, by ID (equipment, racks, nodes, sites,
   * endpoints, removed cables), kept by the server so lines read in names even
   * for objects Installed no longer has. Absent on plans saved before labels.
   */
  labels?: Record<string, string>
  /** Proposed containers, applied before equipment. */
  sites?: Site[]
  nodes?: LocationNode[]
  racks?: Rack[]
  equipment: Equipment[]
  /** Moves of installed equipment, by ID only. */
  placements?: Placement[]
  removals?: Removals
  /** Legacy: plans saved before placements; read-only, never written. */
  updates?: Equipment[]
  subpanels: Subpanel[]
  endpoints: Endpoint[]
  links: Link[]
  /** update_details entries (undo with remove_change key update_details:<id>). */
  details?: DetailUpdate[]
  /** rename_equipment entries (undo with remove_change key rename_equipment:<id>). */
  renames?: Rename[]
  /** The networks beyond networkId of the routers and firewalls the plan adds (absent on plans saved before 2b). */
  equipmentNetworks?: { equipmentId: string; networkId: string }[]
  /** set_networks entries of installed routers and firewalls (undo with remove_change key set_networks:<id>). */
  networkChanges?: NetworkChange[]
}

/** The networks an installed router or firewall is on after the plan, in the networks' order. */
export interface NetworkChange {
  equipmentId: string
  networkIds: string[]
}

export interface EquipmentInput {
  name: string
  kind: 'switch' | 'panel' | 'rack_item'
  /** Left out for a router, firewall, server, other device or Lancast, the role comes from the type. */
  role?: 'access' | 'aggregation' | 'backbone' | 'passive' | 'none'
  /** A switch's network (also accepted for any one-network device). */
  networkId?: string
  /** Kind switch: switch (default), router, firewall, server or other; kind panel: panel (default) or lancast. */
  deviceType?: DeviceType
  /** What an Other device is, 1–100 characters; required for it and only for it. */
  deviceText?: string
  /** A router's or firewall's networks (one or more, all equal); every other active device takes exactly one (this or networkId). */
  networkIds?: string[]
  /** Left or right half of the unit, for a 1U device; absent for the whole width. */
  half?: 'left' | 'right'
  rackId: string
  unit: number
  height: number
  /** Switch ports (1–96) or panel positions (1–48). A switch given portGroups leaves it out. */
  portCount?: number
  /**
   * Switches only, 1–8 groups: the ports are named and described in groups. Ports
   * get position 1…N in group order and portGroup 1…G. Without them a switch
   * has one group, "Port {n}".
   */
  portGroups?: PortGroupInput[]
  details?: EquipmentDetails
}

/** Count ports named by `names` (exactly one "{n}"), numbered from `start` (default 1). */
export interface PortGroupInput {
  /** With names (a pattern with one "{n}"). */
  count?: number
  names?: string
  start?: number
  /** Or the labels as they are, instead of count and names (Duplicate copies a group this way). */
  labels?: string[]
  details?: Pick<PortDetails, 'portType' | 'connector' | 'speed'>
}

export interface HDFInput {
  name: string
  rackId: string
  unit: number
  /** Chassis height in rack units; independent of rows. */
  height: number
  /** Grid rows, 1–32; creates 4 subpanels, 24 positions per row. */
  rows: number
  /** Details of the HDF itself. */
  details?: EquipmentDetails
}

export type PlanCommand =
  | {
      type: 'add_equipment'
      expectedRevision: string
      equipment: EquipmentInput
    }
  | {
      type: 'add_hdf'
      expectedRevision: string
      hdf: HDFInput
    }
  | {
      type: 'add_cable'
      expectedRevision: string
      cable: { a: string; b: string; details?: CableDetails }
    }
  | {
      type: 'move_equipment'
      expectedRevision: string
      placement: Placement
    }
  | {
      type: 'add_site'
      expectedRevision: string
      site: { name: string; details?: PlaceDetails }
    }
  | {
      type: 'add_node'
      expectedRevision: string
      node: { siteId: string; name: string; details?: PlaceDetails }
    }
  | {
      type: 'add_rack'
      expectedRevision: string
      /** units 1–60 */
      rack: {
        nodeId: string
        name: string
        units: number
        details?: RackDetails
      }
    }
  /**
   * Sets or clears details of an object the plan adds (including a proposed
   * equipment's ports); undone by remove_change with update_details:<id>. An
   * installed object is refused (422): installed details are changed by a
   * direct fix.
   */
  | {
      type: 'update_details'
      expectedRevision: string
      target: { id: string }
      details: Details
    }
  /**
   * Renames equipment the plan adds; undone by remove_change with
   * rename_equipment:<id>. Installed equipment is refused (422): it is renamed
   * by a direct fix.
   */
  | {
      type: 'rename_equipment'
      expectedRevision: string
      target: { id: string }
      name: string
    }
  /**
   * The networks of a router or firewall (installed or added by the plan), in
   * any order; the first in the networks' order becomes its networkId. Undo with
   * remove_change key set_networks:<id>. Not allowed in a batch.
   */
  | {
      type: 'set_networks'
      expectedRevision: string
      target: { id: string }
      networkIds: string[]
    }
  /**
   * Removes one change of a draft by the key Check reports, with the changes
   * that depend on it. The one command a stale draft accepts. Answers with
   * RemoveChangeResult (use removeChange in api.ts).
   */
  | {
      type: 'remove_change'
      expectedRevision: string
      change: { key: string }
    }
  /**
   * 1–500 commands applied in order, all or nothing, with one revision bump
   * (use sendBatch in api.ts; the answer is BatchResult). No nesting, no
   * remove_change, and a command cannot refer to an object the batch creates.
   */
  | {
      type: 'batch'
      expectedRevision: string
      batch: { commands: BatchCommand[] }
    }
  /** target.id is an equipment ID (delete_equipment), a cable ID (disconnect_cable), or a rack, node or site ID that must be empty after the plan. */
  | {
      type:
        | 'delete_equipment'
        | 'disconnect_cable'
        | 'delete_rack'
        | 'delete_node'
        | 'delete_site'
      expectedRevision: string
      target: { id: string }
    }
export interface Equipment extends EquipmentDetails {
  id: string
  name: string
  kind: 'switch' | 'panel' | 'hdf' | 'rack_item'
  role: string
  networkId?: string
  rackId: string
  unit: number
  height: number
  /** Absent on an HDF and a rack item; rows from before 2b read as switch or panel. */
  deviceType?: DeviceType
  /** The half of the unit a 1U device takes; absent for the whole width. */
  half?: 'left' | 'right'
}
export interface Subpanel {
  id: string
  equipmentId: string
  row: number
  column: 'A' | 'B' | 'C' | 'D'
}
export interface Network {
  id: string
  name: string
  /** Lowercase #rrggbb, stored. */
  color: string
}
/** What keeps a network from being removed (active devices, a router or firewall by any of its networks, a draft's set_networks too; recorded plans never count). */
export interface NetworkUsage {
  installed: number
  drafts: { planId: string; name: string; switches: number }[]
}
/** A group of a model's ports: count and names, never the labels form. */
export type ModelPortGroup = Omit<PortGroupInput, 'labels'>
/** Library data (D51), never topology: what a switch copies when it is added. */
export interface SwitchModelInput {
  name: string
  manufacturer: string
  height: number
  /** What the model creates; omitted is a switch. A Lancast has no models. */
  deviceType?: 'switch' | 'router' | 'firewall' | 'server' | 'other'
  /** What an Other device is (required for it, 1–100 characters). */
  deviceText?: string
  portGroups: ModelPortGroup[]
}
export interface SwitchModel extends SwitchModelInput {
  id: string
}
/** Saved arrangement of a node card on its site's Physical screen. */
export interface NodePosition {
  nodeId: string
  x: number
  y: number
}
/** Only nodes the user has moved have a position. */
export interface SiteLayout {
  siteId: string
  positions: NodePosition[]
}
/** Where a rack stands in its node's room: a row from 1, a column 1–5. */
export interface RackPlace {
  rackId: string
  row: number
  col: number
}
/** Only racks the user has arranged have a place; by row, then column. */
export interface NodeRackLayout {
  nodeId: string
  places: RackPlace[]
}
export interface Rack extends RackDetails {
  nodeId: string
  id: string
  name: string
  units: number
}
export interface Site extends PlaceDetails {
  id: string
  name: string
}
export interface LocationNode extends PlaceDetails {
  id: string
  name: string
  siteId: string
}
export interface Endpoint extends PortDetails {
  id: string
  equipmentId: string
  label: string
  subpanelId?: string
  /**
   * Panels and HDFs: the position on a side. Switches: the order of the port
   * (1…N in port group order); absent on ports saved before groups, which are
   * ordered by the number in their label. Only `side` tells a panel position
   * from a switch port.
   */
  position?: number
  side?: 'front' | 'rear'
  /** Switches: the 1-based port group; absent on ports saved before groups. */
  portGroup?: number
}
export interface Link extends CableDetails {
  id: string
  a: string
  b: string
  kind: 'cable' | 'internal'
}
export interface Snapshot {
  networks: Network[]
  subpanels: Subpanel[]
  sites: Site[]
  nodes: LocationNode[]
  context: Context
  revision: string
  site: string
  room: string
  racks: Rack[]
  equipment: Equipment[]
  endpoints: Endpoint[]
  links: Link[]
  /** The networks of a router or firewall beyond its networkId. */
  equipmentNetworks: { equipmentId: string; networkId: string }[]
}
export type TraceRequest =
  | { mode: 'point_to_point'; start: string; end: string }
  /** Find AGG / BB from every port of an active device. */
  | { mode: 'distribution'; device: string }
  /** Find AGG / BB from one exact device, panel, or HDF port. */
  | { mode: 'distribution'; start: string }
export interface Hop {
  linkId: string
  from: string
  to: string
  kind: Link['kind']
}
export interface Route {
  start: string
  end: string
  hops: Hop[]
  /** Distribution routes and mismatches only; absent for point-to-point. */
  destinationEquipmentId?: string
  destinationRole?: 'aggregation' | 'backbone'
  destinationNetworkId?: string
  /** Empty when the source network is unresolved (passive start with no access device). */
  sourceNetworkId?: string
}
export type StartOutcomeName =
  | 'reached'
  | 'mismatch'
  | 'no_destination'
  | 'disconnected'
  | 'unresolved_network'
  | 'reached_device'
export interface StartOutcome {
  endpoint: string
  outcome: StartOutcomeName
  /** Only with `reached_device`: the first active port of another device on a server's or other device's circuit. */
  reached?: string
}
export interface TraceResult {
  context: Context
  revision: string
  mode: TraceRequest['mode']
  status: 'reached' | 'unreachable'
  reason: string
  routes: Route[]
  /** Reached AGG/BB on another network; never routes. */
  mismatches: Route[]
  /** One entry per searched endpoint (distribution mode only). */
  starts: StartOutcome[]
  /** True when results were dropped at the route limit. */
  truncated: boolean
}

/** POST /plans/{id}/record: the recorded plan and the new installed revision. */
export interface RecordResult {
  plan: Plan
  installedRevision: string
}
/** One change of a draft that cannot move to the current installed topology. */
export interface PlanConflict {
  /** "<kind>:<id>", e.g. "place_equipment:panel-a" or "add_cable:cable-7". */
  change: string
  reason: string
}

/** The answer to a remove_change command. */
export interface RemoveChangeResult {
  plan: Plan
  /** Keys removed, the requested one first, then what depended on it. */
  removed: string[]
}
/** POST /plans/{id}/check: read-only. */
export interface CheckResult {
  /** The draft's base is no longer the installed revision. */
  stale: boolean
  conflicts: PlanConflict[]
}

/** A command inside a batch: any plan command that creates, moves or deletes, without its own revision. */
export type BatchCommand =
  | { type: 'add_equipment'; equipment: EquipmentInput }
  | { type: 'add_hdf'; hdf: HDFInput }
  | {
      type: 'add_cable'
      cable: { a: string; b: string; details?: CableDetails }
    }
  | { type: 'move_equipment'; placement: Placement }
  | { type: 'add_site'; site: { name: string; details?: PlaceDetails } }
  | {
      type: 'add_node'
      node: { siteId: string; name: string; details?: PlaceDetails }
    }
  | {
      type: 'add_rack'
      rack: {
        nodeId: string
        name: string
        units: number
        details?: RackDetails
      }
    }
  | { type: 'update_details'; target: { id: string }; details: Details }
  | { type: 'rename_equipment'; target: { id: string }; name: string }
  | {
      type:
        | 'delete_equipment'
        | 'disconnect_cable'
        | 'delete_rack'
        | 'delete_node'
        | 'delete_site'
      target: { id: string }
    }

/** The answer to a batch: the plan and, per command in order, the ID the server allocated ("" for commands that create nothing). */
export interface BatchResult {
  plan: Plan
  ids: string[]
}
