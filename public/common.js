// Shared: data, helpers, nav, footer, entrance animations
window.JA = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const date = (d, long) => {
    if (!d) return '';
    const [y, m, g] = d.split('-').map(Number);
    if (!m) return String(y);
    return long ? `${g ? g + ' ' : ''}${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1].slice(0, 3)} ${y}`;
  };
  // Yerelde Node sunucusu (api, img), GitHub Pages'te derlenmiş data.json ve img/ klasörü
  const STATIC = !!window.JA_STATIC;
  let IMG = {};
  const load = () => fetch(STATIC ? 'data.json' : 'api', { cache: 'no-store' }).then(r => r.json()).then(d => { IMG = d._img || {}; d.works = (d.works || []).filter(w => !w.draft); return d; }); // taslaklar sitede görünmez
  // sitenin kurulu olduğu klasöre göre yol: /v2/work/x → work/x
  const BASE = new URL(document.baseURI).pathname;
  const route = () => decodeURIComponent(location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname.replace(/^\//, '')).replace(/\/+$/, '');
  const img = (u, w = 0) => {
    if (!u) return '';
    if (STATIC) {
      const [k, max] = IMG[u] || [];
      if (!k) return u.startsWith('uploads/') ? u : u;
      const ww = [800, 1200, 1800].filter(x => x <= max).find(x => x >= w) || max;
      return `img/${k}-w${ww}.jpg`;
    }
    if (u.startsWith('uploads/')) return `img?u=${encodeURIComponent(u)}${w ? '&w=' + w : ''}`;
    // &hd: YouTube kapakları artık büyük boyuttan geliyor; eski (bulanık) önbelleği atlat
    return u.startsWith('/') ? u : 'img?u=' + encodeURIComponent(u) + (w ? '&w=' + w : '') + (/ytimg\.com/.test(u) ? '&hd' : '');
  };
  // görsel yüklenince yumuşakça belirir; yüklenene kadar zemin rengi görünür
  const pic = (u, w, eager) => `<img src="${esc(img(u, w))}" alt="" decoding="async" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} class="lz" onload="this.classList.add('ok')">`;
  const cover = w => w.image || (w.embed?.type === 'youtube' ? `https://i.ytimg.com/vi/${w.embed.id}/hqdefault.jpg` : '');
  // yayın adları büyük harfle (.label) gösteriliyor: Türkçe adlar lang="tr" alsın ki Oksijen → OKSİJEN olsun
  // kartlarda yalnız kurum adı; KAFA'da iş hangi ekteyse o (Müzik Kafası / Kitap Kafası / ikisi)
  const outletName = w => {
    if (w.outlet !== 'KAFA') return w.outlet || '';
    const s = w.section || '', m = /Müzik Kafası/.test(s), k = /Kitap Kafası/.test(s);
    return m && k ? 'Müzik Kafası · Kitap Kafası' : m ? 'Müzik Kafası' : k ? 'Kitap Kafası' : 'KAFA';
  };
  const ol = x => { const o = typeof x === 'object' && x ? outletName(x) : x; return `<span lang="${/English|Magazine|Deutschlandfunk/.test(o || '') ? 'en' : 'tr'}">${esc(o)}</span>`; };
  // büyük harfle gösterilen başlıklar: İngilizce kelimeler I, Türkçe kelime ve isimler İ (Yasemin → YASEMİN, with → WITH)
  // İngilizce metinde büyük harfle başlayan kelimeler (isimler) Türkçe sayılır; EN_WORDS bunun istisnaları
  const EN_WORDS = new Set('a an the on in of and with at for to from by conversation conversations essay interview interviews review portrait newsletter september kanye west jenny valentine netflix instagram english magazine executive editor kit media sebastian istanbul biennial philharmonic'.split(' '));
  const caps = (text, base = 'en') => String(text || '').split(/(\s+)/).map(t => {
    if (!t.trim()) return t;
    const bare = t.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/['’]s$/, '');
    const tr = /[çğıöşüÇĞİÖŞÜ]/.test(bare) || (base === 'tr' ? !EN_WORDS.has(bare.toLowerCase()) || bare === bare.toUpperCase() : /^\p{Lu}/u.test(bare) && !EN_WORDS.has(bare.toLowerCase()));
    return `<span lang="${tr ? 'tr' : 'en'}">${esc(t)}</span>`;
  }).join('');
  const catMap = data => Object.fromEntries(data.categories.map(c => [c.id, c]));
  const formatOf = (w, cm) => (w.categories || []).map(id => cm[id]).find(c => c && c.group === 'format');
  const rise = (html, cls = '') => `<span class="rise ${cls}"><span>${html}</span></span>`;

  // Elements with .watch get .in once they enter the viewport
  let io;
  function watch(root = document) {
    io = io || new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: 0.18 });
    root.querySelectorAll('.watch:not(.in), .fade:not(.in)').forEach(el => io.observe(el));
  }
  function onScrollClass() {
    const hero = document.querySelector('.hero');
    const f = () => document.documentElement.classList.toggle('scrolled', !hero || scrollY > innerHeight * 0.6);
    addEventListener('scroll', f, { passive: true }); f();
  }

  function nav(data, active = '') {
    const formats = data.categories.filter(c => c.group === 'format');
    return `<nav class="nav">
      <a href="./" class="home">${esc(data.site.name)}</a>
      <div class="mid">${formats.map(f => `<a href="./#${esc(f.slug)}">${esc(f.name)}</a>`).join('')}</div>
      <div class="end"><a href="./#about">About</a><a href="work" class="${active === 'work' ? 'on' : ''}">All work</a></div>
    </nav>`;
  }
  // e-posta düz metin olarak sayfada durmaz; bağlantı tıklanınca kurulur
  const mailText = e => e.replace('@', ' [at] ');
  function footer(site) {
    const socials = (site.socials || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('');
    return `<footer>
      <div class="contact">
        <span class="label">Contact</span>
        ${site.email ? `<a class="mail" href="#" data-u="${esc(site.email.split('@')[0])}" data-d="${esc(site.email.split('@')[1] || '')}">${esc(mailText(site.email))}</a>` : ''}
      </div>
      <nav class="socials">${socials}</nav>
      <div class="legal label">© ${new Date().getFullYear()} ${esc(site.name)} · ${esc(site.location || '')}</div>
    </footer>`;
  }
  document.addEventListener('click', e => {
    const m = e.target.closest('a.mail'); if (!m) return;
    e.preventDefault(); location.href = 'mailto:' + m.dataset.u + '@' + m.dataset.d;
  });

  // yumuşak kaydırma (Lenis); hareket azaltma tercihinde kapalı
  let lenis = null;
  function smooth() {
    if (!window.Lenis || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.8, smoothWheel: true });
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href*="#"]'); if (!a) return;
      const u = new URL(a.href, location.href); if (u.pathname.replace(/\/$/, '') !== location.pathname.replace(/\/$/, '') || !u.hash) return;
      const t = document.querySelector(u.hash); if (t) { e.preventDefault(); lenis.scrollTo(t, { duration: 1.2 }); history.replaceState(null, '', u.hash); }
    });
    return lenis;
  }

  function embedHTML(e) {
    if (!e) return '';
    if (e.type === 'youtube') return `<iframe class="yt ${e.short ? 'short' : ''}" src="https://www.youtube-nocookie.com/embed/${esc(e.id)}" title="YouTube video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    if (e.type === 'instagram') return `<iframe class="ig" src="https://www.instagram.com/p/${esc(e.id)}/embed/captioned/" title="Instagram post" loading="lazy" scrolling="no"></iframe>`;
    return '';
  }

  // Instagram gömmeleri yüksekliklerini postMessage ile bildirir; iş sayfasındaki gönderi tam boyuna gelsin
  addEventListener('message', e => {
    if (!/instagram\.com$/.test(new URL(e.origin).hostname)) return;
    let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    const h = m && m.type === 'MEASURE' && m.details && m.details.height;
    if (!h) return;
    document.querySelectorAll('iframe.ig').forEach(f => { if (f.contentWindow === e.source && !f.closest('.card')) f.style.height = Math.ceil(h) + 'px'; });
  });

  return { route, BASE, ol, outletName, caps, pic, smooth, esc, date, load, img, cover, catMap, formatOf, rise, watch, onScrollClass, nav, footer, embedHTML };
})();
