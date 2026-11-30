// Test helpers: tiny real PNGs and Mote packs built in memory.
import { crc32, deflateSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A valid w x h RGBA PNG as a data URL. `noise` fills it with random pixels so it does not compress. */
export function png(w, h, { noise = false } = {}) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const row = w * 4 + 1;
  const raw = noise ? randomBytes(row * h) : Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) raw[y * row] = 0; // filter: none
  const file = Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return 'data:image/png;base64,' + file.toString('base64');
}

export const MOOD_KEYS = ['idle', 'busy', 'waiting', 'done', 'error', 'sleep'];

/** A valid pack object (one frame per mood), with overrides merged on top. */
export function packObj(over = {}) {
  const size = over.size ?? 24;
  const moods = {};
  for (const m of MOOD_KEYS) moods[m] = [png(size, size)];
  return { format: 'backdrop-mote/1', name: 'Pebble', author: 'Mira', size, fps: 10, moods, ...over };
}

export const packText = (over) => JSON.stringify(packObj(over));
