// The draw-only scan for a theme repo. A theme may draw (set a backdrop, render, toast, log, keep a little state,
// register its own command) and nothing else. This is a regex scan over source with comments and string contents
// taken out, so it catches the plain cases; a person still reviews every theme.
import { readdirSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const CODE = /\.(?:[cm]?[jt]sx?)$/;
const TEXT = /\.(?:[cm]?[jt]sx?|json|md|txt|svg|ya?ml)$/i;
const RUNNABLE = /\.(sh|bash|zsh|fish|ps1|psm1|bat|cmd|exe|dll|so|dylib|py|rb|pl|php|node|wasm|jar|vbs|com|msi)$/i;
const PARTS_NOT_ALLOWED = ['commands/', 'agents/', 'skills/', 'bin/', 'output-styles/'];
const CONFIGS_NOT_ALLOWED = ['.mcp.json', '.lsp.json'];
const MANIFEST_KEYS = ['$schema', 'name', 'version', 'description', 'author', 'license', 'homepage', 'repository', 'keywords', 'types'];
const DEP_KEYS = ['dependencies', 'optionalDependencies', 'peerDependencies', 'bundledDependencies', 'bundleDependencies'];
const INSTALL_SCRIPTS = ['preinstall', 'install', 'postinstall', 'prepare'];
const MAX_CODE_LINE = 500;

// What a theme may call on the engine: a namespace with '*' allows every method, a list allows only those.
const ENGINE = {
  theme: '*', store: '*', clock: '*', session: '*',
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

const REGEX_BEFORE = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);

/**
 * Splits source into two views with the same lines: `plain` (comments removed, strings kept) and `bare` (comments
 * and the contents of strings, template text and regex literals removed). Code inside `${...}` stays code.
 */
export function lex(src) {
  let plain = '', bare = '', i = 0, mode = 'code', last = '';
  const tpl = [];
  const n = src.length;
  const lines = (s) => s.replace(/[^\n]/g, '');
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (mode === 'tpl') {
      if (c === '\\') { plain += src.slice(i, i + 2); bare += lines(src.slice(i, i + 2)); i += 2; continue; }
      if (c === '`') { plain += c; bare += c; i++; mode = 'code'; last = c; continue; }
      if (c === '$' && d === '{') { plain += '${'; bare += '${'; i += 2; tpl.push(0); mode = 'code'; last = '{'; continue; }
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
      const s = src.slice(i, j + 1);
      plain += s; bare += c + lines(s) + c; i = j + 1; last = c; continue;
    }
    if (c === '`') { plain += c; bare += c; i++; mode = 'tpl'; continue; }
    if (c === '/' && REGEX_BEFORE.has(last)) {
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n') {
        const ch = src[j];
        if (ch === '\\') { j += 2; continue; }
        if (ch === '[') cls = true; else if (ch === ']') cls = false; else if (ch === '/' && !cls) break;
        j++;
      }
      j++;
      while (j < n && /[a-z]/i.test(src[j])) j++;
      plain += src.slice(i, j); bare += '/r/'; i = j; last = '/'; continue;
    }
    if (c === '{' && tpl.length) tpl[tpl.length - 1]++;
    if (c === '}' && tpl.length) {
      if (tpl[tpl.length - 1] === 0) { tpl.pop(); plain += c; bare += c; i++; mode = 'tpl'; continue; }
      tpl[tpl.length - 1]--;
    }
    plain += c; bare += c; if (!/\s/.test(c)) last = c; i++;
  }
  return { plain, bare };
}

const importAllowed = (spec) => spec.startsWith('./') || spec.startsWith('../') || spec === 'claude-code' || spec.startsWith('claude-code/');

function scanCode(path, text) {
  const out = [];
  const { plain, bare } = lex(text);
  const P = plain.split('\n'), B = bare.split('\n');
  const uses = (n, what) => out.push(`${path}:${n} uses ${what}, which themes may not use`);
  for (let k = 0; k < B.length; k++) {
    const n = k + 1, b = B[k], p = P[k] ?? '';
    if (b.length > MAX_CODE_LINE) out.push(`${path}:${n} looks minified (over ${MAX_CODE_LINE} characters of code on one line); themes ship readable source`);
    for (const [re, what] of CODE_RULES) if (re.test(b)) uses(n, what);
    for (const m of b.matchAll(/(?<![\w$])\$\s*\.\s*([A-Za-z_]\w*)(?:\s*\.\s*([A-Za-z_]\w*))?/g)) {
      const [, ns, method] = m, allow = ENGINE[ns];
      if (!allow) uses(n, `$.${ns}`);
      else if (allow !== '*' && !allow.includes(method)) uses(n, method ? `$.${ns}.${method}` : `$.${ns} as a whole`);
    }
    for (const m of p.matchAll(/(?:^|[^\w$])on\s*\(\s*(['"`])([^'"`]*)\1/g)) {
      if (!EVENTS.includes(m[2])) out.push(`${path}:${n} listens to ${m[2]}, which themes may not use`);
    }
    const specs = [...p.matchAll(/\bfrom\s+(['"])([^'"]+)\1/g), ...p.matchAll(/^\s*import\s+(['"])([^'"]+)\1/g)].map((m) => m[2]);
    for (const s of specs) if (!importAllowed(s)) out.push(`${path}:${n} imports ${s}, which themes may not use`);
  }
  return out;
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

/** Findings for a theme's files ({ path, text }[], paths relative to the repo root). Empty when it only draws. */
export function scanTheme(files) {
  const out = [];
  for (const { path, text } of files) {
    if (path.startsWith('.github/')) continue; // the repo's own CI, never loaded by Claude Code
    const name = path.split('/').pop();
    if (RUNNABLE.test(path)) out.push(`${path} is a .${path.split('.').pop()} file, which themes may not ship`);
    if (CONFIGS_NOT_ALLOWED.includes(name)) out.push(`${path} adds a server config, which themes may not ship`);
    const part = PARTS_NOT_ALLOWED.find((p) => path.startsWith(p));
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

/** Every file under dir as { path, text }. Skips .git and symlinks; text is '' for binary files. */
export function readTree(dir, prefix = '') {
  const out = [];
  for (const name of readdirSync(join(dir, prefix))) {
    if (!prefix && name === '.git') continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    const st = lstatSync(join(dir, rel));
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) out.push(...readTree(dir, rel));
    else out.push({ path: rel, text: TEXT.test(name) ? readFileSync(join(dir, rel), 'utf8') : '' });
  }
  return out;
}
