// Janset Atacan · yerel site sunucusu
// Bağımlılık yok: `node server.js` → http://localhost:4321  ·  admin: /admin
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 4321;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data', 'content.json');
const BACKUPS = path.join(ROOT, 'data', 'backups');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};

const read = () => JSON.parse(fs.readFileSync(DATA, 'utf8'));
function write(data) {
  fs.mkdirSync(BACKUPS, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.copyFileSync(DATA, path.join(BACKUPS, `content-${stamp}.json`));
  // son 30 yedeği tut
  const all = fs.readdirSync(BACKUPS).sort();
  all.slice(0, Math.max(0, all.length - 30)).forEach(f => fs.unlinkSync(path.join(BACKUPS, f)));
  fs.writeFileSync(DATA, JSON.stringify(data, null, 2));
}

const slugify = s => String(s || '').toLocaleLowerCase('tr')
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'is';

function uniqueSlug(list, base, selfId) {
  let s = slugify(base), n = 2;
  while (list.some(x => x.slug === s && x.id !== selfId)) s = `${slugify(base)}-${n++}`;
  return s;
}

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const body = req => new Promise((ok, fail) => {
  let b = ''; req.on('data', c => (b += c)); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { fail(e); } });
});

// koleksiyonlar: works, categories, outlets, experience
const COLLECTIONS = { works: 'title', categories: 'name', outlets: 'name', experience: 'role' };

async function api(req, res, url) {
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const [col, id] = parts;
  const data = read();

  if (req.method === 'GET' && !col) return send(res, 200, data);
  // yerelde giriş yok: herkes admin (hostingde PHP kullanıcı adı + şifre ister)
  if (col === 'me') return send(res, 200, { admin: true, user: 'yerel' });
  if (['login', 'logout', 'forgot', 'reset', 'password'].includes(col)) return send(res, 200, { ok: true });
  // yedekler ve "bağlantıdan doldur" yalnızca hostingdeki PHP'de çalışır
  if (col === 'backups') return send(res, 200, { current: read().works.length, backups: [] });
  if (col === 'meta') return send(res, 501, { error: 'Bu özellik yalnızca sunucuda (v2 / canlı) çalışır' });

  // görsel yükleme: { name, data(base64) } → uploads/
  if (col === 'upload' && req.method === 'POST') {
    const { name = 'gorsel.jpg', data: b64 = '' } = await body(req);
    const ext = (String(name).match(/\.(jpe?g|png|webp|gif)$/i) || ['.jpg'])[0].toLowerCase();
    const rel = `uploads/${new Date().toISOString().slice(0, 10)}-${slugify(String(name).replace(/\.[^.]+$/, '')).slice(0, 40)}-${Date.now().toString(36)}${ext}`;
    fs.mkdirSync(path.join(ROOT, 'uploads'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, rel), Buffer.from(b64, 'base64'));
    return send(res, 201, { path: rel });
  }

  // site ayarları + ana sayfa kurgusu
  if (col === 'site' || col === 'home') {
    if (req.method === 'GET') return send(res, 200, data[col]);
    if (req.method === 'PUT') { data[col] = await body(req); write(data); return send(res, 200, data[col]); }
  }

  if (!COLLECTIONS[col]) return send(res, 404, { error: 'bilinmeyen koleksiyon' });
  const list = data[col];

  if (req.method === 'GET') return send(res, 200, id ? list.find(x => x.id === id) || null : list);

  if (req.method === 'POST') {
    const item = await body(req);
    item.id = item.id || `${col.slice(0, 2)}-${Date.now().toString(36)}`;
    if ('slug' in item || col === 'works' || col === 'categories') item.slug = uniqueSlug(list, item.slug || item[COLLECTIONS[col]], item.id);
    list.push(item); write(data); return send(res, 201, item);
  }
  if (req.method === 'PUT' && id) {
    const i = list.findIndex(x => x.id === id);
    if (i < 0) return send(res, 404, { error: 'bulunamadı' });
    const item = { ...list[i], ...(await body(req)), id };
    if (col === 'works' || col === 'categories') item.slug = uniqueSlug(list, item.slug || item[COLLECTIONS[col]], id);
    list[i] = item; write(data); return send(res, 200, item);
  }
  if (req.method === 'DELETE' && id) {
    const i = list.findIndex(x => x.id === id);
    if (i < 0) return send(res, 404, { error: 'bulunamadı' });
    const [gone] = list.splice(i, 1);
    if (col === 'categories') data.works.forEach(w => (w.categories = (w.categories || []).filter(c => c !== id)));
    write(data); return send(res, 200, gone);
  }
  // sıralama: PUT /api/categories  body: [id, id, ...]
  if (req.method === 'PUT' && !id) {
    const order = await body(req);
    data[col] = order.map(oid => list.find(x => x.id === oid)).filter(Boolean)
      .concat(list.filter(x => !order.includes(x.id)));
    write(data); return send(res, 200, data[col]);
  }
  send(res, 405, { error: 'desteklenmiyor' });
}

// Dış görselleri yerelden ver: /img?u=<url> → data/img-cache (hotlink engeline ve kırık bağlantılara karşı)
const https = require('https');
const crypto = require('crypto');
const CACHE = path.join(ROOT, 'data', 'img-cache');
function fetchBuf(u, hops = 3) {
  return new Promise((ok, fail) => {
    const mod = u.startsWith('https') ? https : http;
    mod.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130 Safari/537.36', Accept: 'image/*' }, timeout: 20000 }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && hops) { r.resume(); return fetchBuf(new URL(r.headers.location, u).href, hops - 1).then(ok, fail); }
      if (r.statusCode !== 200) { r.resume(); return fail(new Error('HTTP ' + r.statusCode)); }
      const chunks = []; r.on('data', c => chunks.push(c)); r.on('end', () => ok({ buf: Buffer.concat(chunks), type: r.headers['content-type'] || 'image/jpeg' }));
    }).on('error', fail).on('timeout', function () { this.destroy(new Error('zaman aşımı')); });
  });
}
// Orijinali bir kez indir; ?w= verilirse macOS `sips` ile küçültülmüş JPEG kopyasını da önbelleğe al
const { execFile } = require('child_process');
const resize = (src, dst, w) => new Promise(ok => execFile('sips', ['-Z', String(w), '-s', 'format', 'jpeg', '-s', 'formatOptions', '78', src, '--out', dst], err => ok(!err && fs.existsSync(dst))));
const inflight = new Map();
async function original(u) {
  const yt = (u.match(/^https:\/\/i\.ytimg\.com\/vi\/([\w-]{6,})\/hqdefault\.jpg$/) || [])[1];
  const key = crypto.createHash('sha1').update(u).digest('hex') + (yt ? '-hd' : '');
  const file = path.join(CACHE, key), meta = file + '.type';
  if (fs.existsSync(file)) return { file, type: fs.readFileSync(meta, 'utf8') };
  if (!inflight.has(key)) inflight.set(key, (async () => {
    // YouTube: maxres (1280×720) → sd → hq; 4:3 olanların siyah bantları kırpılır (img.php ile aynı)
    let got, crop = false;
    for (const [i, src] of (yt ? ['maxresdefault', 'sddefault', 'hqdefault'].map(n => `https://i.ytimg.com/vi/${yt}/${n}.jpg`) : [u]).entries()) {
      try { got = await fetchBuf(src); if (!yt || got.buf.length > 2000) { crop = yt && i > 0; break; } } catch (e) { if (!yt || i === 2) throw e; }
    }
    const { buf, type } = got;
    if (crop) {
      fs.writeFileSync(file, buf);
      const w = i => new Promise(ok => execFile('sips', ['-g', 'pixelWidth', file], (e, o) => ok(+((o || '').match(/(\d+)\s*$/) || [])[1])));
      const pw = await w();
      if (pw) await new Promise(ok => execFile('sips', ['-c', String(Math.round(pw * 9 / 16)), String(pw), file], ok));
      fs.writeFileSync(meta, 'image/jpeg');
      return { file, type: 'image/jpeg' };
    }
    const magic = buf.subarray(0, 12).toString('hex');
    if (!type.startsWith('image/') && !/^ffd8ff|^89504e47|^47494638|^52494646.{8}57454250/.test(magic)) throw new Error('görsel değil');
    fs.writeFileSync(file, buf); fs.writeFileSync(meta, type);
    return { file, type };
  })().finally(() => inflight.delete(key)));
  return inflight.get(key);
}
async function serveImg(res, url) {
  const u = url.searchParams.get('u');
  const w = Math.min(2400, Math.max(0, parseInt(url.searchParams.get('w') || '0', 10) || 0));
  if (u && /^uploads\/[\w.-]+$/.test(u)) { // yüklenmiş yerel görsel
    const src = path.join(ROOT, u);
    if (!fs.existsSync(src)) return send(res, 404, 'yok', 'text/plain');
    fs.mkdirSync(CACHE, { recursive: true });
    const small = path.join(CACHE, crypto.createHash('sha1').update(u).digest('hex') + `-w${w || 1600}.jpg`);
    if (fs.existsSync(small) || await resize(src, small, w || 1600)) { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return fs.createReadStream(small).pipe(res); }
    res.writeHead(200); return fs.createReadStream(src).pipe(res);
  }
  if (!u || !/^https?:\/\//.test(u)) return send(res, 400, 'u gerekli', 'text/plain');
  fs.mkdirSync(CACHE, { recursive: true });
  const head = type => ({ 'Content-Type': type, 'Cache-Control': 'public, max-age=2592000, immutable' });
  try {
    const o = await original(u);
    if (w) {
      const small = `${o.file}-w${w}.jpg`;
      if (fs.existsSync(small) || await resize(o.file, small, w)) {
        res.writeHead(200, head('image/jpeg')); return fs.createReadStream(small).pipe(res);
      }
    }
    res.writeHead(200, head(o.type)); fs.createReadStream(o.file).pipe(res);
  } catch (e) { send(res, 502, String(e.message), 'text/plain; charset=utf-8'); }
}

function serveStatic(res, url) {
  let p = decodeURIComponent(url.pathname);
  // tema: admin'deki seçim (home.theme), ?theme= önizleme. Çekmeceler ana sayfa, tüm işler ve iş sayfasını tek sayfada verir
  const page = /^\/(index\.html)?$|^\/work(\/[^/]+)?\/?$|^\/category\/[^/]+\/?$/.test(p);
  let theme = url.searchParams.get('theme');
  if (page && !theme) try { theme = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'content.json'), 'utf8')).home?.theme; } catch {}
  if (page && theme === 'drawers') p = '/drawers.html';
  else if (p === '/') p = '/index.html';
  else if (p === '/admin' || p === '/admin/') p = '/admin.html';
  else if (p === '/work' || p === '/work/' || /^\/category\/[^/]+\/?$/.test(p)) p = '/all.html'; // tüm işler, filtreli
  else if (/^\/work\/[^/]+\/?$/.test(p)) p = '/work.html';                                   // /work/<slug>
  const file = path.join(PUBLIC, path.normalize(p));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'yasak', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'bulunamadı', 'text/plain; charset=utf-8');
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api')) return await api(req, res, url);
    if (url.pathname === '/img') return await serveImg(res, url);
    serveStatic(res, url);
  } catch (e) { console.error(e); send(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Janset Atacan · yerel site\n  Site:   http://localhost:${PORT}\n  Admin:  http://localhost:${PORT}/admin\n`);
});
