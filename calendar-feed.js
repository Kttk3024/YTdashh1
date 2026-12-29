// =============================================================
// Shows iPhone (or Google/Outlook) events on Home and Calendar.
// Load with defer after planner.js. Read-only: nothing is sent back.
// The links are saved privately as "cos:feeds". The events themselves
// are only kept on this device, under "calfeed".
// =============================================================
(function () {
  'use strict';
  const P = window.planner, el = P.el, CACHE = 'calfeed';
  let saved = {}, byDay = null, busy = false, tries = 0, signedIn = false;
  try { saved = JSON.parse(localStorage.getItem(CACHE)) || {}; } catch (e) {}
  const feeds = () => P.list('feeds');
  const changed = () => window.dispatchEvent(new Event('planner-changed'));

  // Split each event into the days it covers, in this device's time zone.
  function build() {
    byDay = {};
    const live = new Set(feeds().map(f => f.id));
    const add = (k, e, start, end) => (byDay[k] = byDay[k] || []).push({ id: e.id, title: e.title, location: e.location, date: k, start, end, cal: 'iphone', repeat: '', ro: true });
    (saved.feeds || []).filter(f => live.has(f.id)).forEach(f => (f.events || []).forEach((e) => {
      if (e.allDay) {
        let k = e.start, n = 0;
        do { add(k, e, '', ''); k = P.addDays(k, 1); } while (k < e.end && ++n < 400);
        return;
      }
      const s = new Date(e.start), f2 = new Date(e.end);
      const t = (d) => P.clock(d.getHours() * 60 + d.getMinutes());
      const first = P.key(s), last = P.key(f2);
      for (let k = first, n = 0; k <= last && n < 400; k = P.addDays(k, 1), n++) {
        if (k === last && k !== first && t(f2) === '00:00') break;   // ends at midnight
        const from = k === first ? t(s) : '00:00', to = k === last ? t(f2) : '23:59';
        if (from === '00:00' && to === '23:59') add(k, e, '', ''); else add(k, e, from, to);
      }
    }));
  }
  function on(k) { if (!byDay) build(); return byDay[k] || []; }

  async function refresh(force) {
    if (!signedIn || busy || !feeds().length) return;
    if (!force && saved.at && Date.now() - saved.at < 10 * 60000) return;
    busy = true;
    try {
      const { data } = await window.dashCloud.client.auth.getSession();
      const res = await fetch('/api/calendar', { headers: { Authorization: 'Bearer ' + data.session.access_token } });
      if (!res.ok) throw new Error('failed');
      const got = (await res.json()).feeds;
      // A new link can take a moment to reach the database.
      const waiting = feeds().some(f => !got.some(g => g.id === f.id));
      if (waiting && tries++ < 5) setTimeout(() => refresh(true), 2000); else tries = 0;
      // If a calendar fails this time, keep showing its last known events.
      saved = { at: Date.now(), feeds: got.map(g => (g.error ? { ...((saved.feeds || []).find(o => o.id === g.id) || { id: g.id }), error: g.error } : g)) };
      try { localStorage.setItem(CACHE, JSON.stringify(saved)); } catch (e) {}
      saved.failed = false;
    } catch (e) { saved.failed = true; }
    busy = false; byDay = null;
    changed();
  }

  function status(f) {
    const got = (saved.feeds || []).find(x => x.id === f.id);
    if (!signedIn) return 'Sign in to load these events';
    if (got && got.error) return got.error;
    if (saved.failed) return 'Could not update just now. It will try again.';
    if (!got) return 'Loading…';
    return got.events.length + ' events, updated ' + new Date(saved.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  function manage() {
    const box = el('div');
    const link = el('input', { class: 'field', type: 'text', inputMode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: 'webcal://… or https://…' });
    const name = el('input', { class: 'field', maxLength: 40, placeholder: 'iPhone' });
    const error = el('p', { class: 'auth-error', role: 'alert' });
    const draw = () => box.replaceChildren(...feeds().map(f => el('div', { class: 'row-b' }, el('div', { class: 'row-t' }, f.name, el('small', { class: 'muted', style: 'display:block', text: status(f) })),
      P.confirmButton('Remove', () => { P.remove('feeds', f.id); byDay = null; changed(); }, 'link-b'))));
    draw();
    const d = P.dialog('iPhone calendar', [
      el('p', { class: 'muted', text: 'Paste your calendar link. Events show here but can only be changed on your iPhone. The link is saved in your private account.' }),
      box, el('div', { style: 'margin-top:14px' }, P.row('Calendar link', link), P.row('Name', name)), error,
    ], {
      saveLabel: 'Add calendar',
      save() {
        error.textContent = '';
        let u = null;
        try { u = new URL(link.value.trim().replace(/^webcals?:/i, 'https:')); } catch (e) {}
        if (!u || u.protocol !== 'https:' || !/(^|\.)icloud\.com$|^calendar\.google\.com$|^outlook\.(live|office365|office)\.com$/.test(u.hostname)) { error.textContent = 'That doesn’t look like a calendar link from iCloud, Google or Outlook.'; return false; }
        if (!signedIn) { error.textContent = 'Sign in first, then add your calendar.'; return false; }
        if (feeds().some(f => f.url === u.href)) { error.textContent = 'You have already added that calendar.'; return false; }
        P.put('feeds', { id: P.uid(), url: u.href, name: name.value.trim() || 'iPhone' });
        link.value = name.value = ''; tries = 0;
        draw();
        setTimeout(() => refresh(true), 1200);
        return false;                                  // stay open to show the result
      },
    });
    window.addEventListener('planner-changed', draw);
    d.addEventListener('close', () => window.removeEventListener('planner-changed', draw));
  }
  function details(e) {
    P.dialog(e.title, [
      el('p', { text: P.long(e.date) + (e.start ? ', ' + P.time(e.start) + ' to ' + P.time(e.end) : ', all day') }),
      e.location && el('p', { text: e.location }),
      el('p', { class: 'muted', text: 'From your iPhone calendar. Change it on your iPhone.' }),
    ]);
  }
  window.calendarFeed = { on, manage, details, refresh, count: () => feeds().length };

  let known = feeds().map(f => f.id).join();
  window.addEventListener('planner-changed', () => {
    const now = feeds().map(f => f.id).join();
    if (now !== known) { known = now; byDay = null; setTimeout(() => refresh(true), 1500); }
  });
  document.addEventListener('DOMContentLoaded', () => {
    if (window.dashCloud) window.dashCloud.whenSignedIn(() => { signedIn = true; setTimeout(refresh, 800); });
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(refresh, 5 * 60000);
})();
