// Güzel Hosting (DirectAdmin, PHP) yayını. Ayarlar: .hosting/ftp.json (repoya girmez)
//   { "host": "ftp.jansetatacan.com", "user": "...", "pass": "...",
//     "targets": {
//       "v2":   { "dir": "domains/jansetatacan.com/public_html/v2", "url": "https://v2.jansetatacan.com/", "noindex": true },
//       "live": { "dir": "domains/jansetatacan.com/public_html",    "url": "https://jansetatacan.com/",    "noindex": false } } }
// Hedef varsayılan olarak v2 (deneme). Canlı için: --target live
// Kullanım:
//   npm run hosting                 kod ve sayfaları yükler (içeriğe ve yüklenen görsellere DOKUNMAZ)
//   npm run hosting -- --config     + sunucu ayarı (.hosting/config.php → data/config.php)
//   npm run hosting -- --users      + kullanıcı listesi (.hosting/users.json → data/users.json). Sunucudaki şifreleri SİLER.
//   npm run hosting -- --invite     şifresi olmayan kullanıcılara sunucu rastgele şifre üretip e-postayla gönderir
//   npm run hosting -- --init       ilk kurulum: + data/content.json, uploads/, küçültülmüş görseller
//   npm run hosting -- --data       + data/content.json (yalnız sunucu son --pull'dan beri değişmediyse)
//   npm run hosting -- --pull       sunucudaki içeriği bilgisayara indirir (data/content.json, eskisi yedeklenir)
//   npm run hosting -- --promote    v2'deki içeriği ve yüklenen görselleri canlıya taşır, kodu da canlıya yükler
//   --dry                           yüklemeden yalnızca _hosting/ klasörünü hazırlar
// Canlıya geçtikten sonra içeriğin aslı sunucudadır: admin'den düzenlenir, burada yalnızca yedeği durur.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, '_hosting');
const args = new Set(process.argv.slice(2));
const esc = s => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const CFG_FILE = path.join(ROOT, '.hosting', 'ftp.json');
if (!fs.existsSync(CFG_FILE)) { console.error('Önce .hosting/ftp.json dosyasını oluşturun (bkz. dosyanın başı).'); process.exit(1); }
const RAW = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
const argv = process.argv.slice(2);
const TARGET = args.has('--promote') ? 'live' : (argv[argv.indexOf('--target') + 1] && argv.includes('--target') ? argv[argv.indexOf('--target') + 1] : 'v2');
const C = { ...RAW, ...(RAW.targets?.[TARGET] || {}) };
if (!C.url || C.dir === undefined) { console.error(`.hosting/ftp.json içinde "${TARGET}" hedefi yok.`); process.exit(1); }
console.log(`Hedef: ${TARGET} · ${C.url}`);
const ftpBase = t => { const d = String(t.dir || '').replace(/^\/|\/$/g, ''); return `ftp://${RAW.host}/${d ? d + '/' : ''}`; };
const curlCfg = (lines) => {
  const f = path.join(ROOT, '.hosting', '.curl');
  fs.writeFileSync(f, [`user = "${esc(RAW.user)}:${esc(RAW.pass)}"`, RAW.tls === false ? '' : 'ssl', RAW.insecure ? 'insecure' : '', 'silent', 'show-error', ...lines].filter(Boolean).join('\n'), { mode: 0o600 });
  return f;
};
const curl = (lines, opts = {}) => { const f = curlCfg(lines); const r = spawnSync('curl', ['-K', f], { encoding: opts.capture ? 'utf8' : undefined, stdio: opts.capture ? 'pipe' : 'inherit' }); fs.rmSync(f, { force: true }); return r; };
const SITE = C.url.replace(/\/?$/, '/');
const BASE = (C.base || '/').replace(/\/?$/, '/');

// ---------- içeriği sunucudan indir ----------
if (args.has('--pull')) {
  const r = await fetch(SITE + 'api', { cache: 'no-store' });
  if (!r.ok) { console.error('Sunucu yanıt vermedi:', r.status); process.exit(1); }
  const d = await r.json();
  if (!Array.isArray(d.works)) { console.error('Beklenmeyen yanıt'); process.exit(1); }
  const dst = path.join(ROOT, 'data', 'content.json');
  fs.mkdirSync(path.join(ROOT, 'data', 'backups'), { recursive: true });
  if (fs.existsSync(dst)) fs.copyFileSync(dst, path.join(ROOT, 'data', 'backups', `content-local-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
  fs.writeFileSync(dst, JSON.stringify(d, null, 2));
  fs.writeFileSync(path.join(ROOT, '.hosting', 'last-pull'), crypto.createHash('sha1').update(JSON.stringify(d)).digest('hex'));
  console.log(`İndirildi: ${d.works.length} iş → data/content.json`);
  process.exit(0);
}

// ---------- v2 → canlı: içerik ve yüklenen görseller v2 sunucusundan alınır ----------
let PROMO = null;
if (args.has('--promote')) {
  const V = { ...RAW, ...(RAW.targets?.v2 || {}) };
  PROMO = path.join(ROOT, '.hosting', 'promote');
  fs.rmSync(PROMO, { recursive: true, force: true }); fs.mkdirSync(path.join(PROMO, 'uploads'), { recursive: true });
  const r = await fetch(V.url.replace(/\/?$/, '/') + 'api', { cache: 'no-store' });
  const d = r.ok ? await r.json() : null;
  if (!d || !Array.isArray(d.works)) { console.error('v2 içeriği alınamadı.'); process.exit(1); }
  fs.writeFileSync(path.join(PROMO, 'content.json'), JSON.stringify(d, null, 2));
  const ls = curl(['list-only', `url = "${ftpBase(V)}uploads/"`], { capture: true });
  const names = (ls.stdout || '').split(/\r?\n/).map(x => x.trim()).filter(x => /\.(jpe?g|png|webp|gif)$/i.test(x));
  for (let i = 0; i < names.length; i += 60) {
    const r2 = curl(names.slice(i, i + 60).flatMap(n => [`url = "${ftpBase(V)}uploads/${encodeURIComponent(n)}"`, `output = "${esc(path.join(PROMO, 'uploads', n))}"`]));
    if (r2.status !== 0) { console.error('v2 görselleri indirilemedi.'); process.exit(1); }
  }
  console.log(`v2'den alındı: ${d.works.length} iş, ${names.length} yüklenmiş görsel`);
  args.add('--init'); args.add('--force'); args.add('--config');
}

// ---------- paket ----------
fs.rmSync(OUT, { recursive: true, force: true });
const put = (rel, buf) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); return rel; };
const files = [];
const stamp = Date.now().toString(36);
for (const f of fs.readdirSync(path.join(ROOT, 'public'))) {
  const src = path.join(ROOT, 'public', f);
  if (/^(mood.*|m|desk)\.html$|^desk\.(css|js)$/.test(f)) continue;            // tasarım eskizleri yayına girmez
  if (fs.statSync(src).isDirectory()) {
    if (f === 'assets') for (const a of fs.readdirSync(src)) files.push(put(`assets/${a}`, fs.readFileSync(path.join(src, a))));
    continue;                                                                    // media/, ref/: yalnız yerelde
  }
  if (!f.endsWith('.html')) { files.push(put(f, fs.readFileSync(src))); continue; }
  let html = fs.readFileSync(src, 'utf8')
    .replace('<base href="/">', `<base href="${BASE}">`)
    .replace(/(src|href)="((?:common|home|admin|admin-store|drawers)\.js|styles\.css|drawers\.css)"/g, `$1="$2?v=${stamp}"`);
  if (C.noindex !== false) html = html.replace('</head>', '  <meta name="robots" content="noindex">\n</head>');
  files.push(put(f, html));
}
for (const f of ['api.php', 'img.php', 'lib.php', 'page.php', 'sitemap.php']) files.push(put(f, fs.readFileSync(path.join(ROOT, 'php', f))));
files.push(put('.htaccess', fs.readFileSync(path.join(ROOT, 'php', 'htaccess.tpl'), 'utf8').replace('{{BASE}}', BASE)));
files.push(put('data/.htaccess', fs.readFileSync(path.join(ROOT, 'php', 'data-htaccess'))));
files.push(put('uploads/.htaccess', fs.readFileSync(path.join(ROOT, 'php', 'uploads-htaccess'))));
files.push(put('robots.txt', C.noindex !== false ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /admin\nDisallow: /api\nSitemap: ${C.url.replace(/\/$/, '')}/sitemap.xml\n`));

const SETUP_HINT = 'Önce: npm run admin-setup -- janset:e-posta …';
if (args.has('--config') || args.has('--init')) {
  const cfg = path.join(ROOT, '.hosting', 'config.php');
  if (!fs.existsSync(cfg)) { console.error(SETUP_HINT); process.exit(1); }
  files.push(put('data/config.php', fs.readFileSync(cfg)));
}
if (args.has('--users')) {
  const uf = path.join(ROOT, '.hosting', 'users.json');
  if (!fs.existsSync(uf)) { console.error(SETUP_HINT); process.exit(1); }
  const list = JSON.parse(fs.readFileSync(uf, 'utf8')).map(({ username, email }) => ({ username, email }));
  files.push(put('data/users.json', JSON.stringify(list, null, 2)));
}

if (args.has('--data')) {
  const r = await fetch(SITE + 'api', { cache: 'no-store' });
  const now = crypto.createHash('sha1').update(JSON.stringify(await r.json())).digest('hex');
  const last = fs.existsSync(path.join(ROOT, '.hosting', 'last-pull')) ? fs.readFileSync(path.join(ROOT, '.hosting', 'last-pull'), 'utf8') : '';
  if (now !== last && !args.has('--force')) { console.error('Sunucudaki içerik son --pull\'dan beri değişmiş (admin düzenlemesi?). Önce --pull, sonra düzenle.'); process.exit(1); }
  files.push(put('data/content.json', fs.readFileSync(path.join(ROOT, 'data', 'content.json'), 'utf8')));
}
if (args.has('--init')) {
  if (!args.has('--force')) {
    const r = await fetch(SITE + 'api', { cache: 'no-store' }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (j && Array.isArray(j.works)) { console.error('Sunucuda zaten içerik var; --init üzerine yazar. Önce --pull ile indirin, gerçekten istiyorsanız --force ekleyin.'); process.exit(1); }
  }
  const SRC = PROMO || ROOT;
  const data = JSON.parse(fs.readFileSync(PROMO ? path.join(PROMO, 'content.json') : path.join(ROOT, 'data', 'content.json'), 'utf8'));
  files.push(put('data/content.json', JSON.stringify(data, null, 2)));
  for (const f of fs.existsSync(path.join(SRC, 'uploads')) ? fs.readdirSync(path.join(SRC, 'uploads')) : [])
    if (/\.(jpe?g|png|webp|gif)$/i.test(f)) files.push(put(`uploads/${f}`, fs.readFileSync(path.join(SRC, 'uploads', f))));
  // küçültülmüş görseller (scripts/build.mjs önbelleğinden): img.php bunları doğrudan verir, dış sitelere gitmez
  const cov = w => w.image || (w.embed?.type === 'youtube' ? `https://i.ytimg.com/vi/${w.embed.id}/hqdefault.jpg` : '');
  const urls = new Set([data.site?.portrait, ...(data.works || []).map(cov)].filter(Boolean));
  let n = 0;
  for (const u of urls) {
    const key = crypto.createHash('sha1').update(u).digest('hex');
    for (const w of [800, 1200, 1800]) {
      const f = path.join(ROOT, '.img-cache', `${key}-w${w}.jpg`);
      if (fs.existsSync(f)) { files.push(put(`data/img-cache/${key}-w${w}.jpg`, fs.readFileSync(f))); n++; }
    }
    if (u === data.site?.portrait) { const o = path.join(ROOT, '.img-cache', key); if (fs.existsSync(o)) files.push(put(`data/img-cache/${key}`, fs.readFileSync(o))); }
  }
  console.log(`İlk kurulum: ${data.works.length} iş, ${n} küçük görsel`);
}
console.log(`Paket hazır: _hosting/ (${files.length} dosya)`);
if (args.has('--dry')) process.exit(0);

// ---------- FTP (curl; tek bağlantıda toplu yükleme, mümkünse TLS) ----------
const enc = rel => rel.split('/').map(encodeURIComponent).join('/');
const BATCH = 60;
for (let i = 0; i < files.length; i += BATCH) {
  const r = curl(['ftp-create-dirs', ...files.slice(i, i + BATCH).flatMap(rel => [`upload-file = "${esc(path.join(OUT, rel))}"`, `url = "${ftpBase(C)}${enc(rel)}"`])]);
  if (r.status !== 0) { console.error(`\nYükleme durdu (curl ${r.status}). ${i} dosya yüklendi.`); process.exit(1); }
  process.stdout.write(`\r${Math.min(i + BATCH, files.length)}/${files.length} yüklendi`);
}
console.log(`\nTamam → ${SITE}  ·  admin: ${SITE}admin`);

if (args.has('--invite')) {
  const key = (fs.readFileSync(path.join(ROOT, '.hosting', 'config.php'), 'utf8').match(/'setup_key' => '([0-9a-f]+)'/) || [])[1];
  const r = await fetch(SITE + 'api/invite', { method: 'POST', headers: { 'X-SETUP': key || '' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('Davet gönderilemedi:', r.status, j.error || ''); process.exit(1); }
  const sent = Object.entries(j.sent || {});
  console.log(sent.length ? sent.map(([u, ok]) => `${u}: ${ok ? 'e-posta gönderildi' : 'E-POSTA GÖNDERİLEMEDİ'}`).join('\n') : 'Şifresi olmayan kullanıcı yok; e-posta gönderilmedi.');
}
