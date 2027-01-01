(() => {
  const C = window.OSMANI, $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const live = Boolean(C.supabaseUrl && C.supabaseKey);
  const T = {
    no: { title: 'Reservasjoner', out: 'Logg ut', other: 'فارسی', demo: 'Demo med oppdiktede gjester. Ingenting her er ekte, og endringer blir ikke lagret.', login: 'Logg inn', mail: 'E-post', pass: 'Passord', badlogin: 'E-post eller passord er feil.', today: 'I dag', next: 'Kommende', people: 'Gjester', search: 'Søk på navn eller nummer', guests: (n) => `${n} ${n === 1 ? 'gjest' : 'gjester'}`, sum: (r, g) => `${r} ${r === 1 ? 'reservasjon' : 'reservasjoner'}, ${g} gjester`, new: 'Ny', confirmed: 'Bekreftet', done: 'Ferdig', cancelled: 'Avlyst', confirm: 'Bekreft', finish: 'Ferdig', cancel: 'Avlys', undo: 'Angre', sms: 'Send SMS', call: 'Ring', empty: 'Ingen reservasjoner her.', visits: (n) => `${n} ${n === 1 ? 'reservasjon' : 'reservasjoner'}`, last: 'Siste:', neterr: 'Får ikke hentet reservasjoner. Sjekk nettet og last siden på nytt.', saveerr: 'Endringen ble ikke lagret. Prøv igjen.' },
    fa: { title: 'رزروها', out: 'خروج', other: 'Norsk', demo: 'نسخهٔ نمایشی با مهمان‌های ساختگی. هیچ‌کدام واقعی نیستند و تغییرها ذخیره نمی‌شوند.', login: 'ورود', mail: 'ایمیل', pass: 'رمز عبور', badlogin: 'ایمیل یا رمز عبور اشتباه است.', today: 'امروز', next: 'روزهای بعد', people: 'مهمان‌ها', search: 'جستجوی نام یا شماره', guests: (n) => `${n} نفر`, sum: (r, g) => `${r} رزرو، ${g} نفر`, new: 'جدید', confirmed: 'تأییدشده', done: 'انجام‌شده', cancelled: 'لغوشده', confirm: 'تأیید', finish: 'انجام شد', cancel: 'لغو', undo: 'برگرداندن', sms: 'پیامک', call: 'تماس', empty: 'اینجا رزروی نیست.', visits: (n) => `${n} رزرو`, last: 'آخرین:', neterr: 'رزروها بارگیری نشدند. اینترنت را بررسی کنید و صفحه را دوباره باز کنید.', saveerr: 'تغییر ذخیره نشد. دوباره امتحان کنید.' },
  };
  const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* privat modus */ } } };
  let lang = store.get('lang') || 'no', view = 'today', rows = [], problem = '', session = JSON.parse(store.get('session') || 'null');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Oslo' }).format(new Date());
  const add = (n) => { const d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dayName = (iso) => new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR-u-ca-gregory' : 'nb-NO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));

  /* Supabase */
  async function auth(kind, body) {
    const r = await fetch(`${C.supabaseUrl}/auth/v1/token?grant_type=${kind}`, { method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('auth'); const d = await r.json();
    session = { a: d.access_token, r: d.refresh_token }; store.set('session', JSON.stringify(session));
  }
  async function api(path, opt = {}, retry = true) {
    const r = await fetch(`${C.supabaseUrl}/rest/v1/${path}`, { ...opt, headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + session.a, 'Content-Type': 'application/json', ...opt.headers } });
    if (r.status === 401 && retry) { try { await auth('refresh_token', { refresh_token: session.r }); } catch { logout(); throw new Error('auth'); } return api(path, opt, false); }
    if (!r.ok) throw new Error(await r.text()); return r.status === 204 ? null : r.json();
  }
  async function load() {
    if (live) { try { rows = await api('reservations?select=*&order=day,time'); problem = ''; } catch { problem = 'neterr'; } }
    draw();
  }
  async function setStatus(r, status) {
    const old = r.status; r.status = status; draw();
    if (live) try { const d = await api('reservations?id=eq.' + r.id, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status }) }); if (!d.length) throw new Error('none'); problem = ''; } catch { r.status = old; problem = 'saveerr'; draw(); }
  }
  function logout() { session = null; rows = []; store.set('session', null); draw(); }

  const smsText = (r) => {
    const d = new Intl.DateTimeFormat('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(r.day + 'T12:00:00Z'));
    const when = `${d} klokken ${r.time.slice(0, 5)}`;
    if (r.status === 'confirmed') return `Hei ${r.name}! Bordet ditt hos Osmani Grill & Wine er bekreftet: ${when}, ${T.no.guests(r.guests)}. Velkommen!`;
    if (r.status === 'cancelled') return `Hei ${r.name}! Vi har dessverre ikke bord ${when}. Ring oss på ${C.phoneText}, så prøver vi å finne en annen tid.`;
    return `Hei ${r.name}! Dette er Osmani Grill & Wine om reservasjonen din ${when}. `;
  };
  const btn = (text, onclick, cls = 'darkline') => el('button', { type: 'button', className: 'btn ' + cls, textContent: text, onclick });
  const phone = (p) => { const a = el('a', { href: 'tel:' + p }); a.append(el('bdi', { textContent: p.replace(/^(\+47)(\d{3})(\d{2})(\d{3})$/, '$1 $2 $3 $4'), dir: 'ltr' })); return a; };

  function row(r) {
    const t = T[lang], n = el('div', { className: 'row' }); n.dataset.s = r.status;
    const who = el('div', { className: 'who' }, el('b', {}, el('bdi', { textContent: r.name })), ' ', el('span', { textContent: t.guests(r.guests) }), el('br'), phone(r.phone), ' ', el('span', { className: 'state', textContent: t[r.status] }));
    if (r.note) who.append(el('div', { className: 'note' }, el('bdi', { textContent: r.note })));
    const act = el('div', { className: 'do' });
    if (r.status === 'new') act.append(btn(t.confirm, () => setStatus(r, 'confirmed'), 'dark'), btn(t.cancel, () => setStatus(r, 'cancelled')));
    if (r.status === 'confirmed') act.append(btn(t.finish, () => setStatus(r, 'done'), 'dark'), btn(t.cancel, () => setStatus(r, 'cancelled')));
    if (r.status === 'done' || r.status === 'cancelled') act.append(btn(t.undo, () => setStatus(r, r.status === 'done' ? 'confirmed' : 'new')));
    act.append(el('a', { className: 'btn darkline', textContent: t.sms, href: `sms:${r.phone}?&body=${encodeURIComponent(smsText(r))}` }));
    n.append(el('div', { className: 'time', textContent: r.time.slice(0, 5) }), who, act); return n;
  }
  function draw() {
    const t = T[lang], html = document.documentElement; html.lang = lang; html.dir = lang === 'fa' ? 'rtl' : 'ltr';
    $$('[data-t]').forEach((x) => { x.textContent = t[x.dataset.t]; }); document.title = t.title + ' – Osmani';
    $('#lang').textContent = t.other; $('#q').placeholder = t.search; $('#q').setAttribute('aria-label', t.search);
    const inn = !live || session; $('#login').hidden = Boolean(inn); $('#app').hidden = !inn; $('#out').hidden = !(live && session); $('#demo').hidden = live;
    if (!inn) return;
    $$('[data-view]').forEach((b) => { b.textContent = t[b.dataset.view]; b.setAttribute('aria-pressed', b.dataset.view === view); });
    const q = $('#q').value.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    const hit = (r) => !q || r.name.toLowerCase().includes(q) || (qd && r.phone.includes(qd));
    const list = $('#list'); list.replaceChildren();
    if (view === 'people') {
      const by = new Map();
      for (const r of rows.filter(hit)) { const g = by.get(r.phone) || { ...r, n: 0 }; g.n++; if (r.day >= g.day) { g.day = r.day; g.name = r.name; } by.set(r.phone, g); }
      $('#sum').textContent = '';
      for (const g of [...by.values()].sort((a, b) => a.name.localeCompare(b.name, 'no'))) {
        const n = el('div', { className: 'row' }, el('div', { className: 'time', textContent: g.n }), el('div', { className: 'who' }, el('b', {}, el('bdi', { textContent: g.name })), el('br'), phone(g.phone), el('div', { className: 'note', textContent: `${t.last} ${dayName(g.day)}` })), el('div', { className: 'do' }, el('a', { className: 'btn dark', textContent: t.call, href: 'tel:' + g.phone }), el('a', { className: 'btn darkline', textContent: t.sms, href: 'sms:' + g.phone })));
        n.firstChild.title = t.visits(g.n); list.append(n);
      }
    } else {
      const L = rows.filter((r) => (view === 'today' ? r.day === today : r.day > today) && hit(r)).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
      const act = L.filter((r) => r.status !== 'cancelled'); $('#sum').textContent = t.sum(act.length, act.reduce((s, r) => s + r.guests, 0));
      let d = ''; for (const r of L) { if (r.day !== d) { d = r.day; list.append(el('h2', { textContent: dayName(d) })); } list.append(row(r)); }
    }
    if (!list.children.length) list.append(el('p', { textContent: t.empty }));
    if (problem) list.prepend(el('p', { className: 'error', textContent: t[problem] }));
  }

  $('#lang').onclick = () => { lang = lang === 'no' ? 'fa' : 'no'; store.set('lang', lang); draw(); };
  $('#out').onclick = logout; $('#q').oninput = draw;
  $$('[data-view]').forEach((b) => { b.onclick = () => { view = b.dataset.view; draw(); }; });
  $('#login').onsubmit = async (e) => { e.preventDefault(); $('#lerr').hidden = true; try { await auth('password', { email: $('#mail').value, password: $('#pass').value }); $('#pass').value = ''; load(); } catch { $('#lerr').textContent = T[lang].badlogin; $('#lerr').hidden = false; } };

  if (!live) {
    const S = [['Demo Nora', 1, 0, '17:00', 4, 'confirmed', 'Barnestol'], ['Demo Reza', 2, 0, '18:30', 2, 'new', ''], ['Demo Ingrid', 3, 0, '19:00', 6, 'new', 'Bursdag, én gjest med nøtteallergi'], ['Demo Emre', 4, 0, '20:00', 3, 'cancelled', ''], ['Demo Reza', 2, 1, '19:30', 5, 'new', ''], ['Demo Kari', 5, 2, '18:00', 2, 'confirmed', '']];
    rows = S.map(([name, p, d, time, guests, status, note], id) => ({ id, name, phone: '+470000000' + p, day: add(d), time, guests, status, note }));
  }
  draw(); if (live && session) load(); if (live) setInterval(() => { if (session && !document.hidden) load(); }, 30000);
})();
