import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMote, pngSize, MOODS } from './mote.mjs';
import { png, packObj, packText, MOOD_KEYS } from './testkit.mjs';

const err = (x) => {
  const r = validateMote(typeof x === 'string' ? x : JSON.stringify(x));
  assert.equal(r.ok, false, 'expected a rejection');
  return r.error;
};

test('MOODS lists the six moods in order', () => {
  assert.deepEqual(MOODS, MOOD_KEYS);
});

test('pngSize reads IHDR width and height', () => {
  assert.deepEqual(pngSize(png(24, 32)), { w: 24, h: 32 });
  assert.equal(pngSize('data:image/png;base64,aGVsbG8='), null);
});

test('accepts a minimal pack', () => {
  const r = validateMote(packText());
  assert.equal(r.ok, true, r.error);
  assert.equal(r.pack.size, 24);
  assert.equal(r.pack.fps, 10);
  assert.equal(r.pack.name, 'Pebble');
});

test('rejects wrong format', () => {
  assert.equal(err(packObj({ format: 'backdrop-mote/2' })), 'Unknown format. Expected backdrop-mote/1.');
});

test('rejects name over 40', () => {
  assert.equal(err(packObj({ name: 'x'.repeat(41) })), 'The name must be 1 to 40 characters.');
  assert.equal(err(packObj({ name: '   ' })), 'The name must be 1 to 40 characters.');
});

test('rejects size 40', () => {
  assert.equal(err(packObj({ size: 40 })), 'Size must be one of 24, 32, 48, 64.');
});

test('rejects fps 0 and 25', () => {
  assert.equal(err(packObj({ fps: 0 })), 'Frame rate must be 1 to 30.');
  assert.equal(err(packObj({ fps: 31 })), 'Frame rate must be 1 to 30.');
});

test('rejects a missing mood', () => {
  const p = packObj();
  delete p.moods.sleep;
  assert.match(err(p), /Asleep needs 1 to 240 frames/);
});

test('accepts 240 frames in a mood', () => {
  const p = packObj();
  p.moods.busy = Array(240).fill(png(24, 24));
  const r = validateMote(JSON.stringify(p));
  assert.equal(r.ok, true, r.error);
});

test('rejects 241 frames', () => {
  const p = packObj();
  p.moods.busy = Array(241).fill(png(24, 24));
  assert.equal(err(p), 'Working needs 1 to 240 frames.');
});

test('rejects non-PNG frame', () => {
  const p = packObj();
  p.moods.done = ['data:image/gif;base64,R0lGOD'];
  assert.equal(err(p), 'Done has a frame that is not a PNG.');
});

test('rejects wrong frame size', () => {
  const p = packObj();
  p.moods.busy = [png(32, 32)];
  assert.match(err(p), /Working frame 1 is 32x32, expected 24x24/);
});

test('rejects a frame that is not a readable PNG', () => {
  const p = packObj();
  p.moods.error = [png(24, 24), 'data:image/png;base64,aGVsbG8='];
  assert.equal(err(p), 'Error frame 2 is not a readable PNG.');
});

test('rejects over 4 MB', () => {
  // Right-sized, incompressible frames, so only the total can fail.
  const moods = {};
  for (const m of MOOD_KEYS) moods[m] = Array.from({ length: 48 }, () => png(64, 64, { noise: true }));
  assert.equal(err(packObj({ size: 64, moods })), 'The pack is over 4 MB. Use fewer or smaller frames.');
});

test('rejects extra top-level key script', () => {
  assert.match(err(packObj({ script: 'alert(1)' })), /Unknown field "script"/);
});

test('rejects unknown mood dance', () => {
  const p = packObj();
  p.moods.dance = [png(24, 24)];
  assert.match(err(p), /Unknown mood "dance"/);
});

test('rejects invalid JSON', () => {
  assert.equal(err('{not json'), 'That file is not a Mote pack.');
  assert.equal(err('[]'), 'That file is not a Mote pack.');
  assert.equal(err('null'), 'That file is not a Mote pack.');
});

test('a single frame over 64 KB is rejected (the first idle frame is copied into index.json)', () => {
  const p = packObj();
  p.moods.idle = [png(24, 24) + 'A'.repeat(70_000)];
  const r = validateMote(JSON.stringify(p));
  assert.equal(r.ok, false, 'expected a rejection');
  assert.match(r.error, /Idle frame 1 is over 64 KB/);
  const fine = packObj({ size: 64 });
  fine.moods.idle = [png(64, 64, { noise: true })];
  assert.equal(validateMote(JSON.stringify(fine)).ok, true);
});

test('moodFps sets a speed per mood and is kept', () => {
  const r = validateMote(packText({ moodFps: { sleep: 2, busy: 24 } }));
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.pack.moodFps, { sleep: 2, busy: 24 });
  assert.equal('moodFps' in validateMote(packText()).pack, false);
});

test('rejects a moodFps key that is not a mood', () => {
  assert.equal(err(packObj({ moodFps: { dance: 4 } })), 'Unknown mood "dance" in moodFps. The moods are idle, busy, waiting, done, error and sleep.');
});

test('rejects a moodFps value outside 1 to 30', () => {
  assert.equal(err(packObj({ moodFps: { idle: 0 } })), 'The frame rate for Idle must be 1 to 30.');
  assert.equal(err(packObj({ moodFps: { done: '8' } })), 'The frame rate for Done must be 1 to 30.');
  assert.equal(err(packObj({ moodFps: [4] })), 'moodFps must be an object of moods and frame rates.');
});
