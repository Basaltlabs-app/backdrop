# Backdrops

Animated themes for Claude Desktop, by BasaltLabs. Each theme is a quiet scene drawn in ordered dither that moves
slowly behind the session window while you work.

![Still Pond: two koi turning under lily pads.](previews/still-pond.png)

## Install

From Anthropic's directory, once listed: add Backdrops from the plugins page on claude.ai or in the desktop app, or
run `/plugin directory` in Claude Code. From our marketplace:

```
/plugin marketplace add Basaltlabs-app/backdrop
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

## What it does and what it keeps

It registers one command, `/backdrop`, sets the backdrop and draws the scene you chose. Each scene is an SVG that
moves by its own CSS: it runs no scripts, makes no network requests and reads no files.

To remember your choice, the plugin uses its own store on your machine. It keeps the theme name for each project,
keyed by the project's folder path, and for each session where you add `session` to the command, keyed by session id
(up to 200, oldest deleted first). Nothing leaves your machine. `/backdrop off` deletes the project's entry and the
current session's.

## Troubleshooting

- No backdrop after `/backdrop <name>`: send a message in the session; a new session shows no theme until then.
- Nothing in the terminal: expected, only Claude Desktop draws backdrops.
- The scene doesn't move: check whether reduced motion is on in your system settings.
- Other open sessions of the project pick up a change when they next start.

## Support

Help and bug reports: https://backdrop.dev/support, admin@backdrop.dev, or an issue at
https://github.com/Basaltlabs-app/backdrop/issues. Report security problems privately to admin@backdrop.dev.
Privacy: https://backdrop.dev/privacy.

MIT licensed. Made by BasaltLabs.
