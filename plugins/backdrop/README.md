# Backdrop

![The Backdrop themes](preview.png)

Animated themes for Claude Desktop from [Backdrop](https://backdrop.dev), drawn in ordered dither behind the session
window.

- **Still Pond** (`still-pond`, also `koi` or `pond`): two kohaku koi circling under lily pads, slow rings on the water.
- **Coastal** (`coastal`): light rays and caustics from the surface, kelp at the edges, bubbles rising over the sand.
- **Pine Hollow** (`pine-hollow`, also `snow` or `pine`): arctic foxes resting in a snowy pine wood at blue hour, a
  small shooting star now and then.
- **Dusk Crescent** (`dusk-crescent`, also `moon` or `dusk`): pink clouds drifting through a purple sky that deepens
  to blue, stars and a thin crescent moon.
- **Fall Fox** (`fall-fox`, also `fox` or `autumn`): a red fox asleep in a beech wood at golden hour, leaves drifting
  down.
- **Blossom Dawn** (`blossom-dawn`, also `spring` or `rabbit`): a rabbit under apple blossom at dawn, petals drifting
  down.
- **Firefly Meadow** (`firefly-meadow`, also `summer` or `fireflies`): fireflies over a meadow at dusk, a deer grazing.

## Install

```
/plugin marketplace add Basaltlabs-app/backdrop
/plugin install backdrop@backdrop
/backdrop koi
```

Installing changes nothing until you pick a theme.

## Commands

- `/backdrop <name>` applies a theme to this project. Later sessions of the project start with it.
- `/backdrop <name> session` applies it to this session only.
- `/backdrop list`, or `/backdrop` alone, names the themes and which one is on.
- `/backdrop off` clears the project's theme. `/backdrop off session` clears it for this session only.

Names ignore case. The backdrop shows behind the session window in Claude Desktop, in a session where a message has
been sent. The terminal draws no backdrop. Other open sessions of the project pick up a change when they next start.
With reduced motion turned on in your system settings, the scenes hold still.

## What it does

It sets a backdrop, draws its scene and registers one command. The scenes are SVG animated by their own CSS: no
scripts, no network, nothing read from your machine. It keeps your choice in its own store, by project folder and by
session id. The rules for themes are checked in review: a scan for anything beyond drawing, and a person who looks
at the result.

MIT licensed.
