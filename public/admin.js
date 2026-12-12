// Admin paneli: işler, kategoriler, ana sayfa kurgusu, site bilgileri
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = window.JA_STORE;
const api = (path, method, body) => S.api(path, method, body).catch(e => { if (e.auth) showLogin(e.message); throw e; });
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); };

let D;
const SECTION_NAMES = { about: 'About (açılışın hemen altında)', panels: 'Biçim panoları (kategori sırasıyla)', all: 'All work bandı',  hero: 'Açılış (iş görselleri + isim)', featured: 'Seçilmiş işler · birinci sayfa', archive: 'İşler · biçim dizini + filtreli liste', about: 'Hakkında' };

// ---------- sekmeler ----------
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'p-' + b.dataset.tab));
});

// ---------- giriş ----------
const showForm = id => ['loginform', 'forgotform'].forEach(f => ($('#' + f).style.display = f === id ? '' : 'none'));
function showLogin(msg) {
  $('#login').classList.add('on'); showForm('loginform');
  $('#loginmsg').textContent = msg || '';
  $('#user').focus();
}
$('#loginform').addEventListener('submit', async e => {
  e.preventDefault();
  $('#loginmsg').textContent = 'Kontrol ediliyor…';
  try {
    const r = await S.login($('#user').value, $('#pass').value, $('#remember').checked);
    $('#login').classList.remove('on'); $('#pass').value = ''; $('#who').textContent = r.user || ''; boot();
  } catch (err) { $('#loginmsg').textContent = err.message; }
});
$('#forgotlink').onclick = e => { e.preventDefault(); showForm('forgotform'); $('#fwho').value = $('#user').value; $('#fwho').focus(); };
$('#backlink').onclick = e => { e.preventDefault(); showForm('loginform'); };
$('#forgotform').addEventListener('submit', async e => {
  e.preventDefault();
  $('#forgotmsg').textContent = 'Gönderiliyor…';
  try { await S.api('/forgot', 'POST', { who: $('#fwho').value }); $('#forgotmsg').textContent = 'Bu kullanıcı kayıtlıysa e-postasına bir bağlantı gönderildi. Gelen kutusunda yoksa spam klasörüne bakın.'; }
  catch (err) { $('#forgotmsg').textContent = err.message; }
});
$('#logout').addEventListener('click', async () => { try { await S.logout(); } catch {} location.reload(); });

// şifre değiştir
$('#pwbtn').onclick = () => { $('#pwbox').classList.add('on'); $('#pwmsg').textContent = ''; $('#pwcur').focus(); };
$('#pwcancel').onclick = () => { $('#pwbox').classList.remove('on'); $('#pwform').reset(); };
$('#pwform').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('#pwnew').value !== $('#pwnew2').value) { $('#pwmsg').textContent = 'Yeni şifreler aynı değil.'; return; }
  $('#pwmsg').textContent = 'Kaydediliyor…';
  try { await S.api('/password', 'POST', { current: $('#pwcur').value, new: $('#pwnew').value }); $('#pwform').reset(); $('#pwbox').classList.remove('on'); toast('Şifre değişti'); }
  catch (err) { $('#pwmsg').textContent = err.message; }
});

async function start() {
  // e-postadaki sıfırlama bağlantısı: admin?reset=<anahtar>
  const token = new URLSearchParams(location.search).get('reset');
  if (token) {
    history.replaceState(null, '', location.pathname);
    try { await S.api('/reset', 'POST', { token }); return showLogin('Yeni şifreniz e-postanıza gönderildi. Onunla giriş yapabilirsiniz.'); }
    catch (err) { return showLogin(err.message); }
  }
  let me;
  try { me = await S.me(); } catch (e) { return showLogin('Sunucuya ulaşılamadı: ' + e.message); }
  if (!me.admin) return showLogin();
  $('#who').textContent = me.user || '';
  boot();
}

async function boot() {
  D = await api('');
  $('#fc').innerHTML = '<option value="">Tüm kategoriler</option>' + D.categories.map(c => `<option value="${c.id}">${esc(c.name)} (${c.group})</option>`).join('');
  $('#fo').innerHTML = '<option value="">Tüm kurumlar</option>' + [...new Set(D.works.map(w => w.outlet))].sort().map(o => `<option>${esc(o)}</option>`).join('');
  renderWorks(); renderCats(); renderHome(); renderSel(); renderSite();
}

// ---------- işler ----------
function renderWorks() {
  const q = $('#q').value.toLocaleLowerCase('tr'), c = $('#fc').value, o = $('#fo').value, f = $('#ff').checked;
  const cm = Object.fromEntries(D.categories.map(x => [x.id, x]));
  const rows = D.works.filter(w => (!q || (w.title + ' ' + w.outlet).toLocaleLowerCase('tr').includes(q)) && (!c || w.categories.includes(c)) && (!o || w.outlet === o) && (!f || inSel(w.id)));
  $('#cnt').textContent = `${rows.length} / ${D.works.length}`;
  const fmt = D.categories.filter(x => x.group === 'format');
  $('#stats').innerHTML = `<div><b>${D.works.length}</b><span class="label">iş</span></div><div><b>${new Set(D.works.map(w => w.outlet)).size}</b><span class="label">kurum</span></div><div><b>${sel().length}</b><span class="label">Selected</span></div>` +
    fmt.map(x => `<div><b>${D.works.filter(w => w.categories.includes(x.id)).length}</b><span class="label">${esc(x.name)}</span></div>`).join('');
  $('#rows').innerHTML = rows.map(w => `<tr class="row" data-id="${w.id}">
    <td><button class="star ${inSel(w.id) ? 'on' : ''}" data-star="${w.id}" title="Selected'a ekle / çıkar">★</button></td>
    <td class="label" style="white-space:nowrap">${esc(w.date || '—')}</td><td>${esc(w.title)}${w.draft ? ' <span class="label" style="color:#C8102E">· taslak</span>' : ''}${w.embed ? ` <span class="label">· ${w.embed.type}</span>` : ''}</td><td>${esc(w.outlet)}</td>
    <td class="tags">${w.categories.map(id => cm[id] ? `<span>${esc(cm[id].name)}</span>` : '').join('')}</td></tr>`).join('');
}
['#q', '#fc', '#fo', '#ff'].forEach(s => $(s).addEventListener('input', renderWorks));
$('#rows').addEventListener('click', async e => {
  const s = e.target.closest('[data-star]');
  if (s) {
    e.stopPropagation();
    await toggleSel(s.dataset.star); return;
  }
  const tr = e.target.closest('tr.row'); if (tr) openWork(D.works.find(w => w.id === tr.dataset.id));
});
$('#new').onclick = () => openWork(null);
$('#close').onclick = () => $('#drawer').classList.remove('on');

function parseEmbed(url) {
  if (!url) return null;
  let m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
  if (m) return { type: 'youtube', id: m[1], short: /shorts\//.test(url) };
  m = url.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]+)/);
  if (m) return { type: 'instagram', id: m[2], reel: m[1] !== 'p' };
  return null;
}
const embedUrl = e => !e ? '' : e.type === 'youtube' ? (e.short ? `https://www.youtube.com/shorts/${e.id}` : `https://www.youtube.com/watch?v=${e.id}`) : `https://www.instagram.com/${e.reel ? 'reel' : 'p'}/${e.id}/`;

let current = null;
function openWork(w) {
  current = w;
  const v = w || { title: '', outlet: '', date: '', url: '', categories: [], excerpt: '', description: '', image: '', role: '', featured: false, embed: null, lang: 'tr' };
  $('#dtitle').textContent = w ? 'İşi düzenle' : 'Yeni iş';
  $('#del').style.display = w ? '' : 'none';
  $('#view').style.display = w ? '' : 'none';
  if (w) $('#view').href = 'work/' + w.slug;
  const outlets = [...new Set(D.works.map(x => x.outlet).concat(D.outlets.map(o => o.name)))].sort();
  const group = g => D.categories.filter(c => c.group === g).map(c => `<label><input type="checkbox" name="cat" value="${c.id}" ${v.categories.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('');
  $('#wf').innerHTML = `
    <div class="f"><span class="label">Başlık (yayımlandığı haliyle)</span><input type="text" name="title" value="${esc(v.title)}" required></div>
    <div class="f"><span class="label">İngilizce başlık (sitede bu görünür; boşsa yukarıdaki)</span><input type="text" name="titleEn" value="${esc(v.titleEn || '')}"></div>
    <div class="two">
      <div class="f"><span class="label">Kurum</span><input type="text" name="outlet" list="outlets" value="${esc(v.outlet)}"><datalist id="outlets">${outlets.map(o => `<option>${esc(o)}</option>`).join('')}</datalist></div>
      <div class="f"><span class="label">Tarih</span><input type="date" name="date" value="${esc(v.date && v.date.length === 10 ? v.date : '')}"></div>
    </div>
    <div class="two">
      <div class="f"><span class="label">Rol</span><input type="text" name="role" value="${esc(v.role)}" placeholder="Writer, producer, presenter…"></div>
      <div class="f"><span class="label">Dergi sayısı (KAFA vb.)</span><input type="text" name="issue" value="${esc(v.issue || '')}" placeholder="örn. 121"></div>
        <div class="f"><span class="label">Kart başlığı (KAFA sayıları)</span><input type="text" name="cardTitle" value="${esc(v.cardTitle || '')}" placeholder="örn. A conversation with Baran Mengüç"></div>
      <div class="f"><span class="label">Dil</span><select name="lang"><option value="tr" ${v.lang === 'tr' ? 'selected' : ''}>Türkçe</option><option value="en" ${v.lang === 'en' ? 'selected' : ''}>İngilizce</option></select></div>
    </div>
    <div class="f"><span class="label">Biçim</span><div class="checks">${group('format')}</div></div>
    <div class="f"><span class="label">Konu</span><div class="checks">${group('topic')}</div></div>
    <div class="f"><span class="label">Yazının / işin bağlantısı</span>
      <div style="display:flex;gap:8px"><input type="url" name="url" value="${esc(v.url)}" placeholder="https://" style="flex:1"><button type="button" class="btn" id="fetchmeta" style="white-space:nowrap">Bilgileri çek</button></div>
      <span class="hint" id="metamsg">Bağlantıyı yapıştırıp "Bilgileri çek"e basın: başlık, spot, kapak, tarih ve kurum ${w ? 'boş olan alanlara' : ''} doldurulur. YouTube bağlantısı gömülü video olarak da eklenir.</span></div>
    <div class="f"><span class="label">Gömülü içerik (YouTube veya Instagram bağlantısı)</span><input type="url" name="embed" value="${esc(embedUrl(v.embed))}" placeholder="https://www.youtube.com/watch?v=… ya da https://www.instagram.com/p/…"><span class="hint">Bağlantıyı yapıştırın; video ya da gönderi iş sayfasında oynatılır.</span></div>
    <div class="f"><span class="label">Ek videolar / gönderiler (her satıra bir bağlantı)</span><textarea name="embeds" rows="2" placeholder="https://www.youtube.com/watch?v=…">${esc((v.embeds || []).map(embedUrl).join('\n'))}</textarea><span class="hint">Doluysa iş sayfasında yukarıdakinin yerine bunların hepsi alt alta gösterilir.</span></div>
    <div class="f"><span class="label">Kapak görseli</span>
      <div style="display:flex;gap:8px"><input type="text" name="image" value="${esc(v.image)}" placeholder="https://… ya da dosya yükleyin" style="flex:1">
      <label class="btn" style="white-space:nowrap;cursor:pointer">Dosya yükle<input type="file" id="upl" accept="image/*" hidden></label></div>
      <span class="hint" id="uplmsg">Bağlantı yapıştırın ya da bilgisayardan görsel yükleyin (en fazla 8 MB).</span></div>
    <div class="preview" id="pv"></div>
    <div class="f"><span class="label">Spot</span><textarea name="excerpt" rows="2" placeholder="Tek cümle: bu iş ne?">${esc(v.excerpt)}</textarea><span class="hint">Kartlarda ve iş sayfasının başında görünür. Tarih ve sayı numarasını yazmaya gerek yok; künyede zaten var.</span></div>
    <div class="f"><span class="label">Detay</span><textarea name="description" rows="7" placeholder="Tam başlık, aynı sayıdaki diğer yazılar, kişiler hakkında kısa not, rol…">${esc(v.description)}</textarea><span class="hint">Spotta yazanı tekrar etmeyin; spottan sonra okunur. Paragrafları boş satırla ayırın.</span></div>
    <label class="label"><input type="checkbox" name="insel" ${w && inSel(w.id) ? 'checked' : ''}> Ana sayfada Selected'da göster (sırası Ana sayfa sekmesinden)</label>
    <label class="label"><input type="checkbox" name="draft" ${v.draft ? 'checked' : ''}> Taslak (sitede hiçbir yerde gösterme)</label>`;
  const pv = () => {
    const f = new FormData($('#wf')), e = parseEmbed(f.get('embed')), img = f.get('image');
    $('#pv').innerHTML = e?.type === 'youtube' ? `<img src="https://i.ytimg.com/vi/${e.id}/hqdefault.jpg">` : e ? `<span class="label">Instagram · ${esc(e.id)}</span>` : img ? `<img src="${esc(img.startsWith('uploads/') ? `img?u=${encodeURIComponent(img)}&w=800` : img)}">` : '<span class="label">Önizleme yok</span>';
  };
  $('#wf').oninput = pv; pv();
  $('#fetchmeta').onclick = async () => {
    const form = $('#wf'), url = form.url.value.trim(), msg = $('#metamsg');
    if (!/^https?:\/\//i.test(url)) { msg.textContent = 'Önce geçerli bir bağlantı yapıştırın.'; return; }
    $('#fetchmeta').disabled = true; msg.textContent = 'Sayfa okunuyor…';
    try {
      const m = await api('/meta', 'POST', { url });
      const filled = [];
      // yeni işte tüm alanlar, var olan işte yalnızca boş alanlar doldurulur (elle yazılanın üstüne yazılmaz)
      const put = (name, val, label) => { const el = form[name]; if (!el || !val || (w && el.value.trim())) return; el.value = val; filled.push(label); };
      const tail = m.site ? new RegExp('\\s+[|·–—-]\\s+' + m.site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i') : null;
      put('title', tail ? m.title.replace(tail, '') : m.title, 'başlık');
      put('excerpt', m.description, 'spot');
      put('image', m.image, 'kapak');
      put('date', m.date, 'tarih');
      if (m.site || m.url) {
        const host = (() => { try { return new URL(m.url || url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
        const known = outlets.find(o => m.site && o.toLowerCase() === m.site.toLowerCase())
          || outlets.find(o => host && host.split('.')[0].length > 3 && o.toLowerCase().replace(/[^a-z0-9]/g, '').includes(host.split('.')[0].replace(/[^a-z0-9]/g, '')));
        put('outlet', known || m.site, 'kurum');
      }
      if (m.lang && !w) { form.lang.value = m.lang; }
      const e = parseEmbed(url);
      if (e) put('embed', url, 'gömülü video');
      pv();
      msg.textContent = filled.length ? `Dolduruldu: ${filled.join(', ')}. Kontrol edip kaydedin.` : 'Doldurulacak boş alan yoktu.';
    } catch (err) { msg.textContent = 'Olmadı: ' + err.message + '. Alanları elle doldurabilirsiniz.'; }
    finally { $('#fetchmeta').disabled = false; }
  };
  $('#upl').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $('#uplmsg').textContent = 'Yükleniyor…';
    try { const r = await S.upload(f); $('#wf [name=image]').value = r.path; $('#uplmsg').textContent = 'Yüklendi. Kaydet\'e basınca işe bağlanır.'; pv(); }
    catch (err) { $('#uplmsg').textContent = 'Hata: ' + err.message; }
  };
  $('#drawer').classList.add('on');
  $('#wf [name=title]').focus();
}

$('#save').onclick = async () => {
  const f = new FormData($('#wf'));
  if (!f.get('title').trim()) return toast('Başlık gerekli');
  const body = {
    title: f.get('title').trim(), titleEn: f.get('titleEn').trim(), outlet: f.get('outlet').trim(), date: f.get('date') || current?.date || '', role: f.get('role').trim(),
    lang: f.get('lang'), url: f.get('url').trim(), image: f.get('image').trim(), excerpt: f.get('excerpt').trim(),
    description: f.get('description').trim(), issue: f.get('issue').trim() ? Number(f.get('issue').trim()) || f.get('issue').trim() : undefined, cardTitle: f.get('cardTitle').trim(), categories: f.getAll('cat'), draft: !!f.get('draft'), embed: parseEmbed(f.get('embed')), embeds: f.get('embeds').split('\n').map(x => parseEmbed(x.trim())).filter(Boolean),
  };
  if (!body.image && body.embed?.type === 'youtube') body.image = `https://i.ytimg.com/vi/${body.embed.id}/hqdefault.jpg`;
  try {
    if (current) Object.assign(current, await api('/works/' + current.id, 'PUT', body));
    else { const w = await api('/works', 'POST', body); D.works.unshift(w); current = w; }
    D.works.sort((a, b) => (b.date || '0').localeCompare(a.date || '0'));
    if (!!f.get('insel') !== inSel(current.id)) await toggleSel(current.id, true);
    renderWorks(); $('#drawer').classList.remove('on'); toast('Kaydedildi');
  } catch (e) { toast('Hata: ' + e.message); }
};
$('#del').onclick = async () => {
  if (!current) return;
  if ($('#del').dataset.sure !== current.id) { $('#del').dataset.sure = current.id; $('#del').textContent = 'Emin misiniz? Tekrar basın'; return; }
  await api('/works/' + current.id, 'DELETE');
  D.works = D.works.filter(w => w !== current); $('#del').textContent = 'Sil'; $('#del').dataset.sure = '';
  $('#drawer').classList.remove('on'); renderWorks(); toast('Silindi (yedek data/backups içinde)');
};

// ---------- kategoriler ----------
function renderCats() {
  $('#cats').innerHTML = D.categories.map((c, i) => `<div class="item" data-id="${c.id}">
    <div class="ord"><button data-up="${i}">↑</button><button data-down="${i}">↓</button></div>
    <div class="grid">
      <input type="text" value="${esc(c.name)}" data-k="name">
      <select data-k="group"><option value="format" ${c.group === 'format' ? 'selected' : ''}>Biçim</option><option value="topic" ${c.group !== 'format' ? 'selected' : ''}>Konu</option></select>
      <input type="text" value="${esc(c.description)}" data-k="description" placeholder="Kısa açıklama (panoda başlığın altında)">
      ${c.group === 'format' ? `<input type="color" value="${esc(c.color || '#e8e5dd')}" data-k="color" title="Pano rengi" style="width:44px;height:36px;padding:2px">` : ''}
    </div>
    <div style="display:flex;gap:6px;align-items:center"><span class="label">${D.works.filter(w => w.categories.includes(c.id)).length} iş</span><button class="btn" data-savecat="${c.id}">Kaydet</button><button class="btn warn" data-delcat="${c.id}">Sil</button></div>
  </div>`).join('');
}
$('#cats').addEventListener('click', async e => {
  const t = e.target;
  if (t.dataset.up || t.dataset.down) {
    const i = +(t.dataset.up ?? t.dataset.down), j = t.dataset.up !== undefined ? i - 1 : i + 1;
    if (j < 0 || j >= D.categories.length) return;
    [D.categories[i], D.categories[j]] = [D.categories[j], D.categories[i]];
    await api('/categories', 'PUT', D.categories.map(c => c.id)); renderCats(); toast('Sıra kaydedildi');
  }
  if (t.dataset.savecat) {
    const box = t.closest('.item'), body = {};
    box.querySelectorAll('[data-k]').forEach(el => (body[el.dataset.k] = el.value));
    Object.assign(D.categories.find(c => c.id === t.dataset.savecat), await api('/categories/' + t.dataset.savecat, 'PUT', body));
    renderCats(); toast('Kategori kaydedildi');
  }
  if (t.dataset.delcat) {
    if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Emin misiniz?'; return; }
    await api('/categories/' + t.dataset.delcat, 'DELETE');
    D.categories = D.categories.filter(c => c.id !== t.dataset.delcat);
    D.works.forEach(w => (w.categories = w.categories.filter(x => x !== t.dataset.delcat)));
    renderCats(); renderWorks(); toast('Kategori silindi');
  }
});
$('#newcat').onclick = async () => {
  const c = await api('/categories', 'POST', { name: 'New category', group: 'topic', description: '' });
  c.id = c.id; D.categories.push(c); renderCats(); toast('Eklendi; adını yazıp kaydedin');
};

// ---------- ana sayfa ----------
const THEMES = [['classic', 'Klasik (paneller)'], ['drawers', 'Çekmeceler']];
function renderHome() {
  const th = D.home.theme || 'classic';
  $('#theme').innerHTML = THEMES.map(([v, n]) => `<label class="label" style="margin-right:18px"><input type="radio" name="theme" value="${v}" ${th === v ? 'checked' : ''}> ${n}</label>`).join('') +
    ` <a class="label" href="./?theme=${th === 'drawers' ? 'classic' : 'drawers'}" target="_blank" rel="noopener" style="margin-left:8px">Diğerini önizle ↗</a>`;
  $('#sections').style.opacity = th === 'drawers' ? .45 : 1;
  $('#sections').innerHTML = D.home.sections.map((s, i) => `<div class="item" data-i="${i}">
    <div class="ord"><button data-sup="${i}">↑</button><button data-sdown="${i}">↓</button></div>
    <div class="grid">
      <b style="font-weight:500">${esc(SECTION_NAMES[s.type] || s.type)}</b>
      <input type="text" value="${esc(s.title)}" data-k="title" placeholder="Başlık">
      <input type="text" value="${esc(s.subtitle || '')}" data-k="subtitle" placeholder="Alt başlık">
    </div>
    <label class="label"><input type="checkbox" data-k="visible" ${s.visible ? 'checked' : ''}> Görünür</label></div>`).join('');
}
$('#sections').addEventListener('click', e => {
  const t = e.target, a = t.dataset.sup ?? t.dataset.sdown; if (a === undefined) return;
  collectHome();
  const i = +a, j = t.dataset.sup !== undefined ? i - 1 : i + 1, S = D.home.sections;
  if (j < 0 || j >= S.length) return; [S[i], S[j]] = [S[j], S[i]]; renderHome();
});
function collectHome() {
  const t = document.querySelector('#theme input[name=theme]:checked'); if (t) D.home.theme = t.value;
  document.querySelectorAll('#sections .item').forEach(box => {
    const s = D.home.sections[+box.dataset.i];
    box.querySelectorAll('[data-k]').forEach(el => (s[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value));
  });
}
$('#theme').addEventListener('change', () => { collectHome(); renderHome(); });
$('#savehome').onclick = async () => { collectHome(); D.home = await api('/home', 'PUT', D.home); renderHome(); toast('Ana sayfa kaydedildi'); };

// ---------- Selected (home.selected: iş id'leri, sitedeki sırayla) ----------
const sel = () => (D.home.selected = (D.home.selected || []).filter(id => D.works.some(w => w.id === id)));
const inSel = id => (D.home.selected || []).includes(id);
const thumb = w => { const u = w.image || (w.embed?.type === 'youtube' ? `https://i.ytimg.com/vi/${w.embed.id}/hqdefault.jpg` : ''); return u ? `<img src="${esc(u.startsWith('uploads/') ? `img?u=${encodeURIComponent(u)}&w=200` : u)}" alt="" loading="lazy">` : '<span class="ni"></span>'; };
async function saveSel(msg) {
  const before = JSON.stringify(D.home.selected);
  try { D.home = await api('/home', 'PUT', { ...D.home, selected: sel() }); toast(msg); }
  catch (e) { toast('Kaydedilemedi: ' + e.message); }
  renderSel(); renderWorks();
}
async function toggleSel(id, quiet) {
  const L = sel(), i = L.indexOf(id), w = D.works.find(x => x.id === id);
  if (i < 0) L.push(id); else L.splice(i, 1);
  await saveSel(quiet ? 'Kaydedildi' : i < 0 ? `Selected'a eklendi (${L.length}. sırada)${(w?.excerpt || '').trim() ? '' : '. Kısa açıklaması yok, ekleyin'}` : "Selected'dan çıkarıldı");
}
function renderSel() {
  const L = sel();
  $('#sel').innerHTML = L.length ? L.map((id, i) => { const w = D.works.find(x => x.id === id); return `<div class="srow" data-id="${esc(id)}">
    <span class="n">${i + 1}</span>${thumb(w)}<span class="t"><b>${esc(w.title)}</b><span class="label">${esc(w.outlet)}${w.date ? ' · ' + esc(w.date) : ''}${w.draft ? ' · taslak, sitede görünmez' : ''}</span>${(w.excerpt || '').trim() ? '' : `<button class="noex" data-edit="${esc(id)}">Kısa açıklama yok · ekle</button>`}</span>
    <span class="act"><button data-m="-1" title="Öne al" ${i ? '' : 'disabled'}>↑</button><button data-m="1" title="Arkaya al" ${i < L.length - 1 ? '' : 'disabled'}>↓</button><button data-x title="Çıkar">×</button></span></div>`; }).join('')
    : '<p class="label" style="opacity:.6">Liste boş: Selected çekmecesi görünmez.</p>';
}
$('#sel').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.edit) return openWork(D.works.find(w => w.id === b.dataset.edit));
  const L = sel(), i = L.indexOf(b.closest('.srow').dataset.id);
  if (b.dataset.x !== undefined) { L.splice(i, 1); return saveSel("Selected'dan çıkarıldı"); }
  const j = i + +b.dataset.m; if (j < 0 || j >= L.length) return;
  [L[i], L[j]] = [L[j], L[i]]; saveSel('Sıra kaydedildi');
});
$('#seladd').addEventListener('input', () => {
  const q = $('#seladd').value.trim().toLocaleLowerCase('tr');
  const r = q.length < 2 ? [] : D.works.filter(w => !inSel(w.id) && `${w.title} ${w.titleEn || ''} ${w.outlet}`.toLocaleLowerCase('tr').includes(q)).slice(0, 8);
  $('#selres').innerHTML = r.map(w => `<button data-add="${esc(w.id)}">${esc(w.title)} <span class="label">· ${esc(w.outlet)}${w.date ? ' · ' + esc(w.date) : ''}</span></button>`).join('');
  $('#selres').classList.toggle('on', r.length > 0);
});
$('#selres').addEventListener('click', async e => {
  const b = e.target.closest('[data-add]'); if (!b) return;
  $('#seladd').value = ''; $('#selres').classList.remove('on');
  await toggleSel(b.dataset.add);
});
document.addEventListener('click', e => { if (!e.target.closest('.selbox')) $('#selres').classList.remove('on'); });

// ---------- site ----------
function renderSite() {
  const s = D.site;
  $('#siteform').innerHTML = `
    <div class="two"><div class="f"><span class="label">Ad</span><input type="text" name="name" value="${esc(s.name)}"></div>
    <div class="f"><span class="label">Unvan</span><input type="text" name="title" value="${esc(s.title)}"></div></div>
    <div class="two"><div class="f"><span class="label">Şehir</span><input type="text" name="location" value="${esc(s.location)}"></div>
    <div class="f"><span class="label">E-posta (boş bırakılırsa gösterilmez)</span><input type="text" name="email" value="${esc(s.email)}"></div></div>
    <div class="f"><span class="label">Giriş metni</span><textarea name="intro" rows="2">${esc(s.intro)}</textarea></div>
    <div class="f"><span class="label">Biyografi (paragrafları boş satırla ayırın)</span><textarea name="bio" rows="10">${esc(s.bio.join('\n\n'))}</textarea></div>
    <div class="f"><span class="label">Diller</span><input type="text" name="languages" value="${esc(s.languages)}"></div>
    <div class="two"><div class="f"><span class="label">Şu an (Currently)</span><input type="text" name="currently" value="${esc(s.currently || '')}"></div>
    <div class="f"><span class="label">Portre görseli (URL)</span><input type="text" name="portrait" value="${esc(s.portrait || '')}"></div></div>
    <div class="f"><span class="label">Sosyal bağlantılar (her satıra: Ad | URL)</span><textarea name="socials" rows="4">${esc(s.socials.map(x => `${x.name} | ${x.url}`).join('\n'))}</textarea></div>`;
}
$('#savesite').onclick = async () => {
  const f = new FormData($('#siteform'));
  const s = { ...D.site };
  ['name', 'title', 'location', 'email', 'intro', 'languages', 'currently', 'portrait'].forEach(k => (s[k] = f.get(k).trim()));
  s.bio = f.get('bio').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
  s.socials = f.get('socials').split('\n').map(l => l.split('|').map(x => x.trim())).filter(x => x[0] && x[1]).map(([name, url]) => ({ name, url }));
  D.site = await api('/site', 'PUT', s); toast('Site bilgileri kaydedildi');
};

start();

// ---------- yedekler ----------
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';
const when = t => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
async function renderBackups() {
  $('#bkrows').innerHTML = '<tr><td colspan="4" class="label">Yükleniyor…</td></tr>';
  try {
    const r = await api('/backups');
    $('#bkinfo').textContent = `Şu an sitede ${r.current} iş var · ${r.backups.length} yedek`;
    $('#bkrows').innerHTML = r.backups.map(b => `<tr><td>${esc(when(b.time))}</td><td>${b.works}${b.works !== r.current ? ` <span class="label">(${b.works > r.current ? '+' : ''}${b.works - r.current})</span>` : ''}</td><td>${kb(b.size)}</td>
      <td style="text-align:right;white-space:nowrap"><button class="btn" data-dl="${esc(b.name)}">İndir</button> <button class="btn warn" data-restore="${esc(b.name)}">Bu hâle dön</button></td></tr>`).join('')
      || '<tr><td colspan="4" class="label">Henüz yedek yok. İlk kayıttan sonra burada görünür.</td></tr>';
  } catch (e) { $('#bkrows').innerHTML = `<tr><td colspan="4">${esc(e.message)}</td></tr>`; }
}
document.querySelector('.tabs [data-tab=backups]').addEventListener('click', renderBackups);
$('#dlcurrent').onclick = () => S.download('/backups/current', 'janset-icerik.json').catch(e => toast('Hata: ' + e.message));
$('#bkrows').addEventListener('click', async e => {
  const dl = e.target.dataset.dl, rs = e.target.dataset.restore;
  if (dl) return S.download('/backups/' + dl, dl).catch(err => toast('Hata: ' + err.message));
  if (!rs) return;
  if (e.target.dataset.sure !== '1') { e.target.dataset.sure = '1'; e.target.textContent = 'Emin misiniz? Tekrar basın'; return; }
  e.target.disabled = true; e.target.textContent = 'Geri yükleniyor…';
  try { const r = await api('/backups/' + rs, 'POST'); toast(`Geri yüklendi: ${r.works} iş`); setTimeout(() => location.reload(), 900); }
  catch (err) { toast('Hata: ' + err.message); renderBackups(); }
});
