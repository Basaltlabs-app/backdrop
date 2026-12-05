# Backdrops

Animated themes for Claude Desktop, by BasaltLabs. Each theme is a quiet animated scene that moves
slowly behind the session window while you work.

![Still Pond: two koi turning under lily pads.](previews/still-pond.png)

## Install

From Anthropic's directory, once listed: add Backdrops from the plugins page on claude.ai or in the desktop app, or
run `/plugin directory` in Claude Code. From our marketplace:

```
/plugin marketplace add getmote/backdrop
/plugin install backdrops@backdrop
```

Installing changes nothing until you pick a theme.

## Use it

```
/backdrop still-pond
```

<!-- themes -->
| Theme | Command | Also answers to |
| --- | --- | --- |
| Still Pond | `/backdrop still-pond` | `pond`, `koi` |
| Coastal | `/backdrop coastal` | `coast` |
| Pine Hollow | `/backdrop pine-hollow` | `pine`, `snow`, `winter` |
| Dusk Crescent | `/backdrop dusk-crescent` | `dusk`, `crescent`, `moon` |
| Fall Fox | `/backdrop fall-fox` | `fox`, `fall`, `autumn` |
| Blossom Dawn | `/backdrop blossom-dawn` | `spring`, `blossom`, `rabbit` |
| Firefly Meadow | `/backdrop firefly-meadow` | `summer`, `fireflies`, `meadow` |
<!-- /themes -->

- `/backdrop <name>` applies a theme to this project. Later sessions of the project start with it.
- `/backdrop <name> session` applies it to this session only.
- `/backdrop list`, or `/backdrop` alone, names the themes and which one is on.
- `/backdrop off` clears the project's theme. `/backdrop off session` clears it for this session only.

Names ignore case.

![Fall Fox: a red fox asleep in a beech wood.](previews/fall-fox.png)

## Where it shows

Backdrops is a Claude Code mod. The scene draws behind the session window in the Code tab of Claude Desktop, once a
message has been sent in the session. The terminal, claude.ai chat and Cowork draw no backdrop. With reduced motion
turned on in your system settings, the scenes hold still.

## What it sends

Nothing. The plugin makes no network requests and sends nothing off your machine. Every call it makes goes to Claude
Code on your own computer, and each is listed under [Calls it makes](#calls-it-makes). Each scene is an SVG that moves
by its own CSS: it runs no scripts and loads nothing.

The session id is the one value that might look like it goes somewhere. It does not leave your machine: the plugin
reads it with `$.session.id` only to name an entry in its own local store, `session:` followed by the id, and that
entry is kept by Claude Code on your computer. The project's folder path is read the same way, and only its
fingerprint is stored. No other place receives either value.

## What it reads and keeps

It reads two things from Claude Code: the session's project folder and the session's id. It asks you for no value
and reads no files, settings, environment variables or credentials.

To remember your choice, it uses its own plugin store on your machine:

- for a project: the theme's name, under a 16-character fingerprint of the project's folder path. The path itself is
  not stored. Version 0.4.0 stored the path; such an entry is moved to the fingerprint the first time it is read.
- for a session where you add `session` to the command: the theme's name, or that the session has none, under the
  session's id. Up to 200 sessions, the oldest deleted first.

`/backdrop off` deletes the project's entry and the current session's.

## Hooks

Its hooks module, `hooks/register.tsx`, answers three events and nothing else:

- `session.start`: when a session starts, registers the `/backdrop` command and, if this project or session has a
  saved theme, sets that backdrop. It then hands the start on unchanged: it never alters or stops a session.
- `command.run`, for the `backdrop` command only: handles `/backdrop <name>`, `list` and `off`, sets or clears the
  backdrop and saves the choice. It never sees, runs or changes any other command.
- `ui.render`, for the `Backdrop` component only: when Claude Desktop asks this plugin for its backdrop, returns the
  scene's SVG. The request comes from Claude Desktop itself, not from another plugin, and the hook draws only when
  the request names this plugin (`backdrops`); any other request is passed on untouched. It never sees or changes
  any other part of the window.

## Calls it makes

| Call | What it does |
| --- | --- |
| `$.command.register` | Adds the `/backdrop` command. |
| `$.theme.set`, `$.theme.clear` | Set or clear this session's backdrop: the scene's name and its frosted-glass settings. |
| `$.ui.resolve` | Gets the `Svg` element Claude Desktop draws the scene with. |
| `$.session.root` | The session's project folder, used only to make the project's fingerprint. |
| `$.session.id` | The session's id, which a session-only choice is kept under. |
| `$.store.get`, `set`, `delete`, `keys` | The plugin's own local store, described above. |
| `$.ui.log` | Writes to Claude Code's debug log if the command can't be registered or a theme can't be set at start. |

No other plugin is involved, and it calls none.

## Troubleshooting

- No backdrop after `/backdrop <name>`: send a message in the session; a new session shows no theme until then.
- Nothing in the terminal: expected, only Claude Desktop draws backdrops.
- The scene doesn't move: check whether reduced motion is on in your system settings.
- Other open sessions of the project pick up a change when they next start.

## Support

Help and bug reports: https://backdrop.dev/support, admin@backdrop.dev, or an issue at
https://github.com/getmote/backdrop/issues. Report security problems privately to admin@backdrop.dev.
Privacy: https://backdrop.dev/privacy.

MIT licensed. Made by BasaltLabs.
