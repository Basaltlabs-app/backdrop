<p align="center">
  <img src="../../docs/readme/banner.png" width="100%" alt="The Backdrop wordmark in white dots with a lime cursor, over a row of scenes from our themes.">
</p>

**Backdrops** is our own set of themes for Claude Desktop: scenes we drew in house that move slowly behind the
session window while you work. Pictures of each are in the
[repo's README](../../README.md#the-themes).

## Install

```
/plugin marketplace add Basaltlabs-app/backdrop
/plugin install backdrop@backdrop
/backdrop still-pond
```

Installing changes nothing until you pick a theme.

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

## Commands

- `/backdrop <name>` applies a theme to this project. Later sessions of the project start with it.
- `/backdrop <name> session` applies it to this session only.
- `/backdrop list`, or `/backdrop` alone, names the themes and which one is on.
- `/backdrop off` clears the project's theme. `/backdrop off session` clears it for this session only.

Names ignore case. The backdrop shows behind the session window in Claude Desktop, in a session where a message has
been sent. The terminal draws no backdrop. Other open sessions of the project pick up a change when they next start.
With reduced motion turned on in your system settings, the scenes hold still.

## What it does

It sets a backdrop, draws its scene and registers one command. Each scene is an SVG that moves by its own CSS; it
runs no scripts, uses no network and reads nothing from your machine. The plugin keeps your choice in its own store,
by project folder and by session id. The rules for themes are checked in review.

MIT licensed.
