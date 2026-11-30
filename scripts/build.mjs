// GitHub Pages için yayın paketi: public/ + data/content.json → _site/
// - her adres için klasör (work/<slug>/index.html, category/<slug>/index.html, admin/index.html)
// - görseller indirilip küçültülür → _site/img/<sha1>-w<genişlik>.jpg (önbellek: .img-cache/)
// Kullanım: SITE_BASE=/janset-atacan-site/ node scripts/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, '_site');
const CACHE = path.join(ROOT, '.img-cache');
const BASE = (process.env.SITE_BASE || '/').replace(/\/?$/, '/');
const REPO = process.env.GITHUB_REPOSITORY || process.env.SITE_REPO || '';
const BRANCH = process.env.SITE_BRANCH || 'main';
const NOINDEX = process.env.SITE_NOINDEX !== '0';
const WIDTHS = [800, 1200];           // her görsel
const HERO = 1800;                    // yalnızca seçilmiş işler (açılış)

let sharp = null;
try { sharp = (await import('sharp')).default; } catch { /* yerelde sips kullanılır */ }

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'content.json'), 'utf8'));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
fs.mkdirSync(CACHE, { recursive: true });

// ---------- görseller ----------
const urls = new Map(); // url → büyük boy gerekli mi
const cov = w => w.image || (w.embed?.type === 'youtube' ? `https://i.ytimg.com/vi/${w.embed.id}/hqdefault.jpg` : '');
if (data.site?.portrait) urls.set(data.site.portrait, false);
for (const w of data.works || []) { const u = cov(w); if (u) urls.set(u, urls.get(u) || !!w.featured); }
const sha = u => crypto.createHash('sha1').update(u).digest('hex');
async function original(u) {
  const f = path.join(CACHE, sha(u));
  if (fs.existsSync(f) && fs.statSync(f).size > 0) return f;
  if (u.startsWith('uploads/')) { const src = path.join(ROOT, u); if (fs.existsSync(src)) { fs.copyFileSync(src, f); return f; } return null; }
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130 Safari/537.36', Accept: 'image/*' }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    // bazı sunucular (ör. KAFA) görsele "octet-stream" der: türü dosyanın başından tanı
    const magic = buf.subarray(0, 12).toString('hex');
    const isImg = (r.headers.get('content-type') || '').startsWith('image/') || /^ffd8ff|^89504e47|^47494638|^52494646.{8}57454250/.test(magic);
    if (!isImg) return null;
    fs.writeFileSync(f, buf);
    return f;
  } catch { return null; }
}
async function resized(src, key, w) {
  const f = path.join(CACHE, `${key}-w${w}.jpg`);
  if (!fs.existsSync(f)) {
    if (sharp) await sharp(src).rotate().resize({ width: w, height: w, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78, progressive: true, mozjpeg: true }).toFile(f);
    else execFileSync('sips', ['-Z', String(w), '-s', 'format', 'jpeg', '-s', 'formatOptions', '78', src, '--out', f], { stdio: 'ignore' });
  }
  fs.copyFileSync(f, path.join(OUT, 'img', `${key}-w${w}.jpg`));
}
const map = {};
let ok = 0, fail = [];
const list = [...urls.keys()];
for (let i = 0; i < list.length; i += 8) {
  await Promise.all(list.slice(i, i + 8).map(async u => {
    const src = await original(u);
    if (!src) { fail.push(u); return; }
    const key = sha(u);
    const ws = urls.get(u) ? [...WIDTHS, HERO] : WIDTHS;
    try { for (const w of ws) await resized(src, key, w); map[u] = [key, ws[ws.length - 1]]; ok++; } catch { fail.push(u); }
  }));
}

// ---------- veri ----------
fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify({ ...data, _img: map }));

// ---------- sayfalar ----------
const inject = html => html
  .replace('<base href="/">', `<base href="${BASE}">`)
  .replace('</head>', `  <script>window.JA_STATIC = 1; window.JA_REPO = ${JSON.stringify(REPO)}; window.JA_BRANCH = ${JSON.stringify(BRANCH)};</script>\n${NOINDEX ? '  <meta name="robots" content="noindex">\n' : ''}</head>`);
const page = name => inject(fs.readFileSync(path.join(ROOT, 'public', name), 'utf8'));
const put = (rel, html) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };

for (const f of fs.readdirSync(path.join(ROOT, 'public'))) {
  if (f.endsWith('.html') || f.startsWith('_')) continue;
  fs.copyFileSync(path.join(ROOT, 'public', f), path.join(OUT, f));
}
const home = page('index.html'), all = page('all.html'), work = page('work.html'), admin = page('admin.html');
put('index.html', home);
put('work/index.html', all);
put('admin/index.html', admin);
for (const w of data.works || []) put(`work/${w.slug}/index.html`, work);
for (const c of data.categories || []) put(`category/${c.slug}/index.html`, all);
put('404.html', home.replace('<div id="app"></div>', '<div id="app"></div><script>if(location.pathname.match(/\\/work\\/[^/]+\\/?$/))location.replace(document.baseURI+"work");</script>'));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

console.log(`base ${BASE} · ${data.works.length} iş · görsel ${ok}/${list.length}${fail.length ? ' · alınamayan: ' + fail.length : ''}`);
if (fail.length) console.log(fail.slice(0, 20).join('\n'));
