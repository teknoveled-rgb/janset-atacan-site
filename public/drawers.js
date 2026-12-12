// "Drawers" theme for the whole site: home (hero + Selected + one drawer per format), and full-page drawers on top for
// a work (work/<slug>), all work (work, category/<slug>) and About. Scrolling opens the next drawer; a closed drawer
// opens on click. Served for /, /work, /category/* and /work/* when the theme is chosen in admin.
(async () => {
  const { esc, load, img, cover, outletName, ol, caps, embedHTML, BASE, route } = JA;
  const d = await load();
  const { site, categories, works } = d;
  const bySlug = new Map(works.map(w => [w.slug, w]));
  const yt = w => w.embed?.type === 'youtube' ? w.embed.id : '';
  const ig = w => w.embed?.type === 'instagram' ? w.embed.id : '';
  const im = (w, sz = 800) => img(cover(w), sz);
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dt = s => { if (!s) return ''; const [y, m] = String(s).split('-'); return m ? `${MO[m - 1]} ${y}` : y; };
  const byDate = (a, b) => (b.date || '0').localeCompare(a.date || '0');
  const has = (w, k) => (w.categories || []).includes(k);
  const trLike = t => /[çğıöşüÇĞİÖŞÜ]/.test(t);
  // title shown on the site: the English title when there is one; Turkish originals keep lang="tr"
  const titleOf = w => w.titleEn || w.title;
  const langOf = w => w.titleEn ? 'en' : w.lang === 'en' ? 'en' : w.lang === 'tr' ? 'tr' : trLike(w.title) ? 'tr' : 'en';
  // card heading + upper line (uppercase-safe: Turkish words get İ, English get I)
  const head = w => {
    if (w.outlet === 'KAFA' && w.issue) {
      const b = outletName(w), h = w.cardTitle || w.title.replace(/^KAFA\s*·\s*Sayı\s*\d+\s*·\s*/, '');
      return { h: `${b !== 'KAFA' ? `<span lang="tr">${esc(b)}</span> · ` : ''}<span lang="${w.cardTitle ? 'en' : langOf(w)}">${esc(h)}</span>`, s: `<span lang="tr">KAFA · Sayı ${esc(w.issue)}</span>` };
    }
    return { h: `<span lang="${langOf(w)}">${esc(titleOf(w))}</span>`, s: ol(w) };
  };
  const kline = w => `${head(w).s}${w.date ? ` · <span lang="en">${dt(w.date)}</span>` : ''}`;
  const visual = w => !!cover(w) || !!ig(w);
  // icons are drawn, not typed: iOS and Android show ▶ ↗ → as coloured emoji
  const svg = (d, vb = '0 0 24 24') => `<svg class="ic" viewBox="${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    right: svg('<path d="M4 12h15M13 6l6 6-6 6"/>'), left: svg('<path d="M20 12H5M11 6l-6 6 6 6"/>'),
    out: svg('<path d="M7 17 17 7M9 7h8v8"/>'), close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    play: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>`,
  };

  // Selected: the ordered list from admin (home.selected, work ids); without it, the old rule (starred works, agreed order first)
  const BEST = ['zirve-icinde-zirve', 'kaotik-hisler', 'kaliplarin-disinda', 'deprem-belgesel', 'almanyada-afd', 'sesli-ekonomi-ve-cnbc', 'derin-duygulara', 'eski-carsi', 'secim-101', 'muzik-kafasi-eylul', 'kokleri-tanidik', 'medyascope-english'];
  const rank = w => { const i = BEST.findIndex(p => w.slug.startsWith(p)); return i < 0 ? 99 : i; };
  const byId = new Map(works.map(w => [w.id, w]));
  const best = Array.isArray(d.home?.selected) ? d.home.selected.map(id => byId.get(id)).filter(Boolean)
    : works.filter(w => cover(w) && (w.featured || rank(w) < 99) && !/bozcaada/.test(w.slug)).sort((a, b) => rank(a) - rank(b) || byDate(a, b)).slice(0, 12);
  const inSel = new Set(best.map(w => w.slug));
  // a format drawer skips what Selected already shows (they stay in See all); starred first, then newest
  const pick = (k, max) => {
    // On Feed holds the Instagram posts; the other drawers show pictures and video
    // Projects is short and every project counts: one without a picture shows as a text card
    const ok = w => has(w, k) && (k === 'sosyal' ? ig(w) : k === 'proje' || !!cover(w));
    const order = l => {
      const f = l.filter(w => w.featured).sort(byDate), r = l.filter(w => !w.featured).sort(byDate);
      if (k !== 'dijital') return [...f, ...r];
      // Online: starred first, then the rest taken in turn from each outlet so one outlet does not fill the row
      const pool = {}; r.forEach(w => (pool[w.outlet] = pool[w.outlet] || []).push(w));
      const out = [...f], n = {}; f.forEach(w => (n[w.outlet] = (n[w.outlet] || 0) + 1));
      while (Object.values(pool).some(a => a.length)) { const o = Object.keys(pool).filter(x => pool[x].length).sort((a, b) => (n[a] || 0) - (n[b] || 0) || byDate(pool[a][0], pool[b][0]))[0]; out.push(pool[o].shift()); n[o] = (n[o] || 0) + 1; }
      return out;
    };
    const own = order(works.filter(w => ok(w) && !inSel.has(w.slug)));
    // a short drawer (Projects) keeps its Selected pieces, after its own
    const list = (own.length < 6 ? [...own, ...order(works.filter(w => ok(w) && inSel.has(w.slug)))] : own).slice(0, max);
    return { list, more: works.filter(w => has(w, k)).length > list.length };
  };

  const formats = categories.filter(c => c.group === 'format');
  const topics = categories.filter(c => c.group !== 'format' && works.some(w => has(w, c.id)));
  const DR = [{ k: 'sel', v: 'Selected', list: best, more: false },
    ...formats.map(c => ({ k: c.id, v: c.name, slug: c.slug, ...pick(c.id, c.id === 'dijital' ? 12 : 14) })).filter(g => g.list.length)];
  const lists = Object.fromEntries(DR.map(g => [g.k, g]));
  const C = [['#FDFDFD', '#1E1299'], ['#1E1299', '#FDFDFD'], ['#E8E6F6', '#1E1299'], ['#F3F1EC', '#1E1299'], ['#0F0B3D', '#FDFDFD'], ['#C9C4F0', '#1E1299'], ['#1E1299', '#FDFDFD'], ['#E8E6F6', '#1E1299']];

  // a card: image (or Instagram post in the feed drawer, or a text tile when there is no picture)
  const card = (w, k, c, opt = {}) => {
    const { h } = head(w), st = `style="--c:${Math.min(c, 7)}"`;
    const meta = `<div class="k up">${kline(w)}</div><h3>${h}</h3>${k === 'sel' ? `<p class="ex">${esc(w.excerpt || '')}</p>` : ''}`;
    if (opt.feed && ig(w) && !w.image) return `<a class="card post" href="work/${esc(w.slug)}" data-s="${esc(w.slug)}" data-k="${k}" ${st}><div class="im igb" data-ig="${esc(ig(w))}"></div>${meta}</a>`;
    const pic = cover(w) ? `<img src="${esc(im(w))}" alt="" decoding="async" loading="${c < 5 && !opt.lazy ? 'eager' : 'lazy'}">`
      : `<div class="tile"><span class="up">${ol(w)}${ig(w) ? ' · Instagram' : ''}</span><q lang="${langOf(w)}">${esc((w.excerpt || titleOf(w)).slice(0, 220))}</q></div>`;
    return `<a class="card" href="work/${esc(w.slug)}" data-s="${esc(w.slug)}" data-k="${k}" ${st}><div class="im">${pic}</div>${meta}</a>`;
  };

  const st = document.getElementById('st');
  const [first, ...rest] = site.name.split(' ');
  st.innerHTML = `<div class="dr hero open">
      <div class="sp"><span class="ar">${I.right}</span><span class="lb">${esc(site.name)}</span></div>
      <div class="bd"><div class="tx"><nav><a href="work" data-go="work">All work</a><a href="#about" data-about>About</a><a href="#contact" data-contact>Contact</a></nav><h1><span class="ln"><span>${esc(first)}</span></span><span class="ln"><span>${esc(rest.join(' '))}</span></span></h1>
        <div class="meta"><div class="up" lang="en"><div>${esc(site.title)}</div><div>${esc(site.location)}</div></div><p>${esc(site.intro)}</p></div></div>
        <div class="ph"><img src="assets/janset-hero.jpg" alt="${esc(site.name)}" decoding="async" fetchpriority="high"></div></div></div>` +
    DR.map(g => `<div class="dr fmt ${g.k === 'sel' ? 'sel' : ''} ${g.k === 'sosyal' ? 'feed' : ''}">
      <div class="sp"><span class="ar">${I.right}</span><span class="lb">${esc(g.v)}</span></div>
      <div class="bd"><div class="hd"><h2>${esc(g.v)}</h2>${g.more ? `<a class="all" href="category/${esc(g.slug)}" data-go="category/${esc(g.slug)}">See all <span>${I.right}</span></a>` : ''}</div>
        <div class="row">${g.list.map((w, c) => card(w, g.k, c, { feed: 1 })).join('')}</div>
        <div class="prog"><i></i></div></div></div>`).join('');
  const drs = [...st.children], N = drs.length;
  drs.forEach((el, j) => { const [bg, fg] = C[j % C.length]; el.style.setProperty('--bg', bg); el.style.setProperty('--fg', fg); el.style.setProperty('--line', `color-mix(in srgb, ${fg} 22%, transparent)`); el.style.setProperty('--i', j); });

  // YouTube covers that come as 4:3 frames carry black bars top and bottom: mark them so CSS crops the bars away
  document.addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG' && /ytimg/.test(decodeURIComponent(i.src)) && Math.abs(i.naturalWidth / i.naturalHeight - 4 / 3) < .02) i.classList.add('lb'); }, true);
  // Instagram posts load only when their drawer opens (or scrolls into view on phones)
  // the address Instagram's own embed.js builds (with the embedding site); the bare /embed/ address can stay blank on phones
  const igSrc = (id, cap) => `https://www.instagram.com/p/${encodeURIComponent(id)}/embed/${cap ? 'captioned/' : ''}?cr=1&v=14&wp=${Math.round(Math.min(540, innerWidth))}&rd=${encodeURIComponent(location.origin)}&rp=${encodeURIComponent(location.pathname)}`;
  const loadIG = root => root.querySelectorAll('[data-ig]:not(.on)').forEach(b => { b.classList.add('on'); b.innerHTML = `<iframe src="${esc(igSrc(b.dataset.ig))}" title="Instagram post" scrolling="no" allowtransparency="true" frameborder="0"></iframe>`; igFallback(b); });
  // a post that has not drawn itself after 8 s (blocked, offline) becomes a text tile instead of a blank box
  const igOK = new WeakSet();
  addEventListener('message', e => { if (/instagram\.com$/.test((() => { try { return new URL(e.origin).hostname; } catch { return ''; } })())) document.querySelectorAll('.igb iframe, iframe.ig').forEach(f => { if (f.contentWindow === e.source) igOK.add(f); }); });
  const igFallback = b => setTimeout(() => {
    const f = b.querySelector('iframe'); if (!f || igOK.has(f)) return;
    const w = bySlug.get(b.closest('[data-s]')?.dataset.s); if (!w) return;
    b.classList.add('fail'); b.innerHTML = `<div class="tile"><span class="up">${ol(w)} · Instagram</span><q lang="${langOf(w)}">${esc((w.excerpt || titleOf(w)).slice(0, 220))}</q></div>`;
  }, 8000);
  const igIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { loadIG(e.target.parentNode); igIO.unobserve(e.target); } }), { rootMargin: '200px' });

  /* footer: contact */
  const so = site.socials || [];
  const mail = site.email ? `<a class="mail" href="#" data-u="${esc(site.email.split('@')[0])}" data-d="${esc(site.email.split('@')[1] || '')}">${esc(site.email.replace('@', ' [at] '))}</a>` : '<span></span>';
  const FT = document.getElementById('ft');
  FT.innerHTML = `<div class="row">${mail}${so.slice(0, 3).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('')}</div><div class="wm"><span>${esc(first)}</span><span>${esc(rest.join(' '))}</span></div><div class="rule"></div>`;

  /* ---------- full-page drawer: a work, all work, About ---------- */
  const DT = document.getElementById('dt'), PN = DT.querySelector('.pn');
  const FMT = Object.fromEntries(formats.map(c => [c.id, c.name]));
  let dtOpen = false, ctx = null, allState = { slug: '', q: '' };
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const goLabel = w => /youtu/.test(w.url || '') ? 'Watch on YouTube' : /instagram\.com/.test(w.url || '') ? 'View on Instagram' : `Read on ${outletName(w) || host(w.url)}`;
  const bar = (left, nav) => `<div class="bar"><div class="nv"><b>${esc(left)}</b>${nav ? `<button data-nav="-1">${I.left} Previous</button><button data-nav="1">Next ${I.right}</button>` : ''}</div><button class="cl" data-close>Close <b>${I.close}</b></button></div>`;
  const reveal = () => {
    if (!dtOpen) { dtOpen = true; DT.classList.add('on'); document.documentElement.style.overflow = 'hidden'; return; }
    const a = PN.querySelector('.art, .ab, .aw'); if (!a) return; a.style.transition = 'none'; a.style.opacity = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { a.style.transition = 'opacity .5s'; a.style.opacity = 1; }));
  };
  const showWork = (slug, k) => {
    const w = bySlug.get(slug); if (!w) return false;
    const g = (lists[k] && lists[k].list.some(x => x.slug === slug)) ? lists[k] : (DR.find(g => g.list.some(x => x.slug === slug)) || null);
    const list = g ? g.list : [w];
    ctx = { k: g?.k, list, i: list.findIndex(x => x.slug === slug) };
    const { h } = head(w);
    const extra = (w.embeds || []).map(e => e.type === 'youtube' ? `<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${esc(e.id)}" loading="lazy" allow="encrypted-media; fullscreen" allowfullscreen></iframe></div>` : embedHTML(e)).join('');
    const media = yt(w) ? `<div class="vid"><img src="${esc(im(w, 1800))}" alt=""><button data-yt="${esc(yt(w))}" aria-label="Play"><span>${I.play}</span></button></div>`
      : ig(w) && !w.image ? `<iframe class="ig" src="${esc(igSrc(ig(w), 1))}" title="Instagram post" scrolling="no" allowtransparency="true" frameborder="0"></iframe>`
      // the cover is only the card picture when the work carries its own videos (embeds): the detail shows just those
      : cover(w) && !(w.embeds || []).length ? `<img src="${esc(im(w, 1800))}" alt="">` : '';
    const fm = (w.categories || []).filter(c => FMT[c]).map(c => FMT[c]).join(', ');
    const orig = w.title; // every work shows its title as published
    const more = g ? g.list.filter(x => x.slug !== slug).slice(0, 4) : [];
    PN.innerHTML = bar(g ? g.v : 'All work', list.length > 1) + `
      <div class="art"><div class="md">${media}${extra}</div>
        <div class="tx"><div class="k up">${kline(w)}</div>
          <h2>${h}</h2>
          ${w.excerpt ? `<p class="lead">${esc(w.excerpt)}</p>` : ''}
          ${w.description ? `<p class="ds">${esc(w.description)}</p>` : ''}
          ${w.url ? `<a class="go" href="${esc(w.url)}" target="_blank" rel="noopener">${esc(goLabel(w))} <span>${I.out}</span></a>` : ''}
          <dl>${orig ? `<dt>Original title</dt><dd lang="${trLike(orig) || w.lang === 'tr' ? 'tr' : 'en'}">${esc(orig)}</dd>` : ''}${w.role ? `<dt>Role</dt><dd>${esc(w.role)}</dd>` : ''}${fm ? `<dt>Format</dt><dd>${esc(fm)}</dd>` : ''}</dl>
        </div></div>
      ${more.length ? `<div class="more"><h4>More in ${esc(g.v)}</h4><div class="rw">${more.map((x, c) => card(x, g.k, c, { lazy: 1, feed: 1 })).join('')}</div></div>` : ''}`;
    PN.querySelectorAll('.more [data-ig]').forEach(b => igIO.observe(b));
    PN.scrollTop = 0; reveal(); document.title = `${titleOf(w)} · ${site.name}`; return true;
  };

  // all work: filters by format and topic, search; newest first
  const allGrid = () => {
    const c = categories.find(x => x.slug === allState.slug);
    const q = allState.q.trim().toLocaleLowerCase('tr');
    const list = works.filter(w => (!c || has(w, c.id)) && (!q || [w.title, w.titleEn, w.outlet, w.excerpt, w.description].join(' ').toLocaleLowerCase('tr').includes(q))).sort(byDate);
    lists.all = { k: 'all', v: c ? c.name : 'All work', list };
    return list.length ? list.map((w, i) => card(w, 'all', i, { lazy: 1, feed: 1 })).join('') : `<p class="none">Nothing matches.</p>`;
  };
  const chip = (c, on) => `<a class="chip ${on ? 'on' : ''}" href="${c ? 'category/' + esc(c.slug) : 'work'}" data-go="${c ? 'category/' + esc(c.slug) : 'work'}" data-replace>${esc(c ? c.name : 'All')}</a>`;
  const showAll = slug => {
    ctx = null;
    const c = categories.find(x => x.slug === slug);
    const fresh = !PN.querySelector('.aw');
    allState.slug = c ? slug : '';
    if (fresh) allState.q = '';
    PN.innerHTML = bar('All work', false) + `<div class="aw">
      <div class="ah"><div><h2>${esc(c ? c.name : 'All work')}</h2>${c?.description ? `<p>${esc(c.description)}</p>` : ''}</div>
        <input class="q" type="search" placeholder="Search" value="${esc(allState.q)}" aria-label="Search work"></div>
      <div class="chips">${chip(null, !c)}${formats.map(f => chip(f, c?.id === f.id)).join('')}</div>
      ${topics.length ? `<div class="chips sub">${topics.map(t => chip(t, c?.id === t.id)).join('')}</div>` : ''}
      <div class="grid">${allGrid()}</div></div>`;
    const watchIG = () => PN.querySelectorAll('.grid [data-ig]').forEach(b => igIO.observe(b));
    PN.querySelector('.q').addEventListener('input', e => { allState.q = e.target.value; PN.querySelector('.grid').innerHTML = allGrid(); watchIG(); });
    watchIG();
    if (fresh) PN.scrollTop = 0;
    reveal(); document.title = `${c ? c.name : 'All work'} · ${site.name}`;
  };
  const showAbout = () => {
    ctx = null;
    const p = site.portrait ? img(site.portrait, 1200) : 'assets/janset-hero.jpg';
    PN.innerHTML = bar('About', false) + `<div class="ab"><div><img src="${esc(p)}" alt="${esc(site.name)}"></div><div>
      <h2>${esc(site.name)}</h2>${(site.bio || []).map(x => `<p>${esc(x)}</p>`).join('')}
      <dl>${site.currently ? `<dt>Currently</dt><dd>${esc(site.currently)}</dd>` : ''}${site.languages ? `<dt>Languages</dt><dd>${esc(site.languages)}</dd>` : ''}
      ${site.email ? `<dt>Contact</dt><dd>${mail}</dd>` : ''}${so.length ? `<dt>Elsewhere</dt><dd>${so.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('')}</dd>` : ''}</dl></div></div>`;
    PN.scrollTop = 0; reveal(); document.title = `About · ${site.name}`;
  };
  const HOME_TITLE = `${site.name} · ${site.title}`;
  const closeDT = () => { if (!dtOpen) return; dtOpen = false; DT.classList.remove('on'); document.documentElement.style.overflow = ''; document.title = HOME_TITLE; setTimeout(() => { if (!dtOpen) PN.innerHTML = ''; }, 800); };
  const fromURL = () => {
    const r = route(), m = r.match(/^work\/(.+)$/), c = r.match(/^category\/([^/]+)$/);
    if (m) { if (!showWork(m[1], ctx?.k)) { history.replaceState(null, '', BASE + 'work'); showAll(''); } }
    else if (c) showAll(c[1]);
    else if (r === 'work') showAll('');
    else if (location.hash === '#about') showAbout();
    else closeDT();
  };
  const push = (path, replace) => { history[replace ? 'replaceState' : 'pushState']({ drawer: (history.state?.drawer || 0) + (replace ? 0 : 1) }, '', BASE + path); fromURL(); };
  const shut = () => { if (history.state?.drawer) history.back(); else { history.pushState(null, '', BASE); closeDT(); } };
  addEventListener('popstate', fromURL);

  document.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const c = e.target.closest('[data-s]');
    if (c) { e.preventDefault(); const dr = c.closest('.dr'); if (dr && !dr.classList.contains('open') && mq.matches) return; ctx = { k: c.dataset.k }; push('work/' + c.dataset.s); return; }
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); const dr = g.closest('.dr'); if (dr && !dr.classList.contains('open') && mq.matches) return; push(g.dataset.go, g.hasAttribute('data-replace') && dtOpen); return; }
    if (e.target.closest('[data-about]')) { e.preventDefault(); push('#about'); return; }
    if (e.target.closest('[data-contact]')) { e.preventDefault(); if (dtOpen) shut(); jump(FT.offsetTop); return; }
    if (e.target.closest('[data-close]') || e.target.classList.contains('veil')) { shut(); return; }
    const nv = e.target.closest('[data-nav]');
    if (nv && ctx) { const n = ctx.list[(ctx.i + +nv.dataset.nav + ctx.list.length) % ctx.list.length]; push('work/' + n.slug, true); return; }
    const p = e.target.closest('[data-yt]');
    if (p) p.parentNode.insertAdjacentHTML('beforeend', `<iframe src="https://www.youtube-nocookie.com/embed/${esc(p.dataset.yt)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`);
  });
  addEventListener('keydown', e => {
    if (!dtOpen || e.target.matches('input')) return;
    if (e.key === 'Escape') shut();
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') PN.querySelector(`[data-nav="${e.key === 'ArrowRight' ? 1 : -1}"]`)?.click();
  });

  /* ---------- desktop engine ---------- */
  const mq = matchMedia('(min-width: 821px)');
  const sec = document.getElementById('drawers');
  const STEP = 0.85;
  let vh, S, openW, cur = -1;
  const layout = () => {
    if (!mq.matches) return;
    drs.forEach((el, j) => { const x = j <= cur ? j * S : openW + (j - 1) * S; el.style.setProperty('--x', x + 'px'); el.style.zIndex = j + 1; });
  };
  const measure = () => {
    vh = innerHeight; S = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--spine')) || 68;
    openW = innerWidth - (N - 1) * S;
    st.style.setProperty('--openW', openW + 'px');
    sec.style.height = mq.matches ? `${(N - 1) * STEP * vh + vh}px` : '';
    layout();
  };
  const open = i => { if (i === cur) return; cur = i; drs.forEach((el, j) => { el.classList.toggle('open', j === i); el.classList.toggle('next', j === i + 1); }); layout(); if (mq.matches) setTimeout(() => loadIG(drs[i]), 500); };
  const read = () => {
    if (!mq.matches) return;
    const pos = Math.max(0, scrollY - sec.offsetTop) / (STEP * vh);
    const f = pos + 0.5, i = Math.min(N - 1, Math.floor(f));
    if (i !== cur && (Math.floor(f) >= N - 1 || Math.abs(f - Math.round(f)) > 0.03)) open(i);   // small dead zone between drawers; none past the last
  };
  const rowIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { loadIG(e.target); rowIO.unobserve(e.target); } }), { rootMargin: '300px 0px' });
  if (!mq.matches) st.querySelectorAll('.row').forEach(r => { if (r.querySelector('[data-ig]')) rowIO.observe(r); });
  // phones: the section under the sticky header turns its arrow to point along the row; it turns back on leaving
  const here = () => { if (mq.matches) return; drs.forEach(el => { const r = el.getBoundingClientRect(); el.classList.toggle('here', r.top <= 1 && r.bottom > innerHeight * .45); }); };
  addEventListener('scroll', here, { passive: true }); here();

  /* smooth wheel (desktop pointer only); off while a full-page drawer is open */
  const fine = matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let target = scrollY, y = scrollY;
  const maxY = () => document.documentElement.scrollHeight - innerHeight;
  if (fine) {
    addEventListener('wheel', e => { if (e.ctrlKey || dtOpen) return; if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || (e.shiftKey && e.target.closest('.row'))) return; e.preventDefault(); const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY; target = Math.max(0, Math.min(maxY(), target + dy)); }, { passive: false });
    addEventListener('scroll', () => { if (Math.abs(scrollY - y) > 3) target = y = scrollY; }, { passive: true }); // scrollbar, keys, anchors
  }
  const smooth = () => {
    if (!fine || dtOpen) return;
    const dlt = target - y;
    if (Math.abs(dlt) < 0.4) { if (y !== target) { y = target; scrollTo(0, y); } return; }
    y += dlt * 0.17; scrollTo(0, y);
  };
  const goTo = top => { if (fine) target = Math.max(0, Math.min(maxY(), top)); else scrollTo({ top, behavior: 'smooth' }); };
  // straight to a place without travelling through the drawers in between
  const jump = top => { const t = Math.max(0, Math.min(maxY(), top)); target = y = t; scrollTo({ top: t, behavior: 'instant' }); };

  /* hero: photo and name drift a few pixels with the pointer */
  const ph = st.querySelector('.hero .ph img'), h1 = st.querySelector('.hero h1');
  let mx = 0, my = 0, px = 0, py = 0;
  if (fine) addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });

  const tick = () => {
    smooth(); read();
    if (mq.matches && cur > 0) { const row = drs[cur].querySelector('.row'), m = row.scrollWidth - row.clientWidth; drs[cur].querySelector('.prog i').style.transform = `scaleX(${m > 0 ? (row.scrollLeft / m).toFixed(4) : 0})`; }
    if (fine && cur === 0 && !dtOpen) { px += (mx * -14 - px) * .06; py += (my * -10 - py) * .06; ph.style.setProperty('--px', px.toFixed(2) + 'px'); ph.style.setProperty('--py', py.toFixed(2) + 'px'); h1.style.transform = `translate3d(${(px * .35).toFixed(2)}px, ${(py * .35).toFixed(2)}px, 0)`; }
    requestAnimationFrame(tick);
  };

  drs.forEach((el, j) => el.addEventListener('click', e => {
    if (!mq.matches) { if (e.target.closest('.sp')) goTo(el.offsetTop); return; }
    if (el.classList.contains('open')) return; e.preventDefault(); goTo(sec.offsetTop + j * STEP * vh);
  }));
  addEventListener('resize', measure); mq.addEventListener('change', () => { cur = -1; measure(); read(); });
  open(0); measure(); requestAnimationFrame(tick);
  fromURL();
})();
