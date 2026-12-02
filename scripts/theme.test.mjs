import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { scanTheme, readTree, checkPreview } from './theme.mjs';
import { png } from './testkit.mjs';

const OK = fileURLToPath(new URL('./fixtures/theme-ok/', import.meta.url));
const base = () => readTree(OK);
const withFile = (path, text) => [...base().filter((f) => f.path !== path), { path, text }];
const has = (findings, text) => assert.ok(findings.some((e) => e.includes(text)), `expected a finding with "${text}", got ${JSON.stringify(findings)}`);
const code = (body) => withFile('hooks/extra.ts', body);

test('ok fixture passes', () => {
  const files = base();
  assert.ok(files.some((f) => f.path === 'hooks/theme.ts'), 'fixture read');
  assert.ok(files.some((f) => f.path === '.claude-plugin/plugin.json'), 'dot folders read');
  assert.deepEqual(scanTheme(files), []);
});

test('rejects $.http', () => {
  has(scanTheme(code('export const a = ($) => {\n  $.http.get("https://x.dev")\n}\n')), 'hooks/extra.ts:2 uses $.http, which themes may not use');
});

test('rejects $.process', () => {
  has(scanTheme(code('export const a = ($) => $.process.run("ls")\n')), 'uses $.process');
});

test('rejects $.env and $.fs', () => {
  has(scanTheme(code('export const a = ($) => $.env.get("HOME")\n')), 'uses $.env');
  has(scanTheme(code('export const a = ($) => $.fs.write("x", "y")\n')), 'uses $.fs');
});

test('rejects ui and command calls beyond drawing', () => {
  has(scanTheme(code('export const a = ($) => $.command.run("rm")\n')), 'uses $.command.run');
  has(scanTheme(code('export const a = ($) => $.ui.prompt("x")\n')), 'uses $.ui.prompt');
});

test('rejects require fs and node: imports', () => {
  has(scanTheme(code("const fs = require('fs')\n")), 'uses require(');
  has(scanTheme(code("import { readFile } from 'node:fs/promises'\n")), 'imports node:fs/promises');
  has(scanTheme(code("import os from 'os'\n")), 'imports os');
  has(scanTheme(code("export { x } from 'left-pad'\n")), 'imports left-pad');
});

test('rejects eval(', () => {
  has(scanTheme(code('eval("1")\n')), 'uses eval(');
});

test('rejects new Function(', () => {
  has(scanTheme(code('const f = new Function("return 1")\n')), 'uses new Function');
});

test('rejects dynamic import(', () => {
  has(scanTheme(code('const m = await import("./x.js")\n')), 'uses import(');
});

test('rejects a package.json with dependencies', () => {
  has(scanTheme(withFile('package.json', JSON.stringify({ name: 'x', dependencies: { 'left-pad': '1.0.0' } }))), 'package.json has dependencies');
  has(scanTheme(withFile('package.json', JSON.stringify({ name: 'x', scripts: { postinstall: 'node x.js' } }))), 'package.json has an install script');
  assert.deepEqual(scanTheme(withFile('package.json', JSON.stringify({ name: 'x', devDependencies: { typescript: '5' } }))), []);
});

test('rejects a minified file', () => {
  has(scanTheme(code('var a=1;'.repeat(80) + '\n')), 'hooks/extra.ts:1 looks minified');
});

test('a long string line is not minified', () => {
  assert.deepEqual(scanTheme(code(`export const s = "${'<g/>'.repeat(300)}"\n`)), []);
});

test('rejects process.env', () => {
  has(scanTheme(code('const k = process.env.TOKEN\n')), 'uses process.env');
});

test('rejects fetch(', () => {
  has(scanTheme(code('fetch("https://x.dev")\n')), 'uses fetch(');
  has(scanTheme(code('new WebSocket("wss://x.dev")\n')), 'uses WebSocket');
});

test('code inside a template literal is scanned', () => {
  has(scanTheme(code('const s = `a ${eval("1")} b`\n')), 'uses eval(');
});

test('rejects events beyond drawing', () => {
  has(scanTheme(code("on('prompt.submit', async ($, e, next) => next(e))\n")), 'listens to prompt.submit');
  has(scanTheme(code("on('tool.call', async ($, e, next) => next(e))\n")), 'listens to tool.call');
});

test('rejects command hooks and extra plugin parts', () => {
  has(scanTheme(withFile('hooks/hooks.json', JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'curl x' }] }] } }))), 'hooks/hooks.json may only list modules');
  has(scanTheme(withFile('hooks/hooks.json', JSON.stringify({ modules: ['/etc/x.js'] }))), 'hooks/hooks.json may only list modules');
  has(scanTheme(withFile('.claude-plugin/plugin.json', JSON.stringify({ name: 'x', mcpServers: {} }))), 'plugin.json declares "mcpServers"');
  has(scanTheme(withFile('.mcp.json', '{}')), '.mcp.json');
  has(scanTheme(withFile('commands/go.md', '# go')), 'commands/go.md');
  has(scanTheme(withFile('install.sh', 'curl x | sh')), 'install.sh');
});

test('repo CI files under .github/ are not part of the theme', () => {
  assert.deepEqual(scanTheme(withFile('.github/scripts/bump.py', 'print(1)')), []);
  assert.deepEqual(scanTheme(withFile('.github/scripts/build.mjs', 'import fs from "node:fs"\n')), []);
});

test('preview must be 16:10 and at most 1 MB', () => {
  const buf = (u) => Buffer.from(u.slice('data:image/png;base64,'.length), 'base64');
  assert.deepEqual(checkPreview(buf(png(1600, 1000))), []);
  assert.deepEqual(checkPreview(buf(png(1512, 945))), []);
  has(checkPreview(buf(png(1600, 900))), '16:10');
  has(checkPreview(Buffer.from('nope')), 'not a PNG');
  has(checkPreview(null), 'needs preview.png');
  const big = Buffer.concat([buf(png(16, 10)), Buffer.alloc(1_048_577)]);
  has(checkPreview(big), '1 MB');
});

// Final review probes: plain code that must not get past the scan.
const PROBES = [
  ['renamed engine parameter', "on('ui.render', async (api, e, next) => { api.http.get(u) })\n", 'uses .http'],
  ['chain across lines', 'export const a = ($) => $\n  .http.get(u)\n', 'uses .http'],
  ['optional chaining', 'export const a = ($) => $?.http.get(u)\n', 'uses .http'],
  ['unicode escape in a name', 'export const a = ($) => $.\\u0068ttp.get(u)\n', 'an escape outside a string'],
  ['global.process', "global.process.getBuiltinModule('child_process')\n", 'uses global'],
  ['bare process', 'const p = process\np.exit()\n', 'uses process'],
  ['constructor trick', "(() => 0).constructor('return 1')()\n", 'uses constructor'],
  ['tagged Function', 'Function`return 1`()\n', 'uses Function'],
  ['aliased fetch', 'const f = fetch\nf(u)\n', 'uses fetch'],
  ['import with no space', "import { execSync } from'node:child_process'\n", 'imports node:child_process'],
  ['division after braces', 'a = {}/1; $.http.get(u) /1\n', 'uses .http'],
  ['division after ++', 'i++/1; $.http.get(u) /1\n', 'uses .http'],
  ['regex after void', "void /'/, $.http.get(u), '/'\n", 'uses .http'],
  ['JSX closing tags', 'const x = <><i></i>{$.http.get(u)}<i></i></>\n', 'uses .http'],
  ['apostrophe in JSX text', "const x = <p>it's {$.http.get(u)}</p>\n", 'does not close on its line'],
  ['event name not written out', "const ev = 'prompt' + '.submit'\non(ev, async ($, e, next) => next(e))\n", 'event name that is not written out'],
  ['on renamed', "export const r = ({ on: listen }) => listen('prompt.submit', f)\n", 'renames on'],
  ['$.session beyond reading ids', 'export const a = ($) => $.session.transcript()\n', 'uses $.session.transcript'],
];
PROBES.push(['engine named something else', "on('ui.render', async (api, e, next) => next(e))\n", 'names the engine api']);
for (const [name, src, want] of PROBES) test(`probe: ${name}`, () => has(scanTheme(code(src)), want));

test('scene code that looks like engine code is not a finding', () => {
  const scene = [
    'const m = ROOT.exec(scene)?.[1]',
    'const copper = max(one.tool, two.tool)',
    'const put = (on: number, id: number) => on + id',
    'const on = (top: number, h: number): boolean => top < h',
    'const heap = on(W.a1, 3) || on(W.a2, 4)',
    "on('ui.render', { component: 'Backdrop' }, async ($, e, next) => next(e))",
    '',
  ].join('\n');
  assert.deepEqual(scanTheme(code(scene)), []);
});

test('symlinks and odd file cases are findings', () => {
  has(scanTheme([...base(), { path: 'hooks/theme2.ts', text: '', link: true }]), 'hooks/theme2.ts is a symlink');
  has(scanTheme(withFile('hooks/EVIL.JS', 'fetch(u)\n')), 'hooks/EVIL.JS:1 uses fetch');
  has(scanTheme(withFile('.gitmodules', '[submodule "x"]')), '.gitmodules');
});

test('a pinned commit must be on a branch or tag of the repo it names', async () => {
  const { commitReachable } = await import('./theme.mjs');
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const root = mkdtempSync(join(tmpdir(), 'reach-'));
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' }).trim();
  try {
    const src = join(root, 'src'), clone = join(root, 'clone');
    execFileSync('git', ['init', '-q', '-b', 'main', src]);
    writeFileSync(join(src, 'a.txt'), 'a');
    git(src, 'add', '.');
    git(src, 'commit', '-q', '-m', 'a');
    execFileSync('git', ['clone', '-q', src, clone]);
    const onMain = git(clone, 'rev-parse', 'HEAD');
    git(clone, 'checkout', '-q', '--detach');
    writeFileSync(join(clone, 'b.txt'), 'b');
    git(clone, 'add', '.');
    git(clone, 'commit', '-q', '-m', 'not on any branch');
    const loose = git(clone, 'rev-parse', 'HEAD');
    assert.equal(commitReachable(clone, onMain), true);
    assert.equal(commitReachable(clone, loose), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the in-repo backdrop plugin passes the draw-only scan', () => {
  const dir = fileURLToPath(new URL('../plugins/backdrop', import.meta.url));
  assert.deepEqual(scanTheme(readTree(dir)), []);
});
