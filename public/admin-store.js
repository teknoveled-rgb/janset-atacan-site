// Admin kayıt katmanı: sitenin kendi /api'si (hostingde PHP, yerelde Node sunucusu).
// Giriş kullanıcı adı + şifreyle; oturum imzalı bir çerezde tutulur. Her kayıt anında yayındadır.
(() => {
  const req = async (path, method = 'GET', body) => {
    const r = await fetch('api' + path, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-JA': '1' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let j = null; try { j = await r.json(); } catch {}
    if (!r.ok) { const e = new Error((j && j.error) || `Hata ${r.status}`); if (r.status === 401) e.auth = true; throw e; }
    return j;
  };
  window.JA_STORE = {
    me: () => req('/me'),
    login: (username, password, remember) => req('/login', 'POST', { username, password, remember }),
    logout: () => req('/logout', 'POST'),
    api: req,
    // dosya indir (yedekler): X-JA başlığı gerektiği için düz bağlantı yerine fetch + blob
    download: async (path, fallbackName) => {
      const r = await fetch('api' + path, { credentials: 'same-origin', cache: 'no-store', headers: { 'X-JA': '1' } });
      if (!r.ok) { let j = null; try { j = await r.json(); } catch {} const e = new Error((j && j.error) || `Hata ${r.status}`); if (r.status === 401) e.auth = true; throw e; }
      const name = ((r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/) || [])[1] || fallbackName;
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    upload: async file => {
      if (file.size > 8 * 1024 * 1024) throw new Error('Görsel 8 MB\'tan küçük olmalı');
      const data = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = no; fr.readAsDataURL(file); });
      return req('/upload', 'POST', { name: file.name, data });
    },
  };
})();
