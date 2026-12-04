// Tests for the Backdrops plugin's hooks: `node tools/run-plugin-tests.mjs`. It runs `claude plugin test` on a copy of
// plugins/backdrops with this file in the copy's tests/ folder, so the tests never ship with the plugin. The CLI loads
// the plugin's hooks itself, under its manifest name.
import { describe, expect, mock, test } from 'claude-code/testing'

const IDS = ['still-pond', 'coastal', 'pine-hollow', 'dusk-crescent', 'fall-fox', 'blossom-dawn', 'firefly-meadow']

const backdrop = (plugin: string, scene: string) => ({
  component: 'Backdrop' as const,
  surface: 'desktop' as const,
  requestId: 'backdrop',
  viewport: { columns: 160, rows: 48 },
  props: { plugin, scene, glass: false },
})

const run = (args: string) => ({ command: 'backdrop', args, origin: { kind: 'composer' as const } })

type On = Parameters<Parameters<typeof test>[1]>[1]

function world(on: On) {
  const commands: string[] = []
  const store = mock.store(on, {})
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => {
    commands.push(e.name)
    return { value: { command: e.name } }
  })
  on('session.id', () => ({ value: 'abc' }))
  on('session.root', () => ({ value: '/work/project' }))
  on('theme.set', () => ({ value: { isDrawn: true } }))
  on('theme.clear', () => ({ value: undefined }))
  on('ui.render', () => ({ type: 'Text', children: ['not ours'] }))
  return { commands, store }
}

describe('Backdrops', () => {
  test('registers /backdrop on start', async ($, on) => {
    const w = world(on)
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work/project' })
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

  test('/backdrop <name> applies a theme to the project', async ($, on) => {
    world(on)
    const out = await $.command.run(run('koi'))
    expect((out as { text?: string }).text).toBe('Still Pond applied to this project.')
  })
})
