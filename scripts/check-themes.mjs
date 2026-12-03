// Checks themes: the draw-only scan, `claude plugin validate`, and preview.png.
//   node scripts/check-themes.mjs themes/<handle>/<id>.json ...   clones each theme at its pinned commit
//   node scripts/check-themes.mjs --dir <folder>                   checks a theme folder on disk (yours, before you submit)
// Prints findings and exits 1 on any. Needs git, and the Claude Code CLI (`claude`) on the PATH.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { validateThemeEntry } from './check.mjs';
import { scanTheme, readTree, checkPreview, commitReachable, checkPluginName, localSkips } from './theme.mjs';

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

/** `claude plugin validate` on a copy of the theme. hooks/hooks.json is left out of the copy: the scan checks it
 * (modules only), and the CLI's validator does not know the modules form yet. */
function validate(dir, skip = []) {
  const copy = mkdtempSync(join(tmpdir(), 'theme-validate-'));
  const skipped = skip.map((s) => resolve(dir, s));
  try {
    cpSync(dir, copy, { recursive: true, filter: (src) => basename(src) !== '.git' && !skipped.includes(resolve(src)) });
    rmSync(join(copy, 'hooks', 'hooks.json'), { force: true });
    run('claude', ['plugin', 'validate', copy]);
    return [];
  } catch (e) {
    if (e.code === 'ENOENT') return ['the Claude Code CLI (claude) is not installed, so plugin validate could not run'];
    const text = `${e.stdout ?? ''}${e.stderr ?? ''}`;
    const lines = text.split(/\r?\n/).map((s) => s.trim()).filter((s) => s.startsWith('❯')).map((s) => `plugin validate: ${s.slice(1).trim()}`);
    return lines.length ? lines : [`plugin validate failed: ${text.trim() || e.message}`];
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

/**
 * All findings for a theme folder. id, when given, is the theme id from the entry: plugin.json must name the plugin
 * by it. skip lists folders to leave out (localSkips, for a folder on disk; never for a clone CI checks).
 */
export function checkDir(dir, { id, skip = [] } = {}) {
  const files = readTree(dir, '', skip);
  const findings = scanTheme(files);
  if (id) findings.push(...checkPluginName(files, id));
  const hooksOk = !findings.some((f) => f.startsWith('hooks/hooks.json') || f.startsWith('a theme needs hooks/hooks.json'));
  if (hooksOk) findings.push(...validate(dir, skip));
  const preview = join(dir, 'preview.png');
  findings.push(...checkPreview(existsSync(preview) ? readFileSync(preview) : null));
  return findings;
}

function checkEntry(file) {
  const id = basename(file, '.json');
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return [`could not read ${file}`]; }
  const bad = validateThemeEntry(text, id);
  if (bad.length) return bad;
  const { repo, sha } = JSON.parse(text);
  const dir = mkdtempSync(join(tmpdir(), 'theme-'));
  try {
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
    try {
      run('git', ['clone', '--quiet', '--filter=blob:none', '--no-checkout', `https://github.com/${repo}.git`, dir], { env });
      run('git', ['-C', dir, 'checkout', '--quiet', '--detach', sha], { env });
    } catch {
      return [`could not get ${repo} at ${sha}: is the repo public, and is the commit in it?`];
    }
    if (!commitReachable(dir, sha)) return [`${sha} is not on a branch or tag of ${repo}; pin a commit that is in the repo itself, not only in a fork`];
    return checkDir(dir, { id });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const args = process.argv.slice(2);
if (!args.length) {
  console.error('usage: node scripts/check-themes.mjs <themes/handle/id.json>... | --dir <folder>');
  process.exit(2);
}
const jobs = args[0] === '--dir' ? [[args[1], () => checkDir(args[1], { skip: localSkips(args[1]) })]] : args.map((f) => [f, () => checkEntry(f)]);
let failed = 0;
for (const [label, job] of jobs) {
  const findings = job();
  console.log(`${findings.length ? 'FAIL' : 'ok  '} ${label}`);
  for (const f of findings) console.log(`  ${f}`);
  if (findings.length) failed++;
}
process.exit(failed ? 1 : 0);
