import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(__dirname, '..')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

describe('styleOrder', () => {
  it('lists every stylesheet the app imports, so none moves into a lazy chunk', () => {
    const all = files(SRC)
    const code = all.filter(
      (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
    )
    const listed = new Set(
      [
        ...readFileSync(join(SRC, 'app/styleOrder.ts'), 'utf8').matchAll(
          /^import '([^']+\.css)'/gm,
        ),
      ].map((m) => relative(SRC, resolve(SRC, 'app', m[1]))),
    )
    const imported = new Set<string>()
    for (const file of code) {
      for (const m of readFileSync(file, 'utf8').matchAll(
        /^import '(\.[^']+\.css)'/gm,
      ))
        imported.add(relative(SRC, resolve(file, '..', m[1])))
    }
    expect(imported.size).toBeGreaterThan(10)
    expect([...imported].filter((css) => !listed.has(css))).toEqual([])
  })
})
