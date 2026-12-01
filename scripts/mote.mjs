// The .mote rules. Same checks and wording as the site's validatePack (src/motePack.ts in the backdrop site repo),
// plus what the registry adds: each frame's real pixel size, and no fields or moods beyond the known ones.

export const FORMAT = 'backdrop-mote/1';
export const SIZES = [24, 32, 48, 64];
export const MAX_FRAMES = 240;
export const MAX_TOTAL = 4_000_000;
export const MAX_FRAME = 65_536; // per frame: the first idle frame is copied into index.json as the preview
export const MOODS = ['idle', 'busy', 'waiting', 'done', 'error', 'sleep'];
export const LABELS = { idle: 'Idle', busy: 'Working', waiting: 'Needs you', done: 'Done', error: 'Error', sleep: 'Asleep' };
const KEYS = ['format', 'name', 'author', 'size', 'fps', 'moodFps', 'moods'];
const PREFIX = 'data:image/png;base64,';
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** Width and height from a PNG data URL's IHDR, or null when it is not a PNG. */
export function pngSize(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(PREFIX)) return null;
  const b = Buffer.from(dataUrl.slice(PREFIX.length), 'base64');
  if (b.length < 24) return null;
  for (let i = 0; i < 8; i++) if (b[i] !== SIGNATURE[i]) return null;
  if (b.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const no = (error) => ({ ok: false, error });

/** Checks the text of a .mote file. Returns { ok: true, pack } or { ok: false, error } with one plain sentence. */
export function validateMote(text) {
  let o;
  try { o = JSON.parse(text); } catch { return no('That file is not a Mote pack.'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return no('That file is not a Mote pack.');
  if (o.format !== FORMAT) return no(`Unknown format. Expected ${FORMAT}.`);
  for (const k of Object.keys(o)) {
    if (!KEYS.includes(k)) return no(`Unknown field "${k}". A Mote pack holds only format, name, author, size, fps, moodFps and moods.`);
  }
  if (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 40) return no('The name must be 1 to 40 characters.');
  if (typeof o.author !== 'string' || o.author.length > 40) return no('The author must be up to 40 characters.');
  if (typeof o.size !== 'number' || !SIZES.includes(o.size)) return no(`Size must be one of ${SIZES.join(', ')}.`);
  if (typeof o.fps !== 'number' || o.fps < 1 || o.fps > 30) return no('Frame rate must be 1 to 30.');
  const mf = o.moodFps;
  if (mf !== undefined) {
    if (!mf || typeof mf !== 'object' || Array.isArray(mf)) return no('moodFps must be an object of moods and frame rates.');
    for (const [k, v] of Object.entries(mf)) {
      if (!MOODS.includes(k)) return no(`Unknown mood "${k}" in moodFps. The moods are idle, busy, waiting, done, error and sleep.`);
      if (typeof v !== 'number' || v < 1 || v > 30) return no(`The frame rate for ${LABELS[k]} must be 1 to 30.`);
    }
  }
  const m = o.moods;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return no('The pack has no moods.');
  for (const k of Object.keys(m)) {
    if (!MOODS.includes(k)) return no(`Unknown mood "${k}". The moods are idle, busy, waiting, done, error and sleep.`);
  }
  let total = 0;
  for (const mood of MOODS) {
    const label = LABELS[mood], f = m[mood];
    if (!Array.isArray(f) || f.length < 1 || f.length > MAX_FRAMES) return no(`${label} needs 1 to ${MAX_FRAMES} frames.`);
    for (const s of f) {
      if (typeof s !== 'string' || !s.startsWith(PREFIX)) return no(`${label} has a frame that is not a PNG.`);
      total += s.length;
    }
  }
  if (total > MAX_TOTAL) return no('The pack is over 4 MB. Use fewer or smaller frames.');
  for (const mood of MOODS) {
    const label = LABELS[mood];
    for (let i = 0; i < m[mood].length; i++) {
      const d = pngSize(m[mood][i]);
      if (m[mood][i].length > MAX_FRAME) return no(`${label} frame ${i + 1} is over 64 KB. Pixel art at this size never is: save it without extra data.`);
      if (!d) return no(`${label} frame ${i + 1} is not a readable PNG.`);
      if (d.w !== o.size || d.h !== o.size) return no(`${label} frame ${i + 1} is ${d.w}x${d.h}, expected ${o.size}x${o.size}.`);
    }
  }
  const moods = {};
  for (const mood of MOODS) moods[mood] = m[mood].slice();
  return { ok: true, pack: { format: FORMAT, name: o.name.trim(), author: o.author.trim(), size: o.size, fps: o.fps, ...(mf ? { moodFps: { ...mf } } : {}), moods } };
}
