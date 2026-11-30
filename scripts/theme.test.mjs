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
