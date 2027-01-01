(() => {
  const C = window.OSMANI, TX = window.OSMANI_TEXT, MENU = window.OSMANI_MENU, AL = window.OSMANI_ALLERGENS;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const live = Boolean(C.supabaseUrl && C.supabaseKey), LI = { no: 0, en: 1, fa: 2 }, LOC = { no: 'nb-NO', en: 'en-GB', fa: 'fa-IR-u-ca-gregory' };
  const saved = () => { try { return localStorage.getItem('osmani-lang'); } catch { return null; } };
  let lang = [new URLSearchParams(location.search).get('lang'), saved(), 'no'].find((x) => TX[x]), cat = 'persisk';
  const t = (k, v = {}) => TX[lang][k].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const num = (x) => { const s = typeof x === 'number' ? x.toLocaleString('nb-NO') : String(x); return lang === 'fa' ? s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(',', '٫') : lang === 'en' ? s.replace(',', '.').replace(/\s/g, ',').replace(/,\/,/g, ' / ') : s; };
  const PAGE = document.body.dataset.page;
  const kr = (x) => t('kr', { n: num(x) });

  $$('[data-order]').forEach((a) => { a.href = C.orderUrl; a.target = '_blank'; a.rel = 'noopener'; });
  $$('[data-tel]').forEach((a) => { a.href = 'tel:' + C.phone; });
  $$('[data-addr]').forEach((x) => { x.textContent = C.address; });
  $$('[data-maps]').forEach((x) => { x.target = '_blank'; x.rel = 'noopener'; x.href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(C.name + ', ' + C.address) + '&destination_place_id=' + C.googlePlaceId; });

  /* Tid i Sandvika, uansett hvor gjesten er */
  const pad = (n) => String(n).padStart(2, '0'), mins = (x) => { const [h, m] = x.split(':').map(Number); return h * 60 + m; }, clock = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  function now() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
  }
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const wd = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay(), hoursFor = (iso) => (iso in C.specialDays ? C.specialDays[iso] : C.hours[wd(iso)]);
  const longDay = (iso, l = lang) => new Intl.DateTimeFormat(LOC[l], { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
  const T0 = now();

  function drawHours() {
    const h = hoursFor(T0.day); let s = '';
    if (h && T0.min >= mins(h[0]) && T0.min < mins(h[1])) s = t('openNow', { t: num(h[1]) });
    else if (h && T0.min < mins(h[0])) s = t('opensToday', { t: num(h[0]) });
    else for (let i = 1; i < 14; i++) { const d = addDays(T0.day, i), x = hoursFor(d); if (x) { s = i === 1 ? t('opensTomorrow', { t: num(x[0]) }) : t('opensDay', { d: TX[lang].days[wd(d)], t: num(x[0]) }); break; } }
    $$('[data-open]').forEach((x) => { x.textContent = s; });
    if (!$('#hours')) return;
    $('#hours').replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map((d) => { const n = TX[lang].days[d], x = C.hours[d]; return el('tr', { className: d === wd(T0.day) ? 'now' : '' }, el('td', { textContent: n[0].toUpperCase() + n.slice(1) }), el('td', { textContent: x ? num(x.join('–')) : t('closed'), dir: 'ltr' })); }));
  }

  /* Meny */
  const tabs = $('#tabs'), panel = $('#panel'), dlg = $('#dish');
  const priceText = (d) => (d.p == null ? kr(d.d) : d.from ? `${t('from')} ${kr(parseInt(d.p, 10))}` : typeof d.p === 'string' ? `${t('from')} ${kr(parseInt(d.p, 10))}` : kr(d.p));
  function drawMenu(focus) {
    if (!tabs) return;
    tabs.replaceChildren(...MENU.map((c) => { const b = el('button', { type: 'button', id: 'tab-' + c.id, textContent: c.t[LI[lang]], tabIndex: c.id === cat ? 0 : -1, onclick: () => { cat = c.id; drawMenu(true); try { history.replaceState(null, '', '#' + c.id); } catch { /* forhåndsvisning */ } const y = $('#meny').getBoundingClientRect().top; if (y < 0) $('#meny').scrollIntoView(); } }); b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'panel'); b.setAttribute('aria-selected', c.id === cat); return b; }));
    const c = MENU.find((x) => x.id === cat), on = $('#tab-' + cat);
    if (focus) on.focus({ preventScroll: true });
    const a = on.getBoundingClientRect(), b = tabs.getBoundingClientRect(); tabs.scrollBy({ left: a.left + a.width / 2 - b.left - b.width / 2 });
    panel.setAttribute('aria-labelledby', 'tab-' + cat);
    panel.replaceChildren(...c.items.map((d) => el('li', {}, el('button', { type: 'button', onclick: () => openDish(d) }, el('img', { src: `assets/mini/${d.i}.webp`, alt: '', width: 640, height: 480, loading: 'lazy' }), el('b', { textContent: d[lang][0] }), el('span', { textContent: priceText(d) })))));
    $('#catNote').hidden = cat !== 'pizza'; $('#catNote').textContent = t('gf');
  }
  const fromHash = () => { const h = location.hash.slice(1); if (tabs && MENU.some((c) => c.id === h)) { cat = h; drawMenu(); $('#meny').scrollIntoView({ behavior: 'instant' }); } else if (h && document.getElementById(h)) document.getElementById(h).scrollIntoView({ behavior: 'instant' }); };
  if (location.hash) addEventListener('load', () => fromHash());
  addEventListener('hashchange', fromHash);
  tabs?.addEventListener('keydown', (e) => { let dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!dir) return; e.preventDefault(); if (lang === 'fa') dir = -dir; const i = MENU.findIndex((c) => c.id === cat); cat = MENU[(i + dir + MENU.length) % MENU.length].id; drawMenu(true); });
  let shown = null;
  function openDish(d) {
    shown = d; $('#d-img').src = `assets/mat/${d.i}.webp`; $('#d-img').alt = d[lang][0]; $('#d-ref').hidden = !d.r;
    $('#d-name').textContent = d[lang][0]; $('#d-text').textContent = d[lang][1]; $('#d-text').hidden = !d[lang][1];
    const dl = $('#d-price'); dl.replaceChildren(); const add = (k, v) => dl.append(el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })));
    if (d.p != null) add(t('takeaway'), typeof d.p === 'string' ? kr(d.p) : d.from ? `${t('from')} ${kr(d.p)}` : kr(d.p));
    if (d.d) add(t('dinein'), (d.from ? t('from') + ' ' : '') + kr(d.d));
    const a = $('#d-al'); a.hidden = !d.a; if (d.a) a.textContent = `${t('allergens')}: ${d.a.split(' ').map((k) => AL[k][LI[lang]]).join(lang === 'fa' ? '، ' : ', ')}`;
    $('#d-close').setAttribute('aria-label', t('close')); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }
  if (dlg) $('#d-close').onclick = () => dlg.close(); dlg?.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  /* SMS-boks brukt av begge skjemaene */
  function smsBox(box, form, head, summary, text) {
    const copy = el('button', { type: 'button', className: 'btn dark', textContent: t('copy'), onclick: async () => { try { await navigator.clipboard.writeText(text); copy.textContent = t('copied'); } catch { copy.textContent = t('copyFail'); } } });
    box.replaceChildren(el('h3', { textContent: head }), el('p', { textContent: summary }), el('p', { textContent: t('doneSmsP', { n: C.phoneText }) }), el('div', { className: 'acts' }, el('a', { className: 'btn fire', href: `sms:${C.phone}?&body=${encodeURIComponent(text)}`, textContent: t('openSms') }), copy));
    finish(box, form);
  }
  function finish(box, form) { box.append(el('button', { type: 'button', className: 'plainbtn', textContent: t('again'), onclick: () => { box.hidden = true; form.hidden = false; } })); form.hidden = true; box.hidden = false; box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest' }); }
  const failer = (err, form) => (msg, input) => { err.textContent = msg; err.hidden = false; $$('[aria-invalid]', form).forEach((i) => i.removeAttribute('aria-invalid')); if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } };

  /* Selskap */
  function drawParty() {
    if (!$('#pform')) return;
    const sel = $('#p-type'), old = sel.value;
    $('#packs').replaceChildren(...C.packages.map((p) => { const [n, d] = TX[lang].pk[p.id] || [p.id, '']; return el('article', {}, el('img', { src: `assets/mat/${p.img}.webp`, alt: '', loading: 'lazy', width: 840, height: 630 }), el('h3', { textContent: n }), el('p', { textContent: `${t('forEx')}: ${d}` }), el('p', { className: 'pr', textContent: p.price ? t('perPerson', { n: num(p.price) }) : t('askPrice') }), el('button', { type: 'button', className: 'btn line', textContent: t('choose'), onclick: () => { $('#pdone').hidden = true; $('#pform').hidden = false; sel.value = p.id; $('#pform').scrollIntoView({ block: 'center' }); $('#p-guests').focus({ preventScroll: true }); } })); }));
    sel.replaceChildren(...C.packages.map((p) => el('option', { value: p.id, textContent: (TX[lang].pk[p.id] || [p.id])[0] }))); if (old) sel.value = old;
  }
  if ($('#pform')) $('#p-date').min = T0.day;
  $('#pform')?.addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target, fail = failer($('#perr'), f); $('#perr').hidden = true;
    const g = +$('#p-guests').value, d = $('#p-date').value, note = $('#p-note').value.trim(), k = $('#p-type').selectedOptions[0].textContent;
    if (!(g >= 1)) return fail(t('needGuests'), $('#p-guests')); if (!d || d < T0.day) return fail(t('needDate'), $('#p-date'));
    smsBox($('#pdone'), f, t('partySmsH'), `${k}, ${t('gn', { n: num(g) })}, ${longDay(d)}`, t('pSms', { r: C.name, k, g, d: longDay(d) }) + (note ? t('smsNote', { b: note }) : ''));
  });

  /* Reservasjon */
  let drawBook = () => {};
  const book = () => {
  const form = $('#form'), day = $('#f-day'), fh = $('#f-h'), fm = $('#f-m'); let guests = 2;
  day.min = T0.day; day.max = addDays(T0.day, 90); day.value = T0.day;
  const last = (h) => mins(h[1]) - C.lastSeatingMinutes;
  { const h = hoursFor(T0.day); if (!h || T0.min + 30 > last(h)) day.value = addDays(T0.day, 1); }
  for (let m = 0; m < 60; m += C.minuteStep) fm.append(el('option', { value: pad(m), textContent: pad(m) }));
  function drawTimes(first) {
    const h = hoursFor(day.value || T0.day), keep = first ? C.defaultTime : `${fh.value || C.defaultTime.slice(0, 2)}:${fm.value}`;
    fh.replaceChildren(); $('#range').textContent = h ? num(`${h[0]}–${clock(last(h))}`) : t('eClosed'); $('#range').dir = h ? 'ltr' : '';
    if (h) for (let x = Math.ceil(mins(h[0]) / 60); x <= Math.floor(last(h) / 60); x++) fh.append(el('option', { value: pad(x), textContent: pad(x) }));
    let want = keep; if (h && first && day.value === T0.day && mins(keep) < T0.min + 30) want = clock(Math.ceil((T0.min + 30) / C.minuteStep) * C.minuteStep);
    if ($$('option', fh).some((o) => o.value === want.slice(0, 2))) fh.value = want.slice(0, 2); fm.value = want.slice(3) || '00';
  }
  day.addEventListener('change', () => drawTimes());
  const drawGuests = () => { $('#f-guests').textContent = num(guests); };
  $$('[data-step]').forEach((b) => b.addEventListener('click', () => { guests = Math.max(1, Math.min(C.maxGuests, guests + +b.dataset.step)); drawGuests(); }));
  const west = (s) => s.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const phoneOf = (s) => { let x = west(s).replace(/[\s().-]/g, ''); x = /^\d{8}$/.test(x) ? '+47' + x : x.replace(/^00/, '+'); return /^\+\d{8,15}$/.test(x) ? x : null; };
  const gText = (n) => (n === 1 ? t('g1') : t('gn', { n: num(n) }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const fail = failer($('#err'), form); $('#err').hidden = true;
    const n = now(), h = hoursFor(day.value), time = `${fh.value}:${fm.value}`, r = { name: $('#f-name').value.trim(), phone: phoneOf($('#f-phone').value), guests, day: day.value, time, note: $('#f-note').value.trim() };
    if (!r.day || r.day < n.day || r.day > day.max) return fail(t('eDay'), day); if (!h) return fail(t('eClosed'), day);
    if (!fh.value || mins(time) < mins(h[0]) || mins(time) > last(h)) return fail(t('eHours', { a: num(h[0]), b: num(clock(last(h))) }), fh);
    if (r.day === n.day && mins(time) < n.min + 15) return fail(t('ePast'), fh);
    if (r.name.length < 2) return fail(t('eName'), $('#f-name')); if (!r.phone) return fail(t('ePhone'), $('#f-phone'));
    const box = $('#done'), s = t('sum', { d: longDay(r.day), t: num(time), g: gText(guests) });
    if (!live) return smsBox(box, form, t('doneSmsH'), s, t('sms', { r: C.name, s, n: r.name, m: r.phone }) + (r.note ? t('smsNote', { b: r.note }) : ''));
    const b = $('#send'); b.disabled = true;
    try { const q = await fetch(C.supabaseUrl + '/rest/v1/reservations', { method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(r) }); if (!q.ok) throw new Error(await q.text()); }
    catch (x) { console.error(x); b.disabled = false; return fail(t('eSend', { n: C.phoneText })); }
    b.disabled = false; box.replaceChildren(el('h3', { textContent: t('doneLiveH') }), el('p', { textContent: s }), el('p', { textContent: t('doneLiveP', { m: r.phone }) })); finish(box, form);
  });
  drawBook = (first) => {
    $('#bookLead').textContent = t(live ? 'bookLive' : 'bookSms'); $('#privacy').textContent = t(live ? 'privLive' : 'privSms'); $('#send').textContent = t(live ? 'book' : 'makeSms'); $('#bigQ').textContent = t('big', { n: num(C.maxGuests) });
    fh.setAttribute('aria-label', t('hour')); fm.setAttribute('aria-label', t('minute')); $$('[data-step]').forEach((b) => b.setAttribute('aria-label', t(b.dataset.step > 0 ? 'more' : 'fewer')));
    $('#done').hidden = true; form.hidden = false; drawTimes(first); drawGuests();
  };
  };
  if ($('#form')) book();

  /* Anmeldelser */
  const place = 'https://search.google.com/local/reviews?placeid=' + C.googlePlaceId, write = 'https://search.google.com/local/writereview?placeid=' + C.googlePlaceId;
  const link = (href, textContent, className) => el('a', { href, textContent, className, target: '_blank', rel: 'noopener' }); let G = null;
  function stars(n) { const s = el('span', { className: 'stars' }); s.style.setProperty('--n', n / 5); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n} / 5`); return s; }
  function drawReviews() {
    if (!$('#reviews')) return;
    const sc = G ? G.rating : C.rating.score, n = G ? G.userRatingCount : C.rating.count;
    const score = el('div', { className: 'score' }, el('strong', { textContent: num(sc) }), el('div', {}, stars(sc), el('span', { textContent: t('revCount', { n: num(n) }) }), G ? '' : el('small', { textContent: t('revDate', { d: new Intl.DateTimeFormat(LOC[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(C.rating.date)) }) })));
    const q = el('div', { className: 'quotes' });
    if (G?.reviews) for (const r of G.reviews) q.append(el('blockquote', {}, stars(r.rating), el('p', { textContent: r.text?.text || '', dir: 'auto' }), el('footer', {}, link(r.authorAttribution?.uri || place, r.authorAttribution?.displayName || 'Google'), ' ' + (r.relativePublishTimeDescription || ''))));
    else for (const x of window.OSMANI_QUOTES) q.append(el('blockquote', { lang: 'en', dir: 'ltr' }, el('p', { textContent: `“${x}”` })));
    $('#reviews').replaceChildren(score, q, el('p', { className: 'fine', textContent: G ? '' : t('revNote') }), el('div', { className: 'acts' }, link(place, t('revAll'), 'btn fire'), link(write, t('revWrite'), 'btn line')));
  }
  if (C.googleApiKey && $('#reviews')) fetch(`https://places.googleapis.com/v1/places/${C.googlePlaceId}?languageCode=${lang}&fields=rating,userRatingCount,reviews&key=${C.googleApiKey}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => { G = d; drawReviews(); }).catch((e) => console.warn('Google', e));

  const ARTS = ['persisk-mat-sandvika.html', 'tyrkisk-mat-sandvika.html', 'persian-turkish-food-oslo.html', 'restoran-irani-oslo.html'], AL2 = ['no', 'no', 'en', 'fa'];
  /* Film: spilles bare når den er synlig, og kan stoppes */
  const films = $$('video[data-src]'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let stopped = calm;
  const pauseBtns = $$('.pause'), drawPause = () => pauseBtns.forEach((b) => { b.textContent = t(stopped ? 'play' : 'pause'); });
  const run = (v, on) => { if (!on || stopped) return v.pause(); if (!v.src) v.src = v.dataset.small && innerWidth / innerHeight < 0.85 ? v.dataset.small : v.dataset.src; v.play().catch(() => {}); };
  const seen = new Map(), eye = new IntersectionObserver((es) => es.forEach((e) => { seen.set(e.target, e.isIntersecting); run(e.target, e.isIntersecting); }));
  films.forEach((v) => { if (v.dataset.small && innerWidth / innerHeight < 0.85) v.poster = v.dataset.smallPoster; eye.observe(v); });
  pauseBtns.forEach((b) => { b.onclick = () => { stopped = !stopped; drawPause(); films.forEach((v) => run(v, seen.get(v))); }; });

  const bar = () => document.body.classList.toggle('scrolled', scrollY > 40); addEventListener('scroll', bar, { passive: true }); bar();

  /* Mobilmeny */
  const nav = $('#nav'), burger = $('#burger');
  const toggle = (on) => { nav.classList.toggle('on', on); burger.setAttribute('aria-expanded', on); };
  burger.onclick = () => toggle(!nav.classList.contains('on')); nav.addEventListener('click', (e) => { if (e.target.closest('a')) toggle(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('on')) { toggle(false); burger.focus(); } });

  const dish = (k) => MENU.flatMap((c) => c.items).find((x) => x.i === k);
  function apply(first) {
    const H = document.documentElement; H.lang = lang; H.dir = lang === 'fa' ? 'rtl' : 'ltr'; document.title = t({ meny: 'titleMenu', selskap: 'titleParty' }[PAGE] || 'title');
    $$('[data-t]').forEach((x) => { x.textContent = t(x.dataset.t); });
    $$('[data-gal]').forEach((x) => { x.textContent = TX[lang].gal[x.dataset.gal]; });
    $$('[data-name]').forEach((x) => { x.textContent = dish(x.dataset.name)[lang][0]; }); $$('[data-price]').forEach((x) => { const d = dish(x.dataset.price), p = kr(d.p); x.textContent = x.dataset.two ? t('forTwo', { p }) : p; });
    $$('a[data-in]').forEach((x) => { const [f, h] = x.dataset.in.split('#'); x.href = (f || './') + (lang === 'no' ? '' : '?lang=' + lang) + (h ? '#' + h : ''); });
    $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === lang)); $('.langs').setAttribute('aria-label', t('lang')); burger.setAttribute('aria-label', t('openMenu'));
    $$('[data-callnr]').forEach((x) => { x.textContent = t('callNr', { n: C.phoneText }); });
    $('#arts').replaceChildren(...ARTS.map((f, i) => el('li', {}, el('a', { href: f, textContent: TX[lang].arts[i], lang: AL2[i], dir: 'auto' }))));
    if ($('#pform')) { $('#pdone').hidden = true; $('#pform').hidden = false; }
    drawHours(); drawMenu(); drawParty(); drawBook(first); drawReviews(); drawPause(); if (dlg?.open && shown) openDish(shown);
  }
  $$('[data-lang]').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang; try { localStorage.setItem('osmani-lang', lang); } catch { /* privat modus */ } try { const u = new URL(location.href); lang === 'no' ? u.searchParams.delete('lang') : u.searchParams.set('lang', lang); history.replaceState(null, '', u); } catch { /* forhåndsvisning */ } apply(); }));
  apply(true); fromHash();
})();
