// Home, "drawers" theme: hero + one drawer per group (Selected, then each format). Scrolling opens the next drawer;
// a closed drawer opens on click. A work opens in a full-page drawer on top (URL becomes work/<slug>).
(async () => {
  const { esc, load, img, cover, outletName, embedHTML, BASE, route } = JA;
  const d = await load();
  const { site, categories, works } = d;
  const bySlug = new Map(works.map(w => [w.slug, w]));
  const yt = w => w.embed?.type === 'youtube' ? w.embed.id : '';
  const im = (w, sz = 800) => img(cover(w), sz);
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dt = s => { if (!s) return ''; const [y, m] = String(s).split('-'); return m ? `${MO[m - 1]} ${y}` : y; };
  const byDate = (a, b) => (b.date || '0').localeCompare(a.date || '0');
  const has = (w, k) => (w.categories || []).includes(k);
  // KAFA issues: heading is the piece, subline is the issue
  const head = w => {
    if (w.outlet === 'KAFA' && w.issue) { const b = outletName(w); const h = w.cardTitle || w.title.replace(/^KAFA\s*·\s*Sayı\s*\d+\s*·\s*/, ''); return [`${b !== 'KAFA' ? esc(b) + ' · ' : ''}${esc(h)}`, `<span lang="tr">KAFA · Sayı ${esc(w.issue)}</span>`]; }
    return [esc(w.titleEn || w.title), esc(outletName(w))];
  };
  const withImg = w => !!cover(w);

  // Selected: starred works; the agreed best-work order first, then newest
  const BEST = ['zirve-icinde-zirve', 'kaotik-hisler', 'kaliplarin-disinda', 'deprem-belgesel', 'almanyada-afd', 'sesli-ekonomi-ve-cnbc', 'derin-duygulara', 'eski-carsi', 'secim-101', 'muzik-kafasi-eylul', 'kokleri-tanidik', 'medyascope-english'];
  const rank = w => { const i = BEST.findIndex(p => w.slug.startsWith(p)); return i < 0 ? 99 : i; };
  const best = works.filter(w => withImg(w) && (w.featured || rank(w) < 99) && !/bozcaada/.test(w.slug)).sort((a, b) => rank(a) - rank(b) || byDate(a, b)).slice(0, 12);
  const pick = (k, max) => { const all = works.filter(w => has(w, k) && withImg(w)); const f = all.filter(w => w.featured).sort(byDate); const r = all.filter(w => !w.featured).sort(byDate); return { list: [...f, ...r].slice(0, max), more: all.length > max }; };

  const formats = categories.filter(c => c.group === 'format');
  const DR = [{ k: 'sel', v: 'Selected', list: best, more: false },
    ...formats.map(c => ({ k: c.id, v: c.name, slug: c.slug, ...pick(c.id, c.id === 'dijital' ? 12 : 14) })).filter(g => g.list.length)];
  const lists = Object.fromEntries(DR.map(g => [g.k, g]));
  const C = [['#FDFDFD', '#1E1299'], ['#1E1299', '#FDFDFD'], ['#E8E6F6', '#1E1299'], ['#F3F1EC', '#1E1299'], ['#0F0B3D', '#FDFDFD'], ['#C9C4F0', '#1E1299'], ['#1E1299', '#FDFDFD'], ['#E8E6F6', '#1E1299']];

  const card = (w, k, c) => { const [h, s] = head(w); return `<a class="card" href="work/${esc(w.slug)}" data-s="${esc(w.slug)}" data-k="${k}" style="--c:${Math.min(c, 7)}"><div class="im"><img src="${esc(im(w))}" alt="" decoding="async" loading="${c < 5 ? 'eager' : 'lazy'}"></div><div class="k up">${s}${w.date ? ' · ' + dt(w.date) : ''}</div><h3>${h}</h3>${k === 'sel' ? `<p class="ex">${esc(w.excerpt || '')}</p>` : ''}</a>`; };

  const st = document.getElementById('st');
  const [first, ...rest] = site.name.split(' ');
  st.innerHTML = `<div class="dr hero open">
      <div class="sp"><span class="ar">→</span><span class="lb">${esc(site.name)}</span></div>
      <div class="bd"><div class="tx"><nav><a href="work">Work</a><a href="#" data-about>About</a><a href="#ft">Contact</a></nav><h1><span class="ln"><span>${esc(first)}</span></span><span class="ln"><span>${esc(rest.join(' '))}</span></span></h1>
        <div class="meta"><div class="up"><div>${esc(site.title)}</div><div>${esc(site.location)}</div></div><p>${esc(site.intro)}</p></div></div>
        <div class="ph"><img src="assets/janset-hero.jpg" alt="${esc(site.name)}" decoding="async" fetchpriority="high"></div></div></div>` +
    DR.map(g => `<div class="dr fmt ${g.k === 'sel' ? 'sel' : ''}">
      <div class="sp"><span class="ar">→</span><span class="lb">${esc(g.v)}</span></div>
      <div class="bd"><div class="hd"><h2>${esc(g.v)}</h2>${g.more ? `<a class="all" href="category/${esc(g.slug)}">See all <span>→</span></a>` : ''}</div>
        <div class="row">${g.list.map((w, c) => card(w, g.k, c)).join('')}</div>
        <div class="prog"><i></i></div></div></div>`).join('');
  const drs = [...st.children], N = drs.length;
  // YouTube covers that come as 4:3 frames carry black bars top and bottom: mark them so CSS crops the bars away
  document.addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG' && /ytimg/.test(decodeURIComponent(i.src)) && Math.abs(i.naturalWidth / i.naturalHeight - 4 / 3) < .02) i.classList.add('lb'); }, true);
  drs.forEach((el, j) => { const [bg, fg] = C[j % C.length]; el.style.setProperty('--bg', bg); el.style.setProperty('--fg', fg); el.style.setProperty('--line', `color-mix(in srgb, ${fg} 22%, transparent)`); el.style.setProperty('--i', j); });

  /* footer */
  const so = site.socials || [];
  const mail = site.email ? `<a class="mail" href="#" data-u="${esc(site.email.split('@')[0])}" data-d="${esc(site.email.split('@')[1] || '')}">${esc(site.email.replace('@', ' [at] '))}</a>` : '<span></span>';
  document.getElementById('ft').innerHTML = `<div class="row">${mail}${so.slice(0, 3).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('')}</div><div class="wm"><span>${esc(first)}</span><span>${esc(rest.join(' '))}</span></div><div class="rule"></div>`;

  /* ---------- full-page drawer: a work, or About ---------- */
  const DT = document.getElementById('dt'), PN = DT.querySelector('.pn');
  const FMT = Object.fromEntries(formats.map(c => [c.id, c.name]));
  let dtOpen = false, ctx = null;
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const goLabel = w => /youtu/.test(w.url || '') ? 'Watch on YouTube' : /instagram\.com/.test(w.url || '') ? 'View on Instagram' : `Read on ${outletName(w) || host(w.url)}`;
  const bar = (left, nav) => `<div class="bar"><div class="nv"><b>${esc(left)}</b>${nav ? `<button data-nav="-1">← Previous</button><button data-nav="1">Next →</button>` : ''}</div><button class="cl" data-close>Close <b>×</b></button></div>`;
  const reveal = () => {
    if (!dtOpen) { dtOpen = true; DT.classList.add('on'); document.documentElement.style.overflow = 'hidden'; return; }
    const a = PN.querySelector('.art, .ab'); if (!a) return; a.style.transition = 'none'; a.style.opacity = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { a.style.transition = 'opacity .5s'; a.style.opacity = 1; }));
  };
  const showWork = (slug, k) => {
    const w = bySlug.get(slug); if (!w) return false;
    const g = (lists[k] && lists[k].list.some(x => x.slug === slug)) ? lists[k] : (DR.find(g => g.list.some(x => x.slug === slug)) || null);
    const list = g ? g.list : [w];
    ctx = { k: g?.k, list, i: list.findIndex(x => x.slug === slug) };
    const [h] = head(w);
    const media = yt(w) ? `<div class="vid"><img src="${esc(im(w, 1800))}" alt=""><button data-yt="${esc(yt(w))}" aria-label="Play"><span>▶</span></button></div>`
      : w.embed?.type === 'instagram' && !w.image ? embedHTML(w.embed).replace('class="ig"', 'class="ig"')
      : cover(w) ? `<img src="${esc(im(w, 1800))}" alt="">` : '';
    const fm = (w.categories || []).filter(c => FMT[c]).map(c => FMT[c]).join(', ');
    const more = g ? g.list.filter(x => x.slug !== slug).slice(0, 4) : [];
    PN.innerHTML = bar(g ? g.v : 'Work', list.length > 1) + `
      <div class="art"><div class="md">${media}</div>
        <div class="tx"><div class="k up">${esc(outletName(w))}${w.date ? ' · ' + dt(w.date) : ''}</div>
          <h2 ${w.lang === 'tr' ? 'lang="tr"' : ''}>${h}</h2>
          ${w.excerpt ? `<p class="lead">${esc(w.excerpt)}</p>` : ''}
          ${w.description ? `<p class="ds">${esc(w.description)}</p>` : ''}
          ${w.url ? `<a class="go" href="${esc(w.url)}" target="_blank" rel="noopener">${esc(goLabel(w))} <span>↗</span></a>` : ''}
          <dl>${w.role ? `<dt>Role</dt><dd>${esc(w.role)}</dd>` : ''}${w.section ? `<dt>Section</dt><dd lang="tr">${esc(w.section)}</dd>` : ''}${fm ? `<dt>Format</dt><dd>${esc(fm)}</dd>` : ''}</dl>
        </div></div>
      ${more.length ? `<div class="more"><h4>More in ${esc(g.v)}</h4><div class="rw">${more.map((x, c) => card(x, g.k, c)).join('')}</div></div>` : ''}`;
    PN.scrollTop = 0; reveal(); document.title = `${w.title} · ${site.name}`; return true;
  };
  const showAbout = () => {
    ctx = null;
    const p = site.portrait ? img(site.portrait, 1200) : 'assets/janset-hero.jpg';
    PN.innerHTML = bar('About', false) + `<div class="ab"><div><img src="${esc(p)}" alt="${esc(site.name)}"></div><div>
      <h2>${esc(site.name)}</h2>${(site.bio || []).map(x => `<p>${esc(x)}</p>`).join('')}
      <dl>${site.currently ? `<dt>Currently</dt><dd>${esc(site.currently)}</dd>` : ''}${site.languages ? `<dt>Languages</dt><dd>${esc(site.languages)}</dd>` : ''}
      ${site.email ? `<dt>Contact</dt><dd>${mail}</dd>` : ''}${so.length ? `<dt>Elsewhere</dt><dd>${so.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join('')}</dd>` : ''}</dl></div></div>`;
    PN.scrollTop = 0; reveal();
  };
  const HOME_TITLE = document.title;
  const closeDT = () => { if (!dtOpen) return; dtOpen = false; DT.classList.remove('on'); document.documentElement.style.overflow = ''; document.title = HOME_TITLE; setTimeout(() => { if (!dtOpen) PN.querySelectorAll('iframe').forEach(f => f.remove()); }, 800); };
  const fromURL = () => { const m = route().match(/^work\/(.+)$/); if (m) { if (!showWork(m[1], ctx?.k)) location.reload(); } else if (location.hash === '#about') showAbout(); else closeDT(); };
  const go = path => { history.pushState(null, '', BASE + path); fromURL(); };
  const shut = () => { if (history.state?.drawer) history.back(); else { history.pushState(null, '', BASE); closeDT(); } };
  addEventListener('popstate', fromURL);
  document.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    const c = e.target.closest('.card[data-s]');
    if (c) { e.preventDefault(); const dr = c.closest('.dr'); if (dr && !dr.classList.contains('open') && mq.matches) return; ctx = { k: c.dataset.k }; history.pushState({ drawer: 1 }, '', BASE + 'work/' + c.dataset.s); fromURL(); return; }
    if (e.target.closest('[data-about]')) { e.preventDefault(); history.pushState({ drawer: 1 }, '', BASE + '#about'); showAbout(); return; }
    if (e.target.closest('[data-close]') || e.target.classList.contains('veil')) { shut(); return; }
    const nv = e.target.closest('[data-nav]');
    if (nv && ctx) { const n = ctx.list[(ctx.i + +nv.dataset.nav + ctx.list.length) % ctx.list.length]; history.replaceState(history.state, '', BASE + 'work/' + n.slug); fromURL(); return; }
    const p = e.target.closest('[data-yt]');
    if (p) p.parentNode.insertAdjacentHTML('beforeend', `<iframe src="https://www.youtube-nocookie.com/embed/${esc(p.dataset.yt)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`);
  });
  addEventListener('keydown', e => {
    if (!dtOpen) return;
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
  const open = i => { if (i === cur) return; cur = i; drs.forEach((el, j) => { el.classList.toggle('open', j === i); el.classList.toggle('next', j === i + 1); }); layout(); };
  const read = () => {
    if (!mq.matches) return;
    const pos = Math.max(0, scrollY - sec.offsetTop) / (STEP * vh);
    const f = pos + 0.5, i = Math.min(N - 1, Math.floor(f));
    if (i !== cur && Math.abs(f - Math.round(f)) > 0.03) open(i);
  };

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
  document.querySelector('.hero nav a[href="#ft"]').addEventListener('click', e => { e.preventDefault(); goTo(document.getElementById('ft').offsetTop); });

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
