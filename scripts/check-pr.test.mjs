import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./check-pr.mjs', import.meta.url));

test('MAINTAINERS comes from the base branch, so a pull request cannot add its own author', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-pr-'));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, encoding: 'utf8' });
  try {
    git('init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'MAINTAINERS'), 'boss\n');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    git('checkout', '-q', '-b', 'pr');
    writeFileSync(join(dir, 'MAINTAINERS'), 'boss\nmallory\n');
    git('commit', '-q', '-am', 'add me');
    const r = spawnSync(process.execPath, [cli, 'main', 'mallory'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 1, `expected a failure, got: ${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /MAINTAINERS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
