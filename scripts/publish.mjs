// Writes index.json and .claude-plugin/marketplace.json from the files in git. Run from the repo root:
//   node scripts/publish.mjs
// Makers' public GitHub profiles fill name, avatar, bio and site (GITHUB_TOKEN raises the rate limit; a profile
// that cannot be read is left out). Needs the full git history for the dates.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildIndex, buildMarketplace, keepStamp } from './build.mjs';
import { classify } from './check.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();

const motes = [], themes = [], makers = [];
for (const path of git('ls-files', '-z', '--', 'motes', 'themes', 'makers').split('\0').filter(Boolean)) {
  if (path.endsWith('/.gitkeep')) continue;
  const text = readFileSync(path, 'utf8');
  const top = path.split('/')[0];
  if (top === 'makers') { makers.push({ path, text }); continue; }
  const added = git('log', '--diff-filter=A', '--format=%as', '-1', '--', path);
  if (top === 'motes') motes.push({ path, text, added, commit: git('log', '-1', '--format=%H', '--', path) });
  else themes.push({ path, text, added });
}

async function profile(handle) {
  try {
    const headers = { 'User-Agent': 'backdrop-registry', Accept: 'application/vnd.github+json' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const r = await fetch(`https://api.github.com/users/${encodeURIComponent(handle)}`, { headers, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const u = await r.json();
    const p = {};
    if (u.name) p.name = String(u.name).slice(0, 40);
    if (u.avatar_url) p.avatar = u.avatar_url;
    if (u.bio) p.bio = String(u.bio).slice(0, 160);
    if (u.blog) p.site = /^https?:\/\//.test(u.blog) ? u.blog : `https://${u.blog}`;
    return p;
  } catch {
    return null;
  }
}

const handles = new Set();
for (const f of [...motes, ...themes]) {
  const c = classify(f.path);
  if (c.handle) handles.add(c.handle);
}
const profiles = {};
for (const h of handles) {
  const p = await profile(h);
  if (p) profiles[h] = p;
  else console.log(`profile for ${h} not read; listed without it`);
}

const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
let prev = null;
try { if (existsSync('index.json')) prev = JSON.parse(readFileSync('index.json', 'utf8')); } catch { prev = null; }
const index = keepStamp(buildIndex({ motes, themes, makers, profiles, now }), prev);

const write = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
write('index.json', index);
mkdirSync('.claude-plugin', { recursive: true });
write('.claude-plugin/marketplace.json', buildMarketplace(index));

console.log(`index.json: ${index.motes.length} Motes, ${index.themes.length} themes, ${index.makers.length} makers`);
for (const s of index.skipped) console.log(`skipped ${s.path}: ${s.error}`);
