// Checks .mote files with the registry's rules.
//   node scripts/validate-mote.mjs my.mote [more.mote ...]
// Prints "ok" or what is wrong; exits 1 if any file is wrong.
import { readFileSync } from 'node:fs';
import { validateMote } from './mote.mjs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node scripts/validate-mote.mjs <file.mote> ...');
  process.exit(2);
}
let failed = 0;
for (const f of files) {
  let text;
  try { text = readFileSync(f, 'utf8'); } catch { text = null; }
  const r = text === null ? { ok: false, error: 'Could not read the file.' } : validateMote(text);
  if (!r.ok) failed++;
  const msg = r.ok ? 'ok' : r.error;
  console.log(files.length > 1 ? `${f}: ${msg}` : msg);
}
process.exit(failed ? 1 : 0);
