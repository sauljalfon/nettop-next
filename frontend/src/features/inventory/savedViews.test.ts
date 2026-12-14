import { describe, expect, it } from 'vitest'
import {
  VIEWS_KEY,
  createSavedViews,
  replaceQuestion,
  resolveView,
  viewNote,
  viewState,
  withoutKind,
  type SavedView,
} from './savedViews'
import { piecesText } from '../../shared/textPieces'

/** INV-14: saved views. */
class MemoryStorage {
  data = new Map<string, string>()
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => void this.data.set(k, v)
}
const view = (name: string, over: Partial<SavedView> = {}): SavedView => ({
  name,
  list: 'ports',
  search: '',
  filters: {},
  sort: { key: 'equipment', dir: 1 },
  hidden: [],
  ...over,
})
const store = (storage: unknown = new MemoryStorage()) =>
  createSavedViews(() => storage as Storage)

describe('saving and listing', () => {
  it('keeps a view under one key in the storage and reads it back', () => {
    const storage = new MemoryStorage()
    const views = store(storage)
    expect(views.list()).toEqual([])
    const v = view('Faulty ports', {
      search: 'חדר',
      filters: { state: ['faulty'], net: ['A'] },
      sort: { key: 'port', dir: -1 },
      group: 'equipment',
      hidden: ['speed'],
    })
    expect(views.save(v)).toBeUndefined()
    expect([...storage.data.keys()]).toEqual([VIEWS_KEY])
    expect(store(storage).list()).toEqual([v])
  })

  it('replaces a view saved under the same name, keeping its place', () => {
    const views = store()
    views.save(view('One'))
    views.save(view('Two'))
    views.save(view('One', { search: 'new' }))
    expect(views.list().map((v) => [v.name, v.search])).toEqual([
      ['One', 'new'],
      ['Two', ''],
    ])
  })

  it('trims the name and refuses an empty one', () => {
    const views = store()
    expect(views.save(view('   '))).toBe('Name the view')
    views.save(view('  Padded  '))
    expect(views.list()[0].name).toBe('Padded')
    views.save(view('Padded'))
    expect(views.list()).toHaveLength(1)
  })

  it('deletes a view', () => {
    const views = store()
    views.save(view('One'))
    views.save(view('Two'))
    views.remove('One')
    expect(views.list().map((v) => v.name)).toEqual(['Two'])
  })

  it('tells its subscribers, and the list is stable between changes', () => {
    const views = store()
    let calls = 0
    views.subscribe(() => calls++)
    const first = views.list()
    expect(views.list()).toBe(first)
    views.save(view('One'))
    views.remove('One')
    expect(calls).toBe(2)
    expect(views.list()).not.toBe(first)
  })

  it('seeds no examples', () => {
    expect(store().list()).toEqual([])
  })
})

describe('storage that fails', () => {
  const throwing = (where: 'get' | 'set' | 'access') => {
    const storage = new MemoryStorage()
    return {
      get getItem() {
        if (where === 'get') throw new Error('blocked')
        return storage.getItem
      },
      get setItem() {
        if (where === 'set') throw new Error('quota')
        return storage.setItem
      },
    }
  }

  it.each(['get', 'set'] as const)(
    'keeps the views for the session when %s throws',
    (where) => {
      const views = store(throwing(where))
      expect(views.save(view('One'))).toBeUndefined()
      expect(views.list().map((v) => v.name)).toEqual(['One'])
      views.remove('One')
      expect(views.list()).toEqual([])
    },
  )

  it('keeps the views for the session when the storage cannot be reached at all', () => {
    const views = createSavedViews(() => {
      throw new Error('SecurityError')
    })
    views.save(view('One'))
    expect(views.list().map((v) => v.name)).toEqual(['One'])
  })

  it('starts empty from damaged data and drops entries of the wrong shape', () => {
    const storage = new MemoryStorage()
    storage.setItem(VIEWS_KEY, '{not json')
    expect(store(storage).list()).toEqual([])
    storage.setItem(
      VIEWS_KEY,
      JSON.stringify([
        view('Good'),
        { name: 'No list' },
        { ...view('Bad list'), list: 'planets' },
        42,
        { ...view('Bad filters'), filters: { net: 'A' } },
      ]),
    )
    expect(
      store(storage)
        .list()
        .map((v) => v.name),
    ).toEqual(['Good'])
  })
})

describe('opening a view', () => {
  const values: Record<string, string[]> = {
    state: ['available', 'faulty'],
    net: ['A', 'B'],
  }
  const valuesOf = (key: string) => values[key]

  it('keeps everything that still exists', () => {
    const v = view('V', {
      search: 'x',
      filters: { state: ['faulty'], net: ['A', 'B'] },
      sort: { key: 'port', dir: -1 },
      group: 'equipment',
      hidden: ['speed', 'cable'],
    })
    expect(resolveView(v, valuesOf)).toEqual({ view: v, dropped: [] })
  })

  it('drops columns, pill values, pills, a sort and a group that no longer exist', () => {
    const v = view('Old', {
      filters: { state: ['faulty', 'retired'], net: ['Z'], colour: ['red'] },
      sort: { key: 'gone', dir: -1 },
      group: 'gone',
      hidden: ['speed', 'gone'],
    })
    const { view: r, dropped } = resolveView(v, valuesOf)
    expect(r.filters).toEqual({ state: ['faulty'] })
    expect(r.sort).toEqual({ key: 'equipment', dir: 1 })
    expect(r.group).toBeUndefined()
    expect(r.hidden).toEqual(['speed'])
    expect(dropped.length).toBeGreaterThanOrEqual(5)
  })

  it('drops a stored network from a list with no Network pill without naming it (Racks)', () => {
    const v = view('Racks', {
      list: 'racks',
      filters: { net: ['A'] },
      sort: { key: 'rack', dir: 1 },
    })
    const { view: r, dropped } = resolveView(v, () => [], ['A'])
    expect(r.filters).toEqual({})
    expect(dropped).toEqual([])
  })

  it('does not hide the first column, sort or group by a list-valued field', () => {
    const v = view('Odd', {
      list: 'equipment',
      sort: { key: 'missing', dir: 1 },
      group: 'missing',
      hidden: ['name'],
    })
    const { view: r } = resolveView(v, valuesOf)
    expect(r.hidden).toEqual([])
    expect(r.sort).toEqual({ key: 'name', dir: 1 })
    expect(r.group).toBeUndefined()
  })

  it('keeps the empty value of a pill when the list still has it', () => {
    const r = resolveView(view('E', { filters: { net: [''] } }), (k) =>
      k === 'net' ? ['A', ''] : undefined,
    )
    expect(r.view.filters).toEqual({ net: [''] })
  })

  it('drops a removed network and opens on the first network (D54)', () => {
    const v = view('Net', { filters: { net: ['gone'], state: ['faulty'] } })
    const { view: r, dropped } = resolveView(v, valuesOf, ['net-a', 'net-b'])
    expect(r.filters).toEqual({ net: ['net-a'], state: ['faulty'] })
    expect(dropped).toContainEqual({ kind: 'value', key: 'net', value: 'gone' })
  })

  it('keeps the networks that still exist and drops only the removed one', () => {
    const v = view('Net', { filters: { net: ['net-b', 'gone'] } })
    const { view: r } = resolveView(v, valuesOf, ['net-a', 'net-b'])
    expect(r.filters).toEqual({ net: ['net-b'] })
  })
})

describe('AD-03 a saved view with a Kind filter', () => {
  const MESSAGE = "A saved view's Kind filter was dropped: use Type"
  const valuesOf = (key: string) =>
    key === 'type' ? ['Switch', 'Router'] : undefined

  it('opens without the Kind pill and says so for the status line', () => {
    const r = resolveView(
      view('Old', {
        list: 'equipment',
        filters: { kind: ['Switch'], site: [] },
        sort: { key: 'name', dir: 1 },
        hidden: [],
      }),
      valuesOf,
    )
    expect(r.view.filters.kind).toBeUndefined()
    expect(r.notice).toBe(MESSAGE)
    expect(JSON.stringify(r.dropped)).not.toMatch(/kind/i)
  })

  it('opens without a hidden Kind column and says so', () => {
    const r = resolveView(
      view('Old', { list: 'equipment', hidden: ['kind', 'role'] }),
      valuesOf,
    )
    expect(r.view.hidden).toEqual(['role'])
    expect(r.notice).toBe(MESSAGE)
  })

  it('says nothing for a view without Kind', () => {
    const r = resolveView(
      view('New', { list: 'equipment', filters: { type: ['Router'] } }),
      valuesOf,
    )
    expect(r.notice).toBeUndefined()
  })
})

describe('AD-03 the cleaned view is written back, so the notice shows once', () => {
  it('a view with Kind opens with a notice once, then clean from storage', () => {
    const storage = new MemoryStorage()
    storage.setItem(
      VIEWS_KEY,
      JSON.stringify([
        view('Old', {
          list: 'equipment',
          filters: { kind: ['Switch'], site: ['x'] },
          hidden: ['kind', 'role'],
        }),
      ]),
    )
    const first = createSavedViews(() => storage as unknown as Storage)
    const opened = resolveView(first.list()[0], () => ['x'])
    expect(opened.notice).toBeDefined()
    first.save(withoutKind(first.list()[0]))
    const again = createSavedViews(() => storage as unknown as Storage)
    expect(again.list()[0].filters).toEqual({ site: ['x'] })
    expect(again.list()[0].hidden).toEqual(['role'])
    expect(resolveView(again.list()[0], () => ['x']).notice).toBeUndefined()
  })
})

describe('D64 call 5: a changed view, Update, Save as new and Replace?', () => {
  it('a view is the same until its filters, search, sort, group or columns differ', () => {
    const saved = view('Building A switches', {
      list: 'equipment',
      filters: { site: ['Main Campus'], type: ['Switch', 'Router'] },
      sort: { key: 'name', dir: 1 },
      hidden: ['ip', 'manufacturer'],
    })
    const same = {
      ...saved,
      filters: { type: ['Router', 'Switch'], site: ['Main Campus'], node: [] },
      hidden: ['manufacturer', 'ip'],
    }
    expect(viewState(same, saved)).toBe('same')
    for (const over of [
      { search: 'edge' },
      { filters: { site: ['Annex'] } },
      { sort: { key: 'name', dir: -1 as const } },
      { group: 'site' },
      { hidden: ['ip'] },
      { list: 'ports' as const },
    ])
      expect(viewState({ ...saved, ...over }, saved)).toBe('changed')
  })

  it('ignores a stored network on a list with no Network pill (Racks)', () => {
    const saved = view('R', {
      list: 'racks',
      filters: { net: ['A'] },
      sort: { key: 'rack', dir: 1 },
    })
    expect(viewState({ ...saved, filters: {} }, saved)).toBe('same')
  })

  it('Update replaces the named view in place and keeps its name', () => {
    const views = store()
    views.save(view('One'))
    views.save(view('Two'))
    expect(
      views.update('One', view('ignored', { search: 'x' })),
    ).toBeUndefined()
    expect(views.list().map((v) => [v.name, v.search])).toEqual([
      ['One', 'x'],
      ['Two', ''],
    ])
    expect(views.update('Gone', view('Gone'))).toBe(
      'That saved view no longer exists.',
    )
  })

  it('asks before a new name replaces a saved view', () => {
    const views = store()
    views.save(view('Building A switches'))
    const q = replaceQuestion(' Building A switches ', views.list())!
    expect(piecesText(q)).toBe('Replace the saved view "Building A switches"?')
    expect(q).toContainEqual({ name: 'Building A switches' })
    expect(replaceQuestion('Other', views.list())).toBeUndefined()
  })
})

describe('INV-34 the note names columns and pills in words', () => {
  it('uses the column and pill labels, never the stored keys', () => {
    const { dropped } = resolveView(
      view('Old', {
        list: 'ports',
        filters: {
          connected: ['No', 'Maybe'],
          colour: ['red'],
          net: ['net-z'],
        },
        sort: { key: 'gone', dir: -1 },
        group: 'gone',
        hidden: ['speed', 'gone'],
      }),
      (key) => (key === 'connected' ? ['No', 'Yes'] : []),
      ['net-a'],
    )
    const note = viewNote(dropped, 'ports')
    expect(piecesText(note)).toBe(
      'Left out because they no longer exist: the column gone, Connected: Maybe, the filter colour, Network: a removed network, sorting by gone, grouping by gone.',
    )
    // A value is a name: kept as its own piece.
    expect(note).toContainEqual({ name: 'Maybe' })
  })

  it('a known column that cannot be hidden is named by its label', () => {
    const { dropped } = resolveView(
      view('First', {
        list: 'equipment',
        hidden: ['name'],
        sort: { key: 'name', dir: 1 },
      }),
      () => [],
    )
    expect(piecesText(viewNote(dropped, 'equipment'))).toBe(
      'Left out because they no longer exist: the column Name.',
    )
  })

  it('says nothing when nothing was left out', () => {
    expect(viewNote([], 'ports')).toEqual([])
  })
})
