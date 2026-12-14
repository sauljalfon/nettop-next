// Every namespace's words (D62): `common` (the glossary), `errors` (the
// server's refusals by code) and one per folder, each from that folder's own
// strings.ts. Every folder is registered here once, so no later task edits
// this file or i18next.d.ts.

import * as common from './common'
import * as errors from './errors'
import * as app from '../../app/strings'
import * as shared from '../strings'
import * as details from '../../features/details/strings'
import * as environment from '../../features/environment/strings'
import * as explore from '../../features/explore/strings'
import * as find from '../../features/find/strings'
import * as frame from '../../features/frame/strings'
import * as inspector from '../../features/inspector/strings'
import * as inventory from '../../features/inventory/strings'
import * as map from '../../features/map/strings'
import * as models from '../../features/models/strings'
import * as networks from '../../features/networks/strings'
import * as patching from '../../features/patching/strings'
import * as pathfinding from '../../features/pathfinding/strings'
import * as paths from '../../features/paths/strings'
import * as physical from '../../features/physical/strings'
import * as planning from '../../features/planning/strings'
import * as settings from '../../features/settings/strings'
import * as trace from '../../features/trace/strings'

const namespaces = {
  common,
  errors,
  app,
  shared,
  details,
  environment,
  explore,
  find,
  frame,
  inspector,
  inventory,
  map,
  models,
  networks,
  patching,
  pathfinding,
  paths,
  physical,
  planning,
  settings,
  trace,
}

type Namespaces = typeof namespaces
export type Namespace = keyof Namespaces

const pick = <L extends 'en' | 'he'>(lang: L) =>
  Object.fromEntries(
    Object.entries(namespaces).map(([ns, strings]) => [ns, strings[lang]]),
  ) as { [N in Namespace]: Namespaces[N][L] }

/** The English words: also the type every key is checked against. */
export const enResources = pick('en')
export const heResources = pick('he')
