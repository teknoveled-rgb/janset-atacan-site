// Admin kayıt katmanı. Yerelde: Node sunucusunun /api'si. GitHub Pages'te: içerik doğrudan repoya yazılır
// (data/content.json), her kayıt bir commit'tir; GitHub Actions siteyi yaklaşık bir dakikada yeniden yayınlar.
// Giriş: yalnızca bu repoya "Contents: read and write" izni olan bir GitHub erişim anahtarı (fine-grained token).
(() => {
  const STATIC = !!window.JA_STATIC;
  const REPO = window.JA_REPO || '';
  const BRANCH = window.JA_BRANCH || 'main';
  const FILE = 'data/content.json';
  const KEY = 'ja_admin_token';

  const b64utf8 = s => { const bytes = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
  const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));

  const slugify = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^(.{0,72})(-.*)?$/, (m, a, b) => (m.length > 72 ? a.replace(/-[^-]*$/, '') : m)) || 'item';
  const uniqueSlug = (list, base, self) => { let s = slugify(base), n = 2; const b = s; while (list.some(x => x.slug === s && x.id !== self)) s = `${b}-${n++}`; return s; };
  const NAMEKEY = { works: 'title', categories: 'name', outlets: 'name', experience: 'role' };

  // ---------- yerel ----------
  const local = {
    mode: 'local',
    needsLogin: async () => false,
    api: (path, method = 'GET', body) => fetch('api' + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(async r => { if (!r.ok) throw new Error((await r.json()).error || r.status); return r.json(); }),
    upload: async file => {
      const data = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = no; fr.readAsDataURL(file); });
      return local.api('/upload', 'POST', { name: file.name, data });
    },
  };

  // ---------- GitHub ----------
  let token = '', D = null, sha = '';
  const gh = async (url, opts = {}) => {
    const r = await fetch(`https://api.github.com/repos/${REPO}/${url}`, { ...opts, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) } });
    if (!r.ok) {
      let msg = ''; try { msg = (await r.json()).message || ''; } catch {}
      if (r.status === 401) { const e = new Error(`Anahtar geçersiz ya da süresi dolmuş (GitHub: ${msg || 401})`); e.auth = true; throw e; }
      if (r.status === 403 || r.status === 404) { const e = new Error(`Bu anahtarın "${REPO}" reposuna yazma izni yok. Anahtarda Repository access içinde bu repo seçili olmalı ve Contents izni "Read and write" olmalı. (GitHub: ${msg || r.status})`); e.auth = true; throw e; }
      if (r.status === 409) throw new Error('İçerik bu arada başka bir yerden değişmiş. Sayfayı yenileyip tekrar deneyin.');
      throw new Error(`GitHub ${r.status}: ${msg}`);
    }
    return r.status === 204 ? null : r.json();
  };
  async function pull() {
    const meta = await gh(`contents/${FILE}?ref=${BRANCH}`);
    sha = meta.sha;
    if (meta.content) D = JSON.parse(unb64(meta.content));
    else D = await (await fetch(`https://api.github.com/repos/${REPO}/contents/${FILE}?ref=${BRANCH}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json' } })).json();
    return D;
  }
  async function push(msg) {
    const r = await gh(`contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message: msg, content: b64utf8(JSON.stringify(D, null, 2) + '\n'), sha, branch: BRANCH }) });
    sha = r.content.sha;
    window.dispatchEvent(new CustomEvent('ja:published'));
  }
  const github = {
    mode: 'github',
    repo: REPO,
    needsLogin: async () => {
      token = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '';
      if (!token) return true;
      try { await pull(); return false; } catch (e) { if (e.auth) { github.logout(); return true; } throw e; }
    },
    login: async (t, remember) => {
      token = t.trim();
      await pull();
      const probe = await fetch(`https://api.github.com/repos/${REPO}/git/refs/heads/ja-izin-testi-${Date.now()}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
      if (probe.status === 401) throw new Error('Anahtar geçersiz ya da süresi dolmuş.');
      if (probe.status === 403) throw new Error(`Anahtar okuyabiliyor ama yazamıyor. GitHub'da anahtarı açın: Repository access içinde "${REPO.split('/')[1]}" seçili olsun, Permissions → Contents → "Read and write" olsun.`);
      (remember ? localStorage : sessionStorage).setItem(KEY, token);
    },
    logout: () => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); token = ''; },
    api: async (path, method = 'GET', body) => {
      const [col, id] = path.replace(/^\//, '').split('/');
      if (method === 'GET') { if (!D) await pull(); return col ? (id ? D[col].find(x => x.id === id) : D[col]) : D; }
      if (col === 'site' || col === 'home') { D[col] = body; await push(`Admin: ${col === 'site' ? 'site bilgileri' : 'ana sayfa'}`); return D[col]; }
      const list = D[col], nk = NAMEKEY[col], slugged = col === 'works' || col === 'categories';
      if (!list) throw new Error('bilinmeyen koleksiyon');
      if (method === 'POST') {
        const it = { ...body }; it.id = it.id || `${col.slice(0, 2)}-${Date.now().toString(36)}`;
        if (slugged) it.slug = uniqueSlug(list, it.slug || it[nk], it.id);
        list.push(it); await push(`Admin: yeni ${col === 'works' ? 'iş' : 'kayıt'} · ${it[nk] || it.id}`); return it;
      }
      if (method === 'PUT' && id) {
        const i = list.findIndex(x => x.id === id); if (i < 0) throw new Error('bulunamadı');
        const it = { ...list[i], ...body, id }; if (slugged) it.slug = uniqueSlug(list, it.slug || it[nk], id);
        list[i] = it; await push(`Admin: ${it[nk] || id}`); return it;
      }
      if (method === 'PUT') { D[col] = body.map(x => list.find(y => y.id === x)).filter(Boolean).concat(list.filter(y => !body.includes(y.id))); await push(`Admin: ${col} sırası`); return D[col]; }
      if (method === 'DELETE') {
        const i = list.findIndex(x => x.id === id); if (i < 0) throw new Error('bulunamadı');
        const [gone] = list.splice(i, 1);
        if (col === 'categories') D.works.forEach(w => (w.categories = (w.categories || []).filter(c => c !== id)));
        await push(`Admin: silindi · ${gone[nk] || id}`); return gone;
      }
      throw new Error('desteklenmiyor');
    },
    upload: async file => {
      if (file.size > 8 * 1024 * 1024) throw new Error('Görsel 8 MB\'tan küçük olmalı');
      const data = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = no; fr.readAsDataURL(file); });
      const ext = (file.name.match(/\.(jpe?g|png|webp|gif)$/i) || ['.jpg'])[0].toLowerCase();
      const p = `uploads/${new Date().toISOString().slice(0, 10)}-${slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 40)}-${Date.now().toString(36)}${ext}`;
      await gh(`contents/${p}`, { method: 'PUT', body: JSON.stringify({ message: `Admin: görsel ${file.name}`, content: data, branch: BRANCH }) });
      return { path: p };
    },
  };

  window.JA_STORE = STATIC ? github : local;
})();
