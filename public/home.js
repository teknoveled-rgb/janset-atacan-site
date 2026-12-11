// Home: hero → about → one panel per format (each rises over the last) → all work. Order/visibility from admin.
(async () => {
  const { ol, caps, pic, smooth, esc, date, load, img, cover, catMap, formatOf, rise, watch, onScrollClass, nav, footer, embedHTML } = JA;
  const data = await load();
  const { site, home, categories, works } = data;
  const cm = catMap(data);
  const formats = categories.filter(c => c.group === 'format');
  const inCat = id => works.filter(w => w.categories?.includes(id));
  const app = document.getElementById('app');

  // panoya girecek işler: önce seçilmiş ve görselli olanlar seçilir, sonra tarihe göre (yeniden eskiye) dizilir
  const byDate = (a, b) => (b.date || '0').localeCompare(a.date || '0');
  const pick = (id, n) => inCat(id)
    .map((w, i) => ({ w, s: (w.featured ? 2 : 0) + (cover(w) || w.embed ? 1 : 0), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map(x => x.w).sort(byDate);
  // Online: önce seçilmiş (yıldızlı) yazılar; kalan yerler yayınlar arasında sırayla paylaştırılır ki pano çeşitli olsun
  const pickVaried = (id, n) => {
    const all = inCat(id).slice().sort(byDate);
    const chosen = all.filter(w => w.featured).slice(0, n);
    const pool = {};
    all.filter(w => !w.featured && cover(w)).forEach(w => (pool[w.outlet] = pool[w.outlet] || []).push(w));
    const counts = {}; chosen.forEach(w => (counts[w.outlet] = (counts[w.outlet] || 0) + 1));
    while (chosen.length < n && Object.values(pool).some(a => a.length)) {
      const o = Object.keys(pool).filter(k => pool[k].length).sort((a, b) => (counts[a] || 0) - (counts[b] || 0))[0];
      chosen.push(pool[o].shift()); counts[o] = (counts[o] || 0) + 1;
    }
    return chosen.sort(byDate);
  };

  const S = {
    hero: () => {
      const reel = works.filter(w => w.featured && cover(w)).slice(0, 7);
      const [first, ...rest] = site.name.split(' ');
      return `<header class="hero watch" id="top">
        <div class="reel">${reel.map((w, i) => pic(cover(w), 1800, i === 0)).join('')}</div>
        <div class="title">
          <h1>${rise(esc(first))}${rise(`<span class="serif">${esc(rest.join(' '))}</span>`)}</h1>
          <div class="tag label fade">${esc(site.title)} · ${esc(site.location)}</div>
        </div>
        <div class="foot">
          <span class="label">Scroll</span>
          <a class="caption" id="caption" href="#"></a>
        </div>
      </header>`;
    },

    about: s => {
      const now = data.experience[0];
      return `<section class="about watch" id="about">
        <div class="kick label fade"><span>${esc(s.title || 'About')}</span><span>${esc(site.location)}</span></div>
        ${site.portrait ? `<div class="portrait fade"><img src="${esc(img(site.portrait))}" alt="${esc(site.name)}"></div>` : ''}
        <p class="lede fade">${esc(site.intro)}</p>
        <div class="bio">${site.bio.map((p, i) => `<p class="fade" style="transition-delay:${.1 + i * .08}s">${esc(p)}</p>`).join('')}</div>
      </section>`;
    },

    panels: () => `<div class="panels">${formats.map((f, n) => panel(f, n) + (n < formats.length - 1 ? '<div class="dwell" aria-hidden="true"></div>' : '')).join('')}</div>`,

    all: s => `<section class="allwork watch">
      <a class="big" href="work">${rise(`${esc(s.title || 'All work')} <span class="serif">in one place</span>`)}<i>→</i></a>
      <div class="counts fade">${formats.concat(categories.filter(c => c.group !== 'format')).map(c => `<a href="category/${esc(c.slug)}">${esc(c.name)}</a>`).join('')}</div>
    </section>`,
  };

  // KAFA sayıları: başlık "Müzik Kafası · A conversation with …" (cardTitle), altında "KAFA · Sayı N"
  function overlay(w) {
    const lang = t => /[çğıöşüÇĞİÖŞÜ]/.test(t) ? 'tr' : 'en';
    if (w.outlet === 'KAFA' && w.issue) {
      const head = w.cardTitle || w.title.replace(/^KAFA\s*·\s*Sayı\s*\d+\s*·\s*/, '');
      const brand = JA.outletName(w);
      return `<h3>${brand !== 'KAFA' ? caps(brand, 'tr') + ' · ' : ''}${caps(head, w.cardTitle ? 'en' : lang(head))}</h3><p lang="tr">KAFA · Sayı ${esc(w.issue)}</p>`;
    }
    return `<h3>${caps(w.title, w.lang === 'en' ? 'en' : w.lang === 'tr' ? 'tr' : lang(w.title))}</h3><p>${ol(w)}</p>`;
  }

  function panel(f, n) {
    const kind = f.id === 'sosyal' ? 'post' : f.id === 'dijital' ? 'text' : 'image';
    const list = f.id === 'dijital' ? pickVaried(f.id, 14) : pick(f.id, f.id === 'basili' ? Infinity : kind === 'post' ? 6 : 12);
    const ratios = ['4/3', '3/4', '16/10', '1/1'];
    const cards = list.map((w, i) => {
      const c = cover(w), href = `work/${esc(w.slug)}`, st = `style="--i:${i}"`;
      if (kind === 'post' && w.embed?.type === 'instagram') return `<div class="card post slide" ${st}>
        <button class="stub" data-embed='${esc(JSON.stringify(w.embed))}'><span class="acct">${ol(w)} on Instagram</span>
          <q>${esc((w.excerpt || w.title).slice(0, 260))}</q><span class="play">Loading post…</span></button>
        <a class="meta" href="${href}"><span>${esc(w.title)}</span><span class="label">${ol(w)}</span></a></div>`;
      if (kind === 'text') return `<a class="card text slide" ${st} href="${href}">
        <div class="img">${c ? pic(c, 800) : `<div class="ph">${ol(w)}</div>`}</div>
        <span class="label">${ol(w)}${w.date ? ' · ' + date(w.date) : ''}</span>
        <h3 lang="${/[çğıöşüÇĞİÖŞÜ]/.test(w.title) ? 'tr' : 'en'}">${esc(w.title)}</h3>${w.excerpt ? `<p>${esc(w.excerpt)}</p>` : ''}</a>`;
      return `<a class="card slide" ${st} href="${href}">
        <div class="img">${c ? pic(c, 1200) : `<div class="ph">${ol(w)}</div>`}
          <div class="over">${overlay(w)}</div></div></a>`;
    }).join('');
    const total = inCat(f.id).length;
    return `<section class="panel watch" id="${esc(f.slug)}" style="--c:${esc(f.color || 'var(--paper-2)')};z-index:${n + 3}">
      
      <div class="rail"><button class="arrow prev" aria-label="Previous">←</button><div class="track">${cards}</div><button class="arrow next" aria-label="Next">→</button></div>
      <div class="foot">
        <div><h2>${rise(esc(f.name))}</h2><p class="tagline fade">${esc(f.description)}</p></div>
        <a class="all fade" href="category/${esc(f.slug)}">See all <i>→</i></a>
      </div>
    </section>`;
  }

  app.innerHTML = nav(data) + home.sections.filter(s => s.visible).map(s => S[s.type]?.(s) || '').join('') + footer(site);

  // hero: slow crossfade through featured work, caption names the piece on screen
  const reel = [...document.querySelectorAll('.hero .reel img')];
  const reelWorks = works.filter(w => w.featured && cover(w)).slice(0, 7);
  const cap = document.getElementById('caption');
  let k = 0;
  const show = () => {
    reel.forEach((im, i) => im.classList.toggle('on', i === k));
    const w = reelWorks[k];
    if (cap && w) { cap.innerHTML = `<b>${esc(w.title)}</b><br><span class="label">${ol(w)}</span>`; cap.href = `work/${w.slug}`; }
  };
  if (reel.length) { show(); setInterval(() => { k = (k + 1) % reel.length; show(); }, 5200); }

  // carousels: arrows page through, never hijack vertical scroll
  document.querySelectorAll('.rail').forEach(r => {
    const t = r.querySelector('.track'), prev = r.querySelector('.prev'), next = r.querySelector('.next');
    const upd = () => { prev.disabled = t.scrollLeft < 8; next.disabled = t.scrollLeft + t.clientWidth > t.scrollWidth - 8; };
    prev.onclick = () => t.scrollBy({ left: -t.clientWidth * 0.8, behavior: 'smooth' });
    next.onclick = () => t.scrollBy({ left: t.clientWidth * 0.8, behavior: 'smooth' });
    t.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); setTimeout(upd, 300);
  });

  // Instagram: panel yaklaşınca hepsi kendiliğinden yüklenir (açılışı yavaşlatmadan)
  const loadPosts = root => root.querySelectorAll('.stub').forEach(b => { b.outerHTML = embedHTML(JSON.parse(b.dataset.embed)); });
  const feedIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { loadPosts(e.target); feedIO.unobserve(e.target); } }), { rootMargin: '120% 0px' });
  document.querySelectorAll('.panel').forEach(p => { if (p.querySelector('.stub')) feedIO.observe(p); });
  document.addEventListener('click', e => { const b = e.target.closest('.stub'); if (b) loadPosts(b.parentElement); });

  smooth(); watch(); onScrollClass();
  if (location.hash) setTimeout(() => document.querySelector(location.hash)?.scrollIntoView(), 120);
})();
