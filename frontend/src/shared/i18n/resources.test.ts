import { describe, expect, it } from 'vitest'
import { enResources, heResources } from './resources'

// What the types cannot check (D62 rule 1): both languages of every namespace
// carry the same {{placeholders}} and <tags/>, no Hebrew value is empty, every
// count key has _other in both, no Hebrew prefix letter sits on a name or a
// code, and no name or code is an {{interpolation}}.

type Strings = { readonly [key: string]: string | Strings }

const flat = (o: Strings, prefix = ''): Record<string, string> =>
  Object.fromEntries(
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'string'
        ? [[prefix + k, v]]
        : Object.entries(flat(v, `${prefix}${k}.`)),
    ),
  )

const PLURAL = /_(zero|one|two|few|many|other)$/
const placeholders = (s: string) =>
  [...s.matchAll(/\{\{\s*([^,}\s]+)[^}]*\}\}/g)].map((m) => m[1]!).sort()
const tags = (s: string) =>
  [...s.matchAll(/<(\w+)\s*\/>/g)].map((m) => m[1]!).sort()
const same = (a: string[], b: string[]) => a.join(',') === b.join(',')

function resourceProblems(
  ns: string,
  enStrings: Strings,
  heStrings: Strings,
): string[] {
  const en = flat(enStrings)
  const he = flat(heStrings)
  const problems: string[] = []
  const say = (key: string, what: string) =>
    problems.push(`${ns}:${key} ${what}`)
  const bases = (o: Record<string, string>) =>
    new Set(
      Object.keys(o)
        .filter((k) => PLURAL.test(k))
        .map((k) => k.replace(PLURAL, '')),
    )
  for (const base of new Set([...bases(en), ...bases(he)]))
    if (!(`${base}_other` in en) || !(`${base}_other` in he))
      say(base, 'is a count key without _other in both languages')

  for (const [key, h] of Object.entries(he)) {
    if (!h.trim()) say(key, 'is empty in Hebrew')
    // A Hebrew _one may write the number out ("כבל אחד"): count is optional there.
    const plural = PLURAL.test(key)
    // Hebrew has only English's keys, plus a _two beside an _other (the type
    // cannot say so for an empty English object, which accepts anything).
    const e =
      en[key] ??
      (key.endsWith('_two') ? en[key.replace(/_two$/, '_other')] : undefined)
    if (e === undefined) {
      say(key, 'is not in English')
      continue
    }
    const drop = (p: string[]) => (plural ? p.filter((x) => x !== 'count') : p)
    if (!same(drop(placeholders(e)), drop(placeholders(h))))
      say(key, 'has other {{placeholders}} in Hebrew')
    if (!same(tags(e), tags(h))) say(key, 'has other <tags/> in Hebrew')
    if (/[בהוכלמש]-?<\w+\s*\/>/.test(h))
      say(key, 'puts a Hebrew prefix letter on a name or a code')
  }
  for (const [lang, o] of [
    ['en', en],
    ['he', he],
  ] as const)
    for (const [key, s] of Object.entries(o))
      if (placeholders(s).some((p) => /(name|code)s?$/i.test(p)))
        say(key, `interpolates a name or a code in ${lang}; use a <tag/>`)
  return problems
}

describe('the resources of every namespace', () => {
  it.each(Object.keys(enResources))('%s is sound in both languages', (ns) => {
    const key = ns as keyof typeof enResources
    expect(
      resourceProblems(
        ns,
        enResources[key] as Strings,
        heResources[key] as Strings,
      ),
    ).toEqual([])
  })
})

describe('the checks catch a bad sample', () => {
  it('finds every kind of mistake', () => {
    const en = {
      saved: 'Details of <name/> saved',
      free: '{{count}} free',
      cables_one: '{{count}} cable',
      cables_other: '{{count}} cables',
      racks_one: '{{count}} rack',
      named: 'Rack {{rackName}}',
      blank: 'Blank',
      inRack: 'in <rack/>',
    }
    const he = {
      saved: 'הפרטים של <code/> נשמרו',
      free: 'פנויות',
      cables_one: 'כבל אחד',
      cables_two: '{{count}} כבלים',
      cables_other: '{{count}} כבלים',
      racks_one: 'ארון אחד',
      named: 'ארון {{rackName}}',
      blank: ' ',
      inRack: 'ב-<rack/>',
      onlyHebrew: 'רק בעברית',
      free_two: 'שתיים פנויות',
    }
    expect(resourceProblems('bad', en, he).sort()).toEqual(
      [
        'bad:blank is empty in Hebrew',
        'bad:free has other {{placeholders}} in Hebrew',
        'bad:inRack puts a Hebrew prefix letter on a name or a code',
        'bad:onlyHebrew is not in English',
        'bad:free_two is not in English',
        'bad:free is a count key without _other in both languages',
        'bad:named interpolates a name or a code in en; use a <tag/>',
        'bad:named interpolates a name or a code in he; use a <tag/>',
        'bad:racks is a count key without _other in both languages',
        'bad:saved has other <tags/> in Hebrew',
      ].sort(),
    )
  })

  it('a Hebrew _one that writes the number out is fine', () => {
    expect(
      resourceProblems(
        'ok',
        { n_one: '{{count}} cable', n_other: '{{count}} cables' },
        { n_one: 'כבל אחד', n_two: 'שני כבלים', n_other: '{{count}} כבלים' },
      ),
    ).toEqual([])
  })
})
