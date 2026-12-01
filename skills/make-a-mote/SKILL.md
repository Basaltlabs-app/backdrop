---
name: make-a-mote
description: Make a Backdrop Mote (.mote file), a small pixel companion with a few frames for each of six moods, and check it is valid.
---

# Make a Mote

A Mote is a small pixel character that reacts to what Claude is doing: idle, working, waiting for the person, done,
error, asleep. A `.mote` file holds it as PNG frames inside JSON. The full rules are in `spec/mote-format.md` in the
Backdrop registry (github.com/Basaltlabs-app/backdrop). Read it first if you can.

## Steps

1. **Pick a size and a speed.** `size` is 24, 32, 48 or 64 pixels square. Small is easier to read: 24 or 32 suits
   most characters. `fps` is 1 to 30; 6 to 10 feels alive without being busy. A mood can have its own speed in
   `moodFps`, for example `{ "sleep": 3 }` for a slow breath.
2. **Plan each mood as a few frames.** Six moods, each 1 to 240 frames. 2 to 8 is plenty for most; a mood can loop longer with its own
   speed in `moodFps`:
   - `idle`: nothing going on. Breathing, blinking.
   - `busy`: Claude is working. A loop: bobbing, typing, spinning.
   - `waiting`: a question or permission prompt is waiting. Get attention: a wave, a raised sign.
   - `done`: the turn ended. Plays once, then holds its last frame. A small celebration.
   - `error`: the turn ended on an error. Plays once, holds the last frame. A wince, not a disaster.
   - `sleep`: a while without activity. Eyes closed, slow breathing, a "z".
   Keep the character in the same place across a mood's frames, or loops jump.
3. **Draw each frame as a pixel grid.** One string per row, one character per pixel. `.` is see-through; every other
   character is a colour from your palette. Draw at the character's own size; the script below centres it in the
   frame. Use few colours and hard edges: no anti-aliasing, no gradients.
4. **Encode PNG data URLs and assemble the JSON.** Save the script below as `make-mote.mjs`, replace the palette and
   the frames with yours, and run `node make-mote.mjs pebble.mote`. It needs Node 22 or later and no packages.
5. **Check it:** `node scripts/validate-mote.mjs pebble.mote` from a clone of the registry. It prints `ok` or one
   sentence saying what to fix. Fix and run again until it says `ok`.
6. **Publish:** open a pull request adding `motes/<your GitHub login>/<name>.mote` (name: 2 to 40 lowercase letters,
   digits or dashes). You can also open the file in the Mote Maker on backdrop.dev to touch it up by hand first.

## The script

```js
// make-mote.mjs: turns pixel grids into a .mote file. Node 22+, no packages.
//   node make-mote.mjs pebble.mote
import { crc32, deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const NAME = 'Pebble';
const AUTHOR = 'Your name';
const SIZE = 24; // 24, 32, 48 or 64
const FPS = 8; // 1 to 30

// '.' is see-through. Every other character used in a grid must be in the palette.
const PALETTE = { k: '#16161a', w: '#f2f2ee', g: '#d4ff3a', r: '#ff5a4f', z: '#8a8a99' };

// An example character: replace with your own drawings. Rows of equal length, at most SIZE by SIZE.
const blank = '..........';
const body = (eye) => [
  '...kkkk...',
  '.kkwwwwkk.',
  'kwwwwwwwwk',
  `kww${eye}ww${eye}wwk`,
  'kwwwwwwwwk',
  '.kwwwwwwk.',
  '..kkkkkk..',
];
const FRAMES = {
  idle: [body('g'), body('g'), body('g'), body('k')],
  busy: [[...body('g'), blank], [blank, ...body('g')]],
  waiting: [['....g.....', '....g.....', blank, ...body('g')], [blank, '....g.....', '....g.....', ...body('g')]],
  done: [body('g'), [blank, ...body('w')], body('w')],
  error: [body('r'), body('r')],
  sleep: [['.......z..', blank, ...body('k')], ['........z.', '.......z..', ...body('k')]],
};

// Below here: no need to change anything.
function frame(rows) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  if (h > SIZE || w > SIZE) throw new Error(`a frame is ${w}x${h}, larger than ${SIZE}`);
  const top = Math.floor((SIZE - h) / 2), left = Math.floor((SIZE - w) / 2);
  const px = Buffer.alloc(SIZE * SIZE * 4);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const hex = PALETTE[ch];
    if (!hex) throw new Error(`"${ch}" is not in the palette`);
    const i = ((top + y) * SIZE + left + x) * 4;
    px[i] = parseInt(hex.slice(1, 3), 16); px[i + 1] = parseInt(hex.slice(3, 5), 16); px[i + 2] = parseInt(hex.slice(5, 7), 16); px[i + 3] = 255;
  }));
  return png(px);
}

function png(px) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) px.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
  const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${file.toString('base64')}`;
}

const moods = {};
for (const mood of ['idle', 'busy', 'waiting', 'done', 'error', 'sleep']) moods[mood] = FRAMES[mood].map(frame);
const out = process.argv[2] ?? 'my.mote';
writeFileSync(out, `${JSON.stringify({ format: 'backdrop-mote/1', name: NAME, author: AUTHOR, size: SIZE, fps: FPS, moods })}\n`);
console.log(`wrote ${out}`);
```

## Rules to keep

- Six fields: `format` (`backdrop-mote/1`), `name` (1 to 40 characters), `author` (up to 40), `size`, `fps`,
  `moods`, plus the optional `moodFps` (mood keys to speeds 1 to 30). Nothing else in the file.
- Exactly six moods, each 1 to 240 frames, each frame a PNG data URL exactly `size` by `size` pixels.
- All frames together at most 2,000,000 characters. One frame at most 65,536.
- Pictures only. A Mote never contains code, links or anything but frames.
