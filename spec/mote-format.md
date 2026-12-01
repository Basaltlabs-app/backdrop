# The .mote format

A Mote is a small pixel companion that sits in the corner of the Backdrop desktop app and reacts to what Claude is
doing. A `.mote` file is a Mote as pictures: square PNG frames for each mood, played at a frame rate. No code, so a
shared Mote can only ever draw.

Make one in the Mote Maker on backdrop.dev (Motes page), with any AI (see `skills/make-a-mote/SKILL.md`), or by hand.

## The file

One JSON object, UTF-8, with exactly these six fields and nothing else:

| Field | Type | Rule |
|---|---|---|
| `format` | string | Always `backdrop-mote/1`. |
| `name` | string | 1 to 40 characters, not only spaces. |
| `author` | string | Up to 40 characters. May be empty. Shown as written; the registry lists your GitHub login as the maker. |
| `size` | number | Frame width and height in pixels: one of 24, 32, 48 or 64. |
| `fps` | number | Frames per second, 1 to 30. The speed for every mood without its own. |
| `moodFps` | object | Optional. A speed for some moods: keys are mood keys, values 1 to 30, for example `{ "sleep": 3 }`. |
| `moods` | object | Exactly the six moods below, each a list of frames. |

Each mood is a list of 1 to 240 frames. Every frame is a PNG data URL: a string that starts with
`data:image/png;base64,` followed by the PNG file in base64. Each PNG must be exactly `size` by `size` pixels (the
width and height in its IHDR header). Use transparency for the background: the app draws the Mote over the desktop.

All frame strings together may be at most 4,000,000 characters (about 4 MB). Small pixel art is far below that. One frame may be at most 65,536 characters (64 KB), since the first idle frame is copied into the index as the preview.

## The moods

| Key | Label | Shows | Plays |
|---|---|---|---|
| `idle` | Idle | Nothing going on. Breathing, blinking. | Loops |
| `busy` | Working | Claude is working. Loops while it lasts. | Loops |
| `waiting` | Needs you | A question or a permission prompt is waiting. | Loops |
| `done` | Done | The turn ended. Plays once, then back to idle. | Once, holds the last frame |
| `error` | Error | The turn ended on an error. Plays once. | Once, holds the last frame |
| `sleep` | Asleep | A while without activity. | Loops |

Every mood needs at least one frame. If a mood has nothing of its own, copy Idle's frames into it. The first Idle
frame is the Mote's picture in the gallery, so make it a good one.

Tips: 2 to 12 frames a mood is plenty. Keep the Mote in the same spot across a mood's frames so loops do not jump.
Draw with whole pixels, no anti-aliasing: the app scales frames up with sharp edges.

## A minimal file

One blank frame per mood, size 24. Valid, but invisible: replace the frames with your drawings.

```json
{
  "format": "backdrop-mote/1",
  "name": "Pebble",
  "author": "Mira",
  "size": 24,
  "fps": 8,
  "moods": {
    "idle": ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAAGElEQVR4nO3BAQ0AAADCoPdP7ewBFAAANwkYAAHw0wEXAAAAAElFTkSuQmCC"],
    "busy": ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAAGElEQVR4nO3BAQ0AAADCoPdP7ewBFAAANwkYAAHw0wEXAAAAAElFTkSuQmCC"],
    "waiting": ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAAGElEQVR4nO3BAQ0AAADCoPdP7ewBFAAANwkYAAHw0wEXAAAAAElFTkSuQmCC"],
    "done": ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAAGElEQVR4nO3BAQ0AAADCoPdP7ewBFAAANwkYAAHw0wEXAAAAAElFTkSuQmCC"],
    "error": ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAAGElEQVR4nO3BAQ0AAADCoPdP7ewBFAAANwkYAAHw0wEXAAAAAElFTkSuQmCC"],
    "sleep": ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAAGElEQVR4nO3BAQ0AAADCoPdP7ewBFAAANwkYAAHw0wEXAAAAAElFTkSuQmCC"]
  }
}
```

`spec/example.mote` is a full one: the Backdrop dither Mote at 24 px, 12 frames a mood.

## Check a file

```
node scripts/validate-mote.mjs my.mote
```

It prints `ok`, or one sentence saying what is wrong. It needs Node 22 or later and nothing else. The same check runs
on every pull request.

## Publish it

Add it as `motes/<your GitHub login>/<name>.mote` in a pull request to this repo. `<name>` is 2 to 40 lowercase
letters, digits or dashes, for example `motes/mira/pebble.mote`. After a person reviews and merges it, it shows up on
backdrop.dev and in the desktop app.
