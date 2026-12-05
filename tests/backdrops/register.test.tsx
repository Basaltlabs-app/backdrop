// Tests for the Backdrops plugin's hooks: `node tools/run-plugin-tests.mjs`. It runs `claude plugin test` on a copy of
// plugins/backdrops with this file in the copy's tests/ folder, so the tests never ship with the plugin. The CLI loads
// the plugin's hooks itself, under its manifest name.
import { describe, expect, test } from 'claude-code/testing'

const IDS = ['still-pond', 'coastal', 'pine-hollow', 'dusk-crescent', 'fall-fox', 'blossom-dawn', 'firefly-meadow']
const ROOT = '/home/someone/work/project'

const backdrop = (plugin: string, scene: string) => ({
  component: 'Backdrop' as const,
  surface: 'desktop' as const,
  requestId: 'backdrop',
  viewport: { columns: 160, rows: 48 },
  props: { plugin, scene, glass: false },
})

const run = (args: string) => ({ command: 'backdrop', args, origin: { kind: 'composer' as const } })
const START = { surface: 'desktop' as const, isInteractive: true, cwd: ROOT }

type On = Parameters<Parameters<typeof test>[1]>[1]

/** The engine around the plugin: a store in a Map (in the order keys were written), one session, one project. */
function world(on: On, kept: Record<string, unknown> = {}) {
  const commands: string[] = []
  const store = new Map<string, unknown>(Object.entries(kept))
  const shown: unknown[] = []
  // These stand in for the engine's own store and theme calls; their typed shapes are the engine's business.
  const anyOn = on as unknown as (event: string, handler: (...args: any[]) => unknown) => void
  anyOn('store.get', ($: unknown, e: { key: string }) => ({ value: store.get(e.key) }))
  anyOn('store.set', ($: unknown, e: { key: string; value: unknown }) => {
    store.delete(e.key)
    store.set(e.key, e.value)
    return { value: undefined }
  })
  anyOn('store.delete', ($: unknown, e: { key: string }) => {
    store.delete(e.key)
    return { value: undefined }
  })
  anyOn('store.keys', () => ({ value: [...store.keys()] }))
  anyOn('theme.set', ($: unknown, e: unknown) => {
    shown.push(e)
    return { value: { isDrawn: true } }
  })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => {
    commands.push(e.name)
    return { value: { command: e.name } }
  })
  on('session.id', () => ({ value: 'abc' }))
  on('session.root', () => ({ value: ROOT }))
  on('theme.clear', () => ({ value: undefined }))
  on('ui.render', () => ({ type: 'Text', children: ['not ours'] }))
  return { commands, store, shown }
}

const holdsPath = (store: Map<string, unknown>) => [...store.keys()].some(k => k.includes(ROOT))
const projectEntries = (store: Map<string, unknown>) => [...store.entries()].filter(([k]) => k.startsWith('project'))

describe('Backdrops', () => {
  test('registers /backdrop on start', async ($, on) => {
    const w = world(on)
    await $.session.start(START)
    expect(w.commands).toEqual(['backdrop'])
  })

  test('draws its scene under its own plugin name, and passes on any other', async ($, on) => {
    world(on)
    const ours = await $.ui.render(backdrop('backdrops', 'still-pond'))
    expect((ours as { type?: string }).type).toBe('Svg')
    const old = await $.ui.render(backdrop('backdrop', 'still-pond'))
    expect((old as { type?: string }).type, 'the old name is not ours any more').toBe('Text')
  })

  test('draws every theme', async ($, on) => {
    world(on)
    for (const id of IDS) {
      const tree = await $.ui.render(backdrop('backdrops', id))
      expect((tree as { type?: string }).type, id).toBe('Svg')
    }
  })

  test('/backdrop list names every theme', async ($, on) => {
    world(on)
    const out = await $.command.run(run('list'))
    const text = (out as { text?: string }).text ?? ''
    for (const id of IDS) expect(text).toContain(`  ${id}: `)
  })

  test('/backdrop <name> applies a theme to the project, kept without the folder path', async ($, on) => {
    const w = world(on)
    const out = await $.command.run(run('koi'))
    expect((out as { text?: string }).text).toBe('Still Pond applied to this project.')
    const entries = projectEntries(w.store)
    expect(entries.length).toBe(1)
    expect(entries[0][0]).toMatch(/^project#[0-9a-f]{16}$/)
    expect(entries[0][1]).toBe('still-pond')
    expect(holdsPath(w.store), 'no key holds the path').toBe(false)
  })

  test('the next session of the project starts with its theme', async ($, on) => {
    const w = world(on)
    await $.command.run(run('fox'))
    w.shown.length = 0
    await $.session.start(START)
    expect(JSON.stringify(w.shown)).toContain('"fall-fox"')
  })

  test('a choice kept by 0.4.0 under the path moves to the fingerprint and still shows', async ($, on) => {
    const w = world(on, { [`project:${ROOT}`]: 'fall-fox', 'session:other': { theme: 'coastal' } })
    await $.session.start(START)
    expect(JSON.stringify(w.shown)).toContain('"fall-fox"')
    expect(holdsPath(w.store), 'the old key is gone').toBe(false)
    const entries = projectEntries(w.store)
    expect(entries.length).toBe(1)
    expect(entries[0][1]).toBe('fall-fox')
    expect(w.store.get('session:other'), 'other sessions untouched').toEqual({ theme: 'coastal' })
    const listed = (await $.command.run(run('list'))) as { text?: string }
    expect(listed.text).toContain('fall-fox: Fall Fox')
    expect(listed.text).toContain('(on, this project)')
  })

  test('/backdrop off clears the project under either key', async ($, on) => {
    const w = world(on, { [`project:${ROOT}`]: 'fall-fox' })
    await $.command.run(run('koi'))
    w.store.set(`project:${ROOT}`, 'fall-fox')
    const out = await $.command.run(run('off'))
    expect((out as { text?: string }).text).toBe('Backdrop cleared for this project.')
    expect(projectEntries(w.store)).toEqual([])
  })
})
