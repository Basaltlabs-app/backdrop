// Backdrop themes for Claude Desktop: dithered scenes behind the session window.
// Installing changes nothing. /backdrop <name> applies a theme to this project, /backdrop <name> session to this
// session only, /backdrop list (or /backdrop alone) names them, /backdrop off clears (add "session" for this session
// only). The choice is kept, so the next session of the project starts the way you left it.
//
// The module only draws: it sets a backdrop, draws its scene, registers one command and keeps the choice in its
// own store, under a fingerprint of the project's folder path and the session id. Scenes are SVG strings animated by
// their own CSS: no scripts, no network, no files read.
import type { EngineInterface, Register } from 'claude-code'

import { COASTAL } from './scenes/coastal'
import { DUSK_CRESCENT, DUSK_CRESCENT_GLASS } from './scenes/dusk-crescent'
import { FALL_FOX, FALL_FOX_GLASS } from './scenes/fall-fox'
import { PINE_HOLLOW, PINE_HOLLOW_GLASS } from './scenes/pine-hollow'
import { SPRING, SPRING_GLASS } from './scenes/spring'
import { STILL_POND } from './scenes/still-pond'
import { SUMMER, SUMMER_GLASS } from './scenes/summer'

const PLUGIN = 'backdrops'
// A project's choice is kept under a fingerprint of its folder path, never the path. 0.4.0 and before kept the path
// itself under OLD_PROJECT_PREFIX; such an entry moves to the fingerprint the first time it is read.
const PROJECT_PREFIX = 'project#'
const OLD_PROJECT_PREFIX = 'project:'
const SESSION_PREFIX = 'session:'
// How many sessions' own choices the store keeps; past it, the one written longest ago goes.
const SESSIONS_KEPT = 200

type Glass = { blur: number; tint: string; opacity: number }
type Theme = { id: string; title: string; blurb: string; names: string[]; scene: string; glass: Glass }

const THEMES: Theme[] = [
  {
    id: 'still-pond',
    title: 'Still Pond',
    blurb: 'two koi circling under lily pads',
    names: ['still pond', 'stillpond', 'pond', 'koi'],
    scene: STILL_POND,
    glass: { blur: 20, tint: '#03100E', opacity: 0.56 },
  },
  {
    id: 'coastal',
    title: 'Coastal',
    blurb: 'light rays, kelp and rising bubbles under the sea',
    names: ['coast'],
    scene: COASTAL,
    glass: { blur: 20, tint: '#021626', opacity: 0.52 },
  },
  {
    id: 'pine-hollow',
    title: 'Pine Hollow',
    blurb: 'arctic foxes in a snowy pine wood at blue hour, a shooting star now and then',
    names: ['pine', 'pines', 'snow', 'winter', 'arctic fox', 'snow fox'],
    scene: PINE_HOLLOW,
    glass: PINE_HOLLOW_GLASS,
  },
  {
    id: 'dusk-crescent',
    title: 'Dusk Crescent',
    blurb: 'pink clouds in a purple sky deepening to blue, stars and a thin crescent moon',
    names: ['dusk', 'crescent', 'moon', 'night sky', 'night'],
    scene: DUSK_CRESCENT,
    glass: DUSK_CRESCENT_GLASS,
  },
  {
    id: 'fall-fox',
    title: 'Fall Fox',
    blurb: 'a red fox asleep in a beech wood at golden hour, leaves drifting down',
    names: ['fox', 'fall', 'autumn', 'foliage'],
    scene: FALL_FOX,
    glass: FALL_FOX_GLASS,
  },
  {
    id: 'blossom-dawn',
    title: 'Blossom Dawn',
    blurb: 'a rabbit under apple blossom at dawn, petals drifting down',
    names: ['spring', 'blossom', 'rabbit', 'bunny'],
    scene: SPRING,
    glass: SPRING_GLASS,
  },
  {
    id: 'firefly-meadow',
    title: 'Firefly Meadow',
    blurb: 'fireflies over a meadow at dusk, a deer grazing',
    names: ['summer', 'fireflies', 'firefly', 'meadow', 'deer'],
    scene: SUMMER,
    glass: SUMMER_GLASS,
  },
]

/** A theme by id, title or alias, any case, spaces or dashes. */
function themeNamed(name: string): Theme | undefined {
  const key = name.trim().toLowerCase().replace(/\s+/g, ' ')
  const dashed = key.replace(/ /g, '-')
  return THEMES.find(t => t.id === dashed || t.title.toLowerCase() === key || t.names.includes(key))
}

const themeOf = (id: unknown): Theme | undefined => (typeof id === 'string' ? THEMES.find(t => t.id === id) : undefined)
const why = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** The engines this mod meets: the theme noun may be missing on older ones, which have ui.backdrop instead. */
type AnyEngine = {
  theme?: { set(args: unknown): Promise<{ isDrawn: boolean }>; clear(): Promise<unknown> }
  ui: {
    log: EngineInterface['ui']['log']
    backdrop?(args: { id: string; glass: Glass } | undefined): Promise<{ isDrawn: boolean }>
  }
}

/** True where the engine lacks the call or refuses the shape as one it does not know: then the next way is tried. */
function notThisWay(error: unknown): boolean {
  return error instanceof TypeError || (error instanceof Error && /does not know|unknown attribute/i.test(error.message))
}

/**
 * Sets a theme's backdrop by whichever call this engine takes. The newest engines read the scene's name as `scene`,
 * the ones before them as `id`; both are given first, as Anthropic's theme-examples does, then each alone, then the
 * older ui call. Each call is written out plainly in its own try.
 */
async function setBackdrop($: AnyEngine, t: Theme): Promise<{ isDrawn: boolean }> {
  try {
    const both = { backdrop: { scene: t.id, id: t.id, glass: t.glass } }
    // @ts-expect-error An engine may lack this call: see AnyEngine.
    return await $.theme.set(both)
  } catch (error) {
    if (!notThisWay(error)) throw error
  }
  try {
    const scene = { backdrop: { scene: t.id, glass: t.glass } }
    // @ts-expect-error An engine may lack this call: see AnyEngine.
    return await $.theme.set(scene)
  } catch (error) {
    if (!notThisWay(error)) throw error
  }
  try {
    const older = { backdrop: { id: t.id, glass: t.glass } }
    // @ts-expect-error An engine may lack this call: see AnyEngine.
    return await $.theme.set(older)
  } catch (error) {
    if (!notThisWay(error)) throw error
  }
  const oldest = { id: t.id, glass: t.glass }
  // @ts-expect-error An engine may lack this call: see AnyEngine.
  return await $.ui.backdrop(oldest)
}

/** Clears the backdrop by whichever call this engine has. */
async function clearBackdrop($: AnyEngine): Promise<void> {
  try {
    // @ts-expect-error An engine may lack this call: see AnyEngine.
    await $.theme.clear()
    return
  } catch (error) {
    if (!notThisWay(error)) throw error
  }
  // @ts-expect-error An engine may lack this call: see AnyEngine.
  await $.ui.backdrop(undefined)
}

/** The key this session's own choice is kept under, or nothing where the engine gives no session id. */
async function sessionKey($: EngineInterface): Promise<string | undefined> {
  try {
    const id = await $.session.id()
    return id ? `${SESSION_PREFIX}${id}` : undefined
  } catch {
    return undefined
  }
}

/**
 * 16 hex digits from a string, one way: cyrb53's mixing (bryc, public domain) carried to 64 bits. It only keeps
 * projects apart in the store; it is not meant to hide a path from someone who already guesses it.
 */
function fingerprint(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

/** This project's key, and the key 0.4.0 and before kept it under. */
async function projectKeys($: EngineInterface): Promise<{ key: string; old: string }> {
  const root = await $.session.root()
  return { key: `${PROJECT_PREFIX}${fingerprint(root)}`, old: `${OLD_PROJECT_PREFIX}${root}` }
}

/** The project's theme, moving a choice kept the old way to its fingerprint key on the way. */
async function projectTheme($: EngineInterface): Promise<Theme | undefined> {
  const { key, old } = await projectKeys($)
  const t = themeOf(await $.store.get(key))
  if (t !== undefined) return t
  const kept = await $.store.get(old)
  if (kept === undefined) return undefined
  const moved = themeOf(kept)
  if (moved !== undefined) await $.store.set(key, moved.id)
  await $.store.delete(old)
  return moved
}

/** What this session should show: its own choice where it made one (a theme or none), else its project's. */
async function chosen($: EngineInterface): Promise<{ theme: Theme | undefined; scope: 'session' | 'project' | 'none' }> {
  const own = await sessionKey($)
  if (own !== undefined) {
    const kept = await $.store.get(own)
    if (typeof kept === 'object' && kept !== null && 'theme' in kept) {
      const id = (kept as { theme: unknown }).theme
      if (id === null) return { theme: undefined, scope: 'session' }
      const t = themeOf(id)
      if (t !== undefined) return { theme: t, scope: 'session' }
    }
  }
  const t = await projectTheme($)
  return t === undefined ? { theme: undefined, scope: 'none' } : { theme: t, scope: 'project' }
}

/** Keeps this session's own choice; the key is written last so the store's order is the order of choosing. */
async function keepForSession($: EngineInterface, id: string | null): Promise<boolean> {
  const own = await sessionKey($)
  if (own === undefined) return false
  await $.store.delete(own)
  await $.store.set(own, { theme: id })
  try {
    const keys = (await $.store.keys()).filter(k => k.startsWith(SESSION_PREFIX))
    for (const old of keys.slice(0, Math.max(0, keys.length - SESSIONS_KEPT))) await $.store.delete(old)
  } catch {
    // Housekeeping only: the next choice tries again.
  }
  return true
}

async function listText($: EngineInterface): Promise<string> {
  let now: Awaited<ReturnType<typeof chosen>> = { theme: undefined, scope: 'none' }
  try {
    now = await chosen($)
  } catch {
    // Listing still works where the store cannot be read.
  }
  const lines = THEMES.map(t => {
    const mark = now.theme?.id === t.id ? (now.scope === 'session' ? '  (on, this session)' : '  (on, this project)') : ''
    const aka = t.names.filter(n => !n.includes(' ') && n !== t.id).join(', ')
    return `  ${t.id}: ${t.title}, ${t.blurb}${aka ? ` (also: ${aka})` : ''}${mark}`
  })
  return [
    'Backdrop themes:',
    ...lines,
    '/backdrop <name> applies one to this project. Add "session" for this session only.',
    '/backdrop off clears it ("off session" for this session only). Themes show in Claude Desktop.',
  ].join('\n')
}

const UNSHOWN = 'It shows in Claude Desktop, in a session where a message has been sent.'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'backdrop',
        description: 'Animated Backdrop themes. /backdrop <name> [session], /backdrop list, /backdrop off [session].',
      })
    } catch (error) {
      $.ui.log(`Backdrop: /backdrop is not available (${why(error)})`, { to: 'debug' })
    }
    // Never clears here: a start that clears would wipe another plugin's theme.
    try {
      const now = await chosen($)
      if (now.theme !== undefined) await setBackdrop($, now.theme)
    } catch (error) {
      $.ui.log(`Backdrop could not start: ${why(error)}`, { to: 'debug' })
    }
    return next(e)
  })

  // The command must be a literal string: the engine reads it from the source before running anything.
  on('command.run', { command: 'backdrop' }, async ($, e) => {
    const words = e.args.trim().split(/\s+/).filter(w => w !== '')
    const last = words.at(-1)?.toLowerCase()
    const scoped = words.length > 1 && (last === 'session' || last === 'project')
    const forSession = scoped && last === 'session'
    const name = (scoped ? words.slice(0, -1) : words).join(' ').toLowerCase()

    if (name === '' || name === 'list') return { text: await listText($) }

    if (name === 'off') {
      try {
        if (forSession) {
          await clearBackdrop($)
          const kept = await keepForSession($, null)
          return { text: kept ? 'Backdrop cleared for this session. The project keeps its theme.' : 'Backdrop cleared for now.' }
        }
        await clearBackdrop($)
        const { key, old } = await projectKeys($)
        await $.store.delete(key)
        await $.store.delete(old)
        const own = await sessionKey($)
        if (own !== undefined) await $.store.delete(own)
        return { text: 'Backdrop cleared for this project.' }
      } catch (error) {
        return { text: `The backdrop could not be cleared: ${why(error)}` }
      }
    }

    const theme = themeNamed(name)
    if (theme === undefined) {
      return { text: `No theme named "${name}". Themes: ${THEMES.map(t => t.id).join(', ')} (koi works for still-pond).` }
    }

    try {
      const set = await setBackdrop($, theme)
      if (forSession) {
        const kept = await keepForSession($, theme.id)
        const said = kept ? `${theme.title} applied to this session only.` : `${theme.title} applied for now; this session has no id to keep it under.`
        return { text: set.isDrawn === false ? `${said} ${UNSHOWN}` : said }
      }
      const { key, old } = await projectKeys($)
      await $.store.set(key, theme.id)
      await $.store.delete(old)
      const own = await sessionKey($)
      if (own !== undefined) await $.store.delete(own)
      const said = `${theme.title} applied to this project.`
      return { text: set.isDrawn === false ? `${said} ${UNSHOWN}` : said }
    } catch (error) {
      return { text: `${theme.title} could not be applied: ${why(error)}` }
    }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    // Only the desktop app has room behind the chat, and only our own scenes are drawn here.
    if (e.surface !== 'desktop' || e.props.plugin !== PLUGIN) return next(e)
    const props = e.props as { scene?: unknown; id?: unknown }
    const theme = themeOf(typeof props.scene === 'string' ? props.scene : props.id)
    if (theme === undefined) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={theme.scene} alt={`${theme.title}: ${theme.blurb}, in dither`} />
  })
}
