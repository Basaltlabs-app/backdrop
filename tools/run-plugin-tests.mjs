// Runs the Backdrops plugin's hook tests (tests/backdrops/*.test.tsx) with the Claude Code CLI:
//   node tools/run-plugin-tests.mjs
// `claude plugin test` only runs tests inside a plugin folder, and a test there would ship with the plugin and fail our
// own draw-only scan, so this copies plugins/backdrops to a temp folder, puts the tests in its tests/ and runs them
// there. CLAUDE_BIN picks the CLI (default: claude on PATH); it needs one that has `claude plugin test`.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = join(ROOT, 'plugins', 'backdrops');
const TESTS = join(ROOT, 'tests', 'backdrops');

const dir = mkdtempSync(join(tmpdir(), 'backdrops-test-'));
let status = 1;
try {
  cpSync(PLUGIN, dir, { recursive: true });
  mkdirSync(join(dir, 'tests'));
  for (const name of readdirSync(TESTS).filter((n) => /\.test\.tsx?$/.test(n))) cpSync(join(TESTS, name), join(dir, 'tests', name));
  const r = spawnSync(process.env.CLAUDE_BIN || 'claude', ['plugin', 'test', dir], { stdio: 'inherit', shell: process.platform === 'win32' && !process.env.CLAUDE_BIN });
  if (r.error) console.error(`could not run the Claude Code CLI: ${r.error.message}`);
  status = r.status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
process.exit(status);
