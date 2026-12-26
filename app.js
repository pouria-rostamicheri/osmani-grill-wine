(() => {
  const C = window.OSMANI, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const live = Boolean(C.supabaseUrl && C.supabaseKey);

  $$('[data-order]').forEach((a) => { a.href = C.orderUrl; a.target = '_blank'; a.rel = 'noopener'; });
  $$('[data-tel]').forEach((a) => { a.href = 'tel:' + C.phone; });
  $$('[data-phone]').forEach((a) => { a.textContent = C.phoneText; });
  $('#addr').textContent = C.address;
  $('#maps').href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(C.name + ', ' + C.address) + '&destination_place_id=' + C.googlePlaceId;

  /* Tid i Sandvika, uansett hvor gjesten er */
  const pad = (n) => String(n).padStart(2, '0');
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const clock = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  function now() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
  }
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
  const hoursFor = (iso) => (iso in C.specialDays ? C.specialDays[iso] : C.hours[weekday(iso)]);
  const names = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
  const longDay = (iso) => new Intl.DateTimeFormat('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));

  const t = now(), today = hoursFor(t.day);
  (() => {
    let s;
    if (today && t.min >= mins(today[0]) && t.min < mins(today[1])) s = `Åpent nå, til ${today[1]}`;
    else if (today && t.min < mins(today[0])) s = `Åpner i dag klokken ${today[0]}`;
    else { let i = 1; while (i < 14 && !hoursFor(addDays(t.day, i))) i++; const d = addDays(t.day, i), h = hoursFor(d); s = h ? `Åpner ${i === 1 ? 'i morgen' : names[weekday(d)]} klokken ${h[0]}` : ''; }
    $('#open').textContent = s;
  })();
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const h = C.hours[d], n = names[d];
    $('#hours').append(el('tr', { className: d === weekday(t.day) ? 'now' : '' }, el('td', { textContent: n[0].toUpperCase() + n.slice(1) }), el('td', { textContent: h ? h.join('–') : 'Stengt' })));
  }

  /* Tekstene i 3D-fortellingen */
  const story = $('.story'), beats = $$('.beat');
  const onScroll = () => {
    const r = story.getBoundingClientRect(), p = Math.max(0, Math.min(2, (-r.top / (r.height - innerHeight)) * 2));
    const i = p < 0.35 ? 0 : p > 0.65 && p < 1.35 ? 1 : p > 1.65 ? 2 : -1;
    beats.forEach((b, k) => b.classList.toggle('on', k === i));
  };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();

  /* Meny */
  const tabs = $('#tabs'), panel = $('#panel');
  function show(id, focus) {
    const c = window.OSMANI_MENU.find((x) => x.id === id) || window.OSMANI_MENU[0];
    $$('button', tabs).forEach((b) => { const on = b.dataset.id === c.id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on) { tabs.scrollTo({ left: b.offsetLeft - 60, behavior: 'smooth' }); if (focus) b.focus(); } });
    const head = el('div', { className: 'phead' }, el('h3', { textContent: c.title }));
    if (c.image) head.append(el('img', { src: c.image[0], alt: c.image[1], loading: 'lazy' }));
    if (c.note) head.append(el('p', { textContent: c.note }));
    const ul = el('ul', { className: 'dishes' });
    for (const [n, d, kr] of c.items) { const li = el('li', {}, el('b', { textContent: n }), el('span', { className: 'kr', textContent: kr })); if (d) li.append(el('span', { className: 'd', textContent: d })); ul.append(li); }
    const go = el('a', { className: 'btn dark', href: C.orderUrl, target: '_blank', rel: 'noopener', textContent: 'Bestill mat' });
    panel.replaceChildren(head, ul, go, el('p', { innerHTML: '&nbsp;' }));
    panel.setAttribute('aria-labelledby', 'tab-' + c.id);
  }
  window.OSMANI_MENU.forEach((c) => { const b = el('button', { type: 'button', id: 'tab-' + c.id, textContent: c.name, onclick: () => show(c.id) }); b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'panel'); b.dataset.id = c.id; tabs.append(b); });
  tabs.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!dir) return; e.preventDefault();
    const L = window.OSMANI_MENU, i = L.findIndex((c) => 'tab-' + c.id === document.activeElement.id); show(L[(i + dir + L.length) % L.length].id, true);
  });
  show('persisk');
  $$('[data-cat]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); show(a.dataset.cat); $('#meny').scrollIntoView(); }));
  for (const [k, v] of window.OSMANI_ALLERGENS) $('#allergens').append(el('dt', { textContent: k }), el('dd', { textContent: v }));

  /* Reservasjon */
  const form = $('#form'), day = $('#f-day'), slots = $('#slots'), err = $('#err');
  let guests = 2;
  $('#bookLead').textContent = live ? 'Velg dag og tid, så ringer eller skriver vi for å bekrefte bordet.' : 'Velg dag og tid, så gjør vi klar en SMS til restauranten. Bordet er ditt når vi har svart.';
  $('#privacy').textContent = live ? 'Vi bruker navnet og nummeret bare til reservasjonen, og sletter dem 90 dager etter besøket.' : 'Nettsiden lagrer ingenting. Opplysningene går bare i SMS-en du sender selv.';
  if (!live) $('button[type=submit]', form).textContent = 'Lag SMS';
  day.min = t.day; day.max = addDays(t.day, 90);
  function drawSlots() {
    const n = now(), h = day.value && hoursFor(day.value), list = [];
    if (h && day.value >= n.day && day.value <= day.max) for (let m = mins(h[0]); m <= mins(h[1]) - C.lastSeatingMinutes; m += 30) if (day.value > n.day || m >= n.min + 30) list.push(clock(m));
    const old = slots.querySelector(':checked')?.value;
    slots.replaceChildren(...(list.length ? list.map((x) => { const i = el('input', { type: 'radio', name: 'time', value: x, checked: x === old }); return el('label', {}, i, el('span', { textContent: x })); }) : [el('p', { textContent: day.value ? 'Ingen ledige tider denne dagen. Velg en annen dag.' : 'Velg en dag først.' })]));
    return list.length;
  }
  day.value = t.day; if (!drawSlots()) { day.value = addDays(t.day, 1); drawSlots(); }
  day.addEventListener('change', drawSlots);
  $$('[data-step]').forEach((b) => b.addEventListener('click', () => { guests = Math.max(1, Math.min(C.maxGuests, guests + +b.dataset.step)); $('#f-guests').textContent = guests; }));

  const phoneOf = (s) => { let x = s.replace(/[\s().-]/g, ''); x = /^\d{8}$/.test(x) ? '+47' + x : x.replace(/^00/, '+'); return /^\+\d{8,15}$/.test(x) ? x : null; };
  const fail = (msg, input) => { err.textContent = msg; err.hidden = false; $$('input', form).forEach((i) => i.removeAttribute('aria-invalid')); if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } };

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); err.hidden = true;
    const time = slots.querySelector(':checked')?.value, nameI = $('#f-name'), phoneI = $('#f-phone');
    const r = { name: nameI.value.trim(), phone: phoneOf(phoneI.value), guests, day: day.value, time, note: $('#f-note').value.trim() };
    if (!time) return fail('Velg et klokkeslett.');
    if (r.name.length < 2) return fail('Skriv navnet ditt.', nameI);
    if (!r.phone) return fail('Skriv et gyldig mobilnummer, for eksempel åtte sifre.', phoneI);
    const done = $('#done'), summary = `${longDay(r.day)} klokken ${r.time}, ${r.guests} ${r.guests === 1 ? 'gjest' : 'gjester'}`;
    if (live) {
      const btn = $('button[type=submit]', form); btn.disabled = true;
      try {
        const res = await fetch(C.supabaseUrl + '/rest/v1/reservations', { method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(r) });
        if (!res.ok) throw new Error(await res.text());
      } catch (x) { console.error(x); btn.disabled = false; return fail(`Reservasjonen ble ikke sendt. Prøv igjen, eller ring ${C.phoneText}.`); }
      btn.disabled = false;
      done.replaceChildren(el('h3', { textContent: 'Vi har fått ønsket ditt' }), el('p', { textContent: summary + '.' }), el('p', { textContent: `Vi tar kontakt på ${r.phone} for å bekrefte. Bordet er ditt når du har fått svar.` }));
    } else {
      const text = `Hei! Jeg vil gjerne reservere bord hos ${C.name}.\n${summary}\nNavn: ${r.name}\nMobil: ${r.phone}` + (r.note ? `\nBeskjed: ${r.note}` : '');
      const url = `sms:${C.phone}?&body=${encodeURIComponent(text)}`;
      const copy = el('button', { type: 'button', className: 'btn darkline', textContent: 'Kopier teksten', onclick: async () => { try { await navigator.clipboard.writeText(text); copy.textContent = 'Kopiert'; } catch { copy.textContent = 'Kunne ikke kopiere'; } } });
      done.replaceChildren(el('h3', { textContent: 'Send meldingen for å reservere' }), el('p', { textContent: summary + '.' }), el('p', { textContent: `Trykk på knappen og send SMS-en. Er du på en datamaskin, kan du kopiere teksten eller ringe ${C.phoneText}.` }), el('div', { className: 'acts' }, el('a', { className: 'btn fire', href: url, textContent: 'Åpne SMS' }), copy));
    }
    done.append(el('button', { type: 'button', className: 'btn darkline', textContent: 'Endre eller lag ny', onclick: () => { done.hidden = true; form.hidden = false; } }));
    form.hidden = true; done.hidden = false; done.focus({ preventScroll: true });
  });

  /* Anmeldelser */
  const box = $('#reviews'), place = 'https://search.google.com/local/reviews?placeid=' + C.googlePlaceId, write = 'https://search.google.com/local/writereview?placeid=' + C.googlePlaceId;
  const link = (href, textContent, className) => el('a', { href, textContent, className, target: '_blank', rel: 'noopener' });
  const stars = (n) => { const s = el('span', { className: 'stars', textContent: '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n)) }); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n} av 5 stjerner`); return s; };
  const actions = () => el('div', { className: 'acts' }, link(place, 'Les anmeldelsene på Google', 'btn dark'), link(write, 'Skriv en anmeldelse', 'btn darkline'));
  function plain() {
    const show = el('button', { type: 'button', className: 'btn darkline', textContent: 'Vis Google-kortet her', onclick: () => {
      show.replaceWith(el('iframe', { title: 'Osmani Grill & Wine på Google Maps', loading: 'lazy', referrerPolicy: 'no-referrer-when-downgrade', src: 'https://www.google.com/maps?q=' + encodeURIComponent(C.name + ', ' + C.address) + '&hl=no&output=embed' })); } });
    box.replaceChildren(el('p', { textContent: 'Gjestene våre skriver på Google. Der ser du alle anmeldelsene, også de kritiske.' }), actions(), el('div', {}, show));
  }
  async function google() {
    const res = await fetch(`https://places.googleapis.com/v1/places/${C.googlePlaceId}?languageCode=no&fields=rating,userRatingCount,reviews,googleMapsUri&key=${C.googleApiKey}`);
    if (!res.ok) throw new Error('Google svarte ' + res.status);
    const d = await res.json(), q = el('div', { className: 'quotes' });
    for (const r of d.reviews || []) {
      const a = r.authorAttribution || {}, h = el('header'); if (a.photoUri) h.append(el('img', { src: a.photoUri, alt: '', referrerPolicy: 'no-referrer' }));
      h.append(el('div', {}, link(a.uri || place, a.displayName || 'Google-bruker'), el('div', {}, stars(r.rating), ' ' + (r.relativePublishTimeDescription || ''))));
      q.append(el('article', {}, h, el('p', { textContent: r.text?.text || '' })));
    }
    box.replaceChildren(el('div', { className: 'score' }, el('strong', { textContent: d.rating.toLocaleString('nb-NO') }), stars(d.rating), el('span', { textContent: `${d.userRatingCount} anmeldelser på Google` })), q, actions());
  }
  plain();
  if (C.googleApiKey) google().catch((e) => { console.warn(e); });
})();
