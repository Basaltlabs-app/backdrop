// The draw-only scan for a theme repo. A theme may draw (set a backdrop, render, toast, log, keep a little state,
// register its own command) and nothing else. This is a scan over source with comments and string contents taken
// out. It is strict on purpose: names a theme never needs are findings wherever they appear in code, so renaming
// the engine object or splitting a call over lines does not get past it. A person still reviews every theme.
import { existsSync, readdirSync, lstatSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const CODE = /\.(?:[cm]?[jt]sx?)$/i;
const TEXT = /\.(?:[cm]?[jt]sx?|json|md|txt|svg|ya?ml)$/i;
const RUNNABLE = /\.(sh|bash|zsh|fish|ps1|psm1|bat|cmd|exe|dll|so|dylib|py|rb|pl|php|node|wasm|jar|vbs|com|msi)$/i;
const PARTS_NOT_ALLOWED = ['commands/', 'agents/', 'skills/', 'bin/', 'output-styles/'];
const CONFIGS_NOT_ALLOWED = ['.mcp.json', '.lsp.json'];
// The last five are the plugin directory's listing fields: text and an image path, read by the catalog, never run.
const MANIFEST_KEYS = ['$schema', 'name', 'displayName', 'version', 'description', 'author', 'license', 'homepage', 'repository', 'keywords', 'types',
  'icon', 'documentationUrl', 'supportUrl', 'privacyPolicyUrl', 'termsOfServiceUrl'];
const DEP_KEYS = ['dependencies', 'optionalDependencies', 'peerDependencies', 'bundledDependencies', 'bundleDependencies'];
const INSTALL_SCRIPTS = ['preinstall', 'install', 'postinstall', 'prepare'];
const MAX_CODE_LINE = 500;

// What a theme may call on the engine, method by method. session only gives ids and folders, never the transcript.
const ENGINE = {
  theme: ['set', 'clear', 'get'],
  store: ['get', 'set', 'delete', 'keys', 'has'],
  clock: ['after', 'every', 'now', 'cancel'],
  session: ['id', 'cwd', 'root', 'repo'],
  ui: ['render', 'toast', 'log', 'place', 'resolve', 'backdrop'],
  command: ['register'],
};
// Events a theme may listen to. prompt.submit and session.append can change what is sent or shown, so they are out.
const EVENTS = ['ui.render', 'command.run', 'session.start'];

const CODE_RULES = [
  [/\beval\s*\(/, 'eval('],
  [/\bnew\s+Function\b|(?<![\w.$])Function\s*\(/, 'new Function'],
  [/(?<![\w.$])import\s*\(/, 'import('],
  [/(?<![\w.$])require\s*\(/, 'require('],
  [/(?<![\w.$])process\s*\.\s*env\b/, 'process.env'],
  [/(?<![\w.$])process\s*(?:\.(?!\s*env\b)|\[)/, 'process'],
  [/(?<![\w.$])fetch\s*\(/, 'fetch('],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bWebSocket\b/, 'WebSocket'],
  [/\bEventSource\b/, 'EventSource'],
  [/\bsendBeacon\b/, 'sendBeacon'],
  [/\bglobalThis\b/, 'globalThis'],
  [/(?<![\w.$])(?:Deno|Bun)\s*\./, 'a runtime global (Deno or Bun)'],
  [/(?<![\w$])\$\s*\[/, '$[...]'],
  [/\}\s*=\s*\$(?![\w$.])/, 'destructuring of $'],
];

// Before a `/`, these mean a regex starts; after anything else it is a division. `}`, `<` and `>` count as division
// (object literals, JSX tags), so code after them is scanned, never hidden as a regex.
const REGEX_BEFORE = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';', '+', '-', '*', '%', '~', '^']);
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'void', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'throw', 'yield', 'await', 'instanceof']);

/**
 * Splits source into two views with the same lines: `plain` (comments removed, strings kept) and `bare` (comments
 * and the contents of strings, template text and regex literals removed). Code inside `${...}` stays code.
 * `broken` lists lines where a string runs to the end of the line without closing.
 */
export function lex(src) {
  let plain = '', bare = '', i = 0, mode = 'code', last = '', before = '', word = '';
  const tpl = [], broken = [];
  const n = src.length;
  const lines = (s) => s.replace(/[^\n]/g, '');
  const mark = (c) => { if (!/\s/.test(c)) { before = last; last = c; word = /[\w$]/.test(c) ? (/[\w$]/.test(before) ? word + c : c) : ''; } };
  const regexHere = () => {
    if (/[\w$]/.test(last)) return REGEX_KEYWORDS.has(word);
    if ((last === '+' || last === '-') && before === last) return false;
    return REGEX_BEFORE.has(last);
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (mode === 'tpl') {
      if (c === '\\') { plain += src.slice(i, i + 2); bare += lines(src.slice(i, i + 2)); i += 2; continue; }
      if (c === '`') { plain += c; bare += c; i++; mode = 'code'; mark(c); continue; }
      if (c === '$' && d === '{') { plain += '${'; bare += '${'; i += 2; tpl.push(0); mode = 'code'; mark('{'); continue; }
      plain += c; if (c === '\n') bare += c; i++; continue;
    }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') {
      const end = src.indexOf('*/', i + 2), stop = end < 0 ? n : end + 2;
      const nl = lines(src.slice(i, stop));
      plain += nl; bare += nl; i = stop; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      if (j >= n || src[j] !== c) { broken.push(plain.split('\n').length); j--; }
      const s = src.slice(i, j + 1);
      plain += s; bare += c + lines(s) + c; i = j + 1; mark(c); continue;
    }
    if (c === '`') { plain += c; bare += c; i++; mode = 'tpl'; continue; }
    if (c === '/' && regexHere()) {
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n') {
        const ch = src[j];
        if (ch === '\\') { j += 2; continue; }
        if (ch === '[') cls = true; else if (ch === ']') cls = false; else if (ch === '/' && !cls) break;
        j++;
      }
      j++;
      while (j < n && /[a-z]/i.test(src[j])) j++;
      plain += src.slice(i, j); bare += '/r/'; i = j; mark('/'); continue;
    }
    if (c === '{' && tpl.length) tpl[tpl.length - 1]++;
    if (c === '}' && tpl.length) {
      if (tpl[tpl.length - 1] === 0) { tpl.pop(); plain += c; bare += c; i++; mode = 'tpl'; continue; }
      tpl[tpl.length - 1]--;
    }
    plain += c; bare += c; mark(c); i++;
  }
  return { plain, bare, broken };
}

const importAllowed = (spec) => spec.startsWith('./') || spec.startsWith('../') || spec === 'claude-code' || spec.startsWith('claude-code/');

// Names a theme never needs, wherever they appear in code (strings and comments are already taken out).
const BANNED_NAMES = /(?<![\w$])(process|global|globalThis|fetch|Function|constructor|__proto__|prototype|Reflect|Proxy|getBuiltinModule|XMLHttpRequest|WebSocket|EventSource|sendBeacon|eval|require|importScripts|Worker|SharedWorker|Deno|Bun)(?![\w$])/g;
// Property names that mean more than drawing, on any receiver. Kept to names that are never plain data, so a
// scene's own `one.tool` or `re.exec(s)` is not a finding.
const BANNED_PROPS = /(?:\?\.|\.)\s*(https?|process|fs|env|spawn|shell|net|socket|mcp|permissions?|clipboard)(?![\w$])/g;
// A handler's first parameter is the engine, and it is called $ so every engine call can be read.
const HANDLER_PARAM = /(?:^|[^\w$.])on\s*\(\s*(['"`])[^'"`]*\1\s*,\s*(?:\{[^{}]*\}\s*,\s*)?(?:async\s+)?(?:function\s*[\w$]*\s*)?\(\s*(?!\$\s*[,):])([A-Za-z_][\w$]*)/g;
const TS_TYPES = 'number|string|boolean|any|unknown|object|never|void|bigint|symbol';
const ENGINE_CALL = /(?<![\w$])\$\s*\??\.\s*([A-Za-z_]\w*)(?:\s*\??\.\s*([A-Za-z_]\w*))?/g;

function lineStarts(s) {
  const starts = [0];
  for (let i = 0; i < s.length; i++) if (s[i] === '\n') starts.push(i + 1);
  return (idx) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= idx) lo = m; else hi = m - 1; } return lo + 1; };
}

function scanCode(path, text) {
  const out = new Set();
  const { plain, bare, broken } = lex(text);
  const atB = lineStarts(bare), atP = lineStarts(plain);
  const uses = (n, what) => out.add(`${path}:${n} uses ${what}, which themes may not use`);
  bare.split('\n').forEach((b, k) => {
    if (b.length > MAX_CODE_LINE) out.add(`${path}:${k + 1} looks minified (over ${MAX_CODE_LINE} characters of code on one line); themes ship readable source`);
  });
  for (const n of broken) out.add(`${path}:${n} has a string that does not close on its line; themes write strings plainly so they can be checked`);
  for (const [re, what] of CODE_RULES) for (const m of bare.matchAll(new RegExp(re.source, 'g'))) uses(atB(m.index), what);
  for (const m of bare.matchAll(BANNED_NAMES)) uses(atB(m.index), m[1]);
  for (const m of bare.matchAll(BANNED_PROPS)) uses(atB(m.index), `.${m[1]}`);
  for (const m of bare.matchAll(/\\/g)) uses(atB(m.index), 'an escape outside a string');
  const ownOn = /(?<![\w$.])(?:const|let|var|function)\s+on(?![\w$])/.test(bare); // a scene's own helper named on
  const renamed = new RegExp(`(?<![\\w$.])on\\s*:\\s*(?!(?:${TS_TYPES})(?![\\w$]))[A-Za-z_$]`, 'g');
  for (const m of bare.matchAll(renamed)) out.add(`${path}:${atB(m.index)} renames on; themes call on(...) by that name so the scan can read the event`);
  for (const m of plain.matchAll(HANDLER_PARAM)) out.add(`${path}:${atP(m.index + m[0].indexOf('on'))} names the engine ${m[2]}; themes call it $ so the scan can read every engine call`);
  for (const m of bare.matchAll(ENGINE_CALL)) {
    const [, ns, method] = m, allow = Object.hasOwn(ENGINE, ns) ? ENGINE[ns] : null, n = atB(m.index);
    if (!allow) uses(n, `$.${ns}`);
    else if (!allow.includes(method)) uses(n, method ? `$.${ns}.${method}` : `$.${ns} as a whole`);
  }
  for (const m of plain.matchAll(/(?:^|[^\w$.])on\s*\(\s*(['"`])([^'"`]*)\1/g)) {
    if (!EVENTS.includes(m[2])) out.add(`${path}:${atP(m.index + m[0].indexOf('on'))} listens to ${m[2]}, which themes may not use`);
  }
  if (!ownOn) for (const m of plain.matchAll(/(?:^|[^\w$.])on\s*\(\s*(?!['"`\s])/g)) {
    out.add(`${path}:${atP(m.index + m[0].indexOf('on'))} calls on( with an event name that is not written out; themes write it as a plain string`);
  }
  for (const m of [...plain.matchAll(/(?<![\w$])from\s*(['"])([^'"\n]+)\1/g), ...plain.matchAll(/(?<![\w$.])import\s*(['"])([^'"\n]+)\1/g)]) {
    if (!importAllowed(m[2])) out.add(`${path}:${atP(m.index)} imports ${m[2]}, which themes may not use`);
  }
  return [...out];
}

function parseJson(path, text, out) {
  try {
    const o = JSON.parse(text);
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  } catch { /* reported below */ }
  out.push(`${path} is not a valid JSON object`);
  return null;
}

const MODULE = /^\.\/(?!.*\.\.)[\w./-]+\.(?:[cm]?[jt]sx?)$/;

/**
 * Folders tools write next to a theme: Claude Code's editor types once it has loaded the folder, and installed
 * packages. A theme leaves them out of its repo. A local check skips them while git ignores them (see localSkips);
 * when they are in the repo, scanTheme names them and still scans every file in them.
 */
export const GENERATED = ['.claude-plugin/types', 'node_modules'];

/** Findings for a theme's files ({ path, text }[], paths relative to the repo root). Empty when it only draws. */
export function scanTheme(files) {
  const out = [];
  const shipped = new Set();
  for (const { path, text, link } of files) {
    if (path.startsWith('.github/')) continue; // the repo's own CI, never loaded by Claude Code
    const generated = GENERATED.find((g) => path === g || path.startsWith(`${g}/`));
    if (generated && !shipped.has(generated)) {
      shipped.add(generated);
      out.push(`${generated}/ is in the repo; it is written by tools, so leave it out (add it to .gitignore)`);
    }
    if (link) { out.push(`${path} is a symlink, which themes may not ship`); continue; }
    const name = path.split('/').pop();
    if (name === '.gitmodules') out.push(`${path} adds submodules, which themes may not ship`);
    if (RUNNABLE.test(path)) out.push(`${path} is a .${path.split('.').pop()} file, which themes may not ship`);
    if (CONFIGS_NOT_ALLOWED.includes(name.toLowerCase())) out.push(`${path} adds a server config, which themes may not ship`);
    const part = PARTS_NOT_ALLOWED.find((p) => path.toLowerCase().startsWith(p));
    if (part) out.push(`${path} is in ${part}, which themes may not ship (only hooks, scenes and pictures)`);
    if (CODE.test(path)) out.push(...scanCode(path, text));
    if (name === 'package.json') {
      const o = parseJson(path, text, out);
      if (o) {
        if (DEP_KEYS.some((k) => o[k] && Object.keys(o[k]).length)) out.push(`${path} has dependencies, which themes may not use`);
        for (const s of INSTALL_SCRIPTS) if (o.scripts && o.scripts[s]) out.push(`${path} has an install script (${s}), which themes may not use`);
      }
    }
    if (path === '.claude-plugin/plugin.json') {
      const o = parseJson(path, text, out);
      if (o) for (const k of Object.keys(o)) if (!MANIFEST_KEYS.includes(k)) out.push(`.claude-plugin/plugin.json declares "${k}", which themes may not use`);
    }
    if (path === 'hooks/hooks.json') {
      const o = parseJson(path, text, out);
      const ok = o && Object.keys(o).length === 1 && Array.isArray(o.modules) && o.modules.length > 0
        && o.modules.every((m) => typeof m === 'string' && MODULE.test(m));
      if (o && !ok) out.push('hooks/hooks.json may only list modules ({ "modules": ["./theme.ts"] }), each a file in hooks/; command hooks are not allowed in themes');
    }
  }
  if (!files.some((f) => f.path === 'hooks/hooks.json')) out.push('a theme needs hooks/hooks.json listing its module');
  return out;
}

/** Findings for preview.png (a Buffer, or null when the file is missing). */
export function checkPreview(buf) {
  if (!buf) return ['needs preview.png at the root of the theme repo: 16:10, at most 1 MB'];
  if (buf.length > 1_048_576) return ['preview.png is over 1 MB'];
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (buf.length < 24 || sig.some((v, i) => buf[i] !== v) || buf.toString('ascii', 12, 16) !== 'IHDR') return ['preview.png is not a PNG'];
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (!h || Math.abs(w / h - 1.6) / 1.6 > 0.01) return [`preview.png is ${w}x${h}; it must be 16:10, for example 1600x1000`];
  return [];
}

/**
 * Every file under dir as { path, text }. Skips .git, and any folder named in skip (paths relative to dir); a symlink
 * comes back as { path, text: '', link: true }; text is '' for binary files.
 */
export function readTree(dir, prefix = '', skip = []) {
  const out = [];
  for (const name of readdirSync(join(dir, prefix))) {
    if (!prefix && name === '.git') continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    if (skip.includes(rel)) continue;
    const st = lstatSync(join(dir, rel));
    if (st.isSymbolicLink()) { out.push({ path: rel, text: '', link: true }); continue; }
    if (st.isDirectory()) out.push(...readTree(dir, rel, skip));
    else out.push({ path: rel, text: TEXT.test(name) ? readFileSync(join(dir, rel), 'utf8') : '' });
  }
  return out;
}

/**
 * The GENERATED folders a check of a folder on disk can skip: those present and ignored by git, or all of them when
 * the folder is not in a git repo. A folder git tracks is never skipped, so what CI would scan is scanned here too.
 */
export function localSkips(dir) {
  const present = GENERATED.filter((g) => existsSync(join(dir, g)));
  if (!present.length) return [];
  try {
    execFileSync('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' });
  } catch {
    return present;
  }
  return present.filter((g) => {
    try {
      execFileSync('git', ['-C', dir, 'check-ignore', '-q', g], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  });
}

/** Findings when the theme's plugin.json does not name the plugin by its theme id (the entry's file name). */
export function checkPluginName(files, id) {
  const file = files.find((f) => f.path === '.claude-plugin/plugin.json');
  if (!file) return [`needs .claude-plugin/plugin.json with "name": "${id}"`];
  let name;
  try { name = JSON.parse(file.text).name; } catch { return []; } // scanTheme reports the broken JSON
  if (name === id) return [];
  return [`.claude-plugin/plugin.json names the plugin ${JSON.stringify(name)}; it must be "${id}", the theme id in your entry`];
}

/** True when sha is on a branch or tag of the clone in dir. A sha GitHub serves only through a fork or as a dangling
 * commit is not part of the repo the entry names, even though a partial clone can still check it out. */
export function commitReachable(dir, sha) {
  const refs = execFileSync('git', ['-C', dir, 'for-each-ref', '--contains', sha, '--format=%(refname)', 'refs/remotes/origin', 'refs/tags'], { encoding: 'utf8' });
  return refs.trim().length > 0;
}
