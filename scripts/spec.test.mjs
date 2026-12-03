import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateMote, MOODS } from './mote.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('example.mote is valid', () => {
  const r = validateMote(read('spec/example.mote'));
  assert.equal(r.ok, true, r.error);
  assert.equal(r.pack.size, 24);
  for (const m of MOODS) assert.ok(r.pack.moods[m].length >= 2, `${m} has at least 2 frames`);
});

test('validate-mote prints ok for the example', () => {
  const out = execFileSync(process.execPath, ['scripts/validate-mote.mjs', 'spec/example.mote'], { cwd: root, encoding: 'utf8' });
  assert.equal(out.trim(), 'ok');
});

test('validate-mote prints the error and exits 1 for a bad file', () => {
  let failed;
  try {
    execFileSync(process.execPath, ['scripts/validate-mote.mjs', 'package.json'], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  } catch (e) {
    failed = e;
  }
  assert.ok(failed, 'expected exit 1');
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /Unknown format/);
});

test('the minimal file in the spec is valid', () => {
  const json = read('spec/mote-format.md').match(/```json\n([\s\S]*?)```/)[1];
  const r = validateMote(json);
  assert.equal(r.ok, true, r.error);
});

test('the format spec and skill name every rule', () => {
  const spec = read('spec/mote-format.md'), skill = read('skills/make-a-mote/SKILL.md');
  for (const word of ['backdrop-mote/1', '24, 32, 48', '1 to 30', '4,000,000', 'IHDR', 'Needs you', 'Asleep']) assert.ok(spec.includes(word), `spec mentions ${word}`);
  assert.match(skill, /^---\nname: make-a-mote\ndescription: .+\n---\n/);
  assert.ok(skill.includes('node scripts/validate-mote.mjs'), 'skill says how to check');
});

test('the script in the skill makes a valid Mote', () => {
  const script = read('skills/make-a-mote/SKILL.md').match(/```js\n([\s\S]*?)```/)[1];
  const dir = mkdtempSync(join(tmpdir(), 'make-a-mote-'));
  try {
    writeFileSync(join(dir, 'make-mote.mjs'), script);
    execFileSync(process.execPath, ['make-mote.mjs', 'pebble.mote'], { cwd: dir, encoding: 'utf8' });
    const r = validateMote(readFileSync(join(dir, 'pebble.mote'), 'utf8'));
    assert.equal(r.ok, true, r.error);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('no em dashes in the repo', () => {
  const dash = String.fromCharCode(0x2014);
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  assert.ok(files.length > 10, 'listed the repo files');
  // Pictures are bytes, not text: a PNG can hold the em dash's three bytes by chance.
  for (const f of files.filter((f) => !/\.(?:png|jpe?g|gif|webp|ico)$/i.test(f))) assert.ok(!read(f).includes(dash), `${f} has an em dash`);
});
