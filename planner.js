// =============================================================
// Planner data + small helpers for Home, Calendar, Monthly Goals,
// Notes and Vision Board. Load with defer after sync.js and shell.js.
//
// Each list is saved as "cos:<name>": an array of { id, u, ... }.
// u is the time of the last edit. Deleted items stay as { id, u, del }
// so two devices can be merged without losing or reviving anything.
// =============================================================
(function () {
  'use strict';
  const PREFIX = 'cos:';
  const DAY = 86400000;

  // ---------- storage ----------
  function raw(name) {
    try { const v = JSON.parse(localStorage.getItem(PREFIX + name)); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function write(name, items) {
    try {
      localStorage.setItem(PREFIX + name, JSON.stringify(items));
    } catch (e) { toast('This device is out of storage, so that was not saved.'); return; }
    window.dispatchEvent(new Event('planner-changed'));
  }
  function list(name) { return raw(name).filter(x => !x.del); }
  function find(name, id) { return list(name).find(x => x.id === id); }
  // Add or replace one or more items.
  function put(name, ...items) {
    const all = raw(name);
    items.forEach((item) => {
      const i = all.findIndex(x => x.id === item.id);
      const next = Object.assign({}, item, { u: Math.max(Date.now(), i < 0 ? 0 : all[i].u + 1) });
      if (i < 0) all.push(next); else all[i] = next;
    });
    write(name, all);
  }
  function remove(name, id) { put(name, { id, del: 1 }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // The newest edit of each item wins. Both devices reach the same answer.
  function merge(key, local, remote) {
    if (!Array.isArray(local)) return remote;
    if (!Array.isArray(remote)) return local;
    const byId = new Map(remote.map(x => [x.id, x]));
    const text = (x) => JSON.stringify(Object.keys(x).sort().map(k => [k, x[k]]));
    local.forEach((x) => {
      const r = byId.get(x.id);
      if (!r || x.u > r.u || (x.u === r.u && text(x) > text(r))) byId.set(x.id, x);
    });
    return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  }
  // Forget deletions after 90 days.
  function tidy() {
    ['tasks', 'events', 'goals', 'notes', 'vision', 'week', 'needs', 'exams', 'study', 'feeds', 'fitday', 'food', 'foodday'].forEach((name) => {
      const all = raw(name);
      const keep = all.filter(x => !(x.del && x.u < Date.now() - 90 * DAY));
      if (keep.length !== all.length) write(name, keep);
    });
  }

  // ---------- dates ----------
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const pad = (n) => String(n).padStart(2, '0');
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(k) { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2] || 1); }
  function today() { return key(new Date()); }
  function addDays(k, n) { const d = parse(k); d.setDate(d.getDate() + n); return key(d); }
  function weekStart(k) { return addDays(k, -((parse(k).getDay() + 6) % 7)); }   // Monday
  function short(k) { const d = parse(k); return MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate(); }
  function long(k) { const d = parse(k); return DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate(); }
  function dueLabel(k) {
    const t = today();
    return k === t ? 'Today' : k === addDays(t, 1) ? 'Tomorrow' : k === addDays(t, -1) ? 'Yesterday' : short(k);
  }
  function monthLast(month) { const d = parse(month + '-01'); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); }
  function nextMonth(month) { const d = parse(month + '-01'); return key(new Date(d.getFullYear(), d.getMonth() + 1, 1)).slice(0, 7); }
  const REPEATS = [['', 'Does not repeat'], ['daily', 'Every day'], ['weekdays', 'Every weekday'], ['weekly', 'Every week'], ['monthly', 'Every month']];
  // Does something that repeats from `start` land on day k?
  function repeatsOn(start, repeat, k) {
    if (k < start) return false;
    if (k === start) return true;
    const d = parse(k), s = parse(start);
    if (repeat === 'daily') return true;
    if (repeat === 'weekdays') return d.getDay() > 0 && d.getDay() < 6;
    if (repeat === 'weekly') return d.getDay() === s.getDay();
    if (repeat === 'monthly') return d.getDate() === Math.min(s.getDate(), monthLast(k.slice(0, 7)));
    return false;
  }

  // ---------- tasks ----------
  function nextDue(task) {
    let k = task.due > today() ? task.due : today();
    for (let i = 0; i < 400; i++) { k = addDays(k, 1); if (repeatsOn(task.start || task.due, task.repeat, k)) return k; }
    return k;
  }
  function finishTask(id) {
    const task = find('tasks', id);
    if (!task) return;
    if (task.repeat) {
      // Keep a ticked copy for today and move the repeating task on.
      const doneId = id + '@' + task.due;
      put('tasks',
        { id: doneId, name: task.name, due: task.due, pri: task.pri, repeat: '', done: true, doneOn: today(), from: id },
        Object.assign({}, task, { start: task.start || task.due, due: nextDue(task) }));
      toast('Done. Next one: ' + dueLabel(find('tasks', id).due), () => reopenTask(doneId));
    } else {
      put('tasks', Object.assign({}, task, { done: true, doneOn: today() }));
      toast('Checked off “' + task.name + '”', () => reopenTask(id));
    }
  }
  function reopenTask(id) {
    const task = find('tasks', id);
    if (!task) return;
    const parent = task.from && find('tasks', task.from);
    if (task.from) {
      if (parent) put('tasks', Object.assign({}, parent, { due: task.due }), { id, del: 1 });
      else put('tasks', Object.assign({}, task, { done: false, doneOn: '', from: '' }));
    } else put('tasks', Object.assign({}, task, { done: false, doneOn: '' }));
  }
  function editTask(task) {
    const isNew = !task.id;
    const f = {
      name: el('input', { class: 'field', value: task.name || '', required: true, maxLength: 200 }),
      due: el('input', { class: 'field', type: 'date', value: task.due || '', required: true }),
      pri: select([['1', 'High'], ['2', 'Normal'], ['3', 'Low']], String(task.pri || 2)),
      repeat: select(REPEATS, task.repeat || ''),
    };
    dialog(isNew ? 'New task' : 'Edit task', [
      row('Task', f.name),
      el('div', { class: 'form-2' }, row('Due', f.due), row('Priority', f.pri)),
      row('Repeat', f.repeat),
    ], {
      save() {
        const next = Object.assign({}, task, { id: task.id || uid(), name: f.name.value.trim(), due: f.due.value, pri: +f.pri.value, repeat: f.repeat.value });
        if (!next.name) return false;
        if (next.due !== task.due || next.repeat !== task.repeat) next.start = next.due;
        put('tasks', next);
      },
      remove: isNew ? null : () => { remove('tasks', task.id); toast('Task deleted', () => put('tasks', task)); },
    });
  }
  // Bring in the to-dos from the old home page. Each keeps a fixed id, so
  // running this again, or on another device, never adds a second copy.
  function importOldGoals() {
    const have = new Set(raw('tasks').map(t => t.id));
    const oldest = addDays(today(), -30);
    const found = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const m = /^goals:(\d{4}-\d{2}-\d{2})$/.exec(k || '');
      if (!m || m[1] < oldest) continue;
      let goals = null;
      try { goals = JSON.parse(localStorage.getItem(k)); } catch (e) {}
      (Array.isArray(goals) ? goals : []).forEach((g) => {
        const id = 'old:' + m[1] + ':' + (g && g.text);
        if (!g || !g.text || have.has(id)) return;
        have.add(id);
        // Old edit time: any change made in the planner is newer and wins.
        found.push({ id, u: 1, name: g.text, due: m[1], pri: g.queued ? 1 : 2, repeat: '', done: !!g.done, doneOn: g.done ? m[1] : '' });
      });
    }
    if (found.length) write('tasks', raw('tasks').concat(found));
  }

  // ---------- events ----------
  const CALENDARS = [
    { id: 'personal', name: 'Personal', dot: '#7F9A6B', bg: '#EBEBDF' },
    { id: 'appointments', name: 'Appointments', dot: '#B59A5B', bg: '#F1E8D6' },
    { id: 'household', name: 'Household', dot: '#8069A6', bg: '#E6DDEC' },
    { id: 'work', name: 'Work', dot: '#5D7FA8', bg: '#DFE6EE' },
    { id: 'workouts', name: 'Workouts', dot: '#C0586F', bg: '#F6DEE0' },
    // Filled in automatically, so not offered when adding an event.
    { id: 'exams', name: 'Study', dot: '#12818A', bg: '#D9ECEC', auto: true },
    { id: 'iphone', name: 'iPhone', dot: '#C7792B', bg: '#F8E5D2', auto: true },
  ];
  const calendar = (id) => CALENDARS.find(c => c.id === id) || CALENDARS[0];
  function eventsOn(k) {
    const exams = list('exams').filter(x => k >= x.date && k <= (x.end || x.date)).map((x) => {
      const timed = x.time && x.finish > x.time && !x.end;
      return { id: x.id, title: x.title, date: k, start: timed ? x.time : '', end: timed ? x.finish : '', cal: 'exams', ro: true };
    });
    const feed = window.calendarFeed ? window.calendarFeed.on(k) : [];
    return list('events').filter(e => repeatsOn(e.date, e.repeat, k)).concat(exams, feed, window.fitplan ? window.fitplan.on(k) : [])
      .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  }
  const minutes = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
  const clock = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  function time(t) {
    const h = +t.slice(0, 2), m = t.slice(3);
    return (h % 12 || 12) + (m === '00' ? '' : ':' + m) + (h < 12 ? ' AM' : ' PM');
  }
  function editEvent(ev) {
    if (ev.ro) { if (ev.id.startsWith('study:')) window.fitplan.editStudy(ev.date); else if (ev.cal === 'exams') location.href = 'study.html'; else if (ev.cal === 'workouts') location.href = 'gym.html'; else window.calendarFeed.details(ev); return; }
    const isNew = !ev.id;
    const f = {
      title: el('input', { class: 'field', value: ev.title || '', required: true, maxLength: 200 }),
      date: el('input', { class: 'field', type: 'date', value: ev.date || today(), required: true }),
      start: el('input', { class: 'field', type: 'time', value: ev.start || '' }),
      end: el('input', { class: 'field', type: 'time', value: ev.end || '' }),
      cal: select(CALENDARS.filter(c => !c.auto).map(c => [c.id, c.name]), ev.cal || 'personal'),
      repeat: select(REPEATS, ev.repeat || ''),
      notes: el('textarea', { class: 'field', rows: 2, value: ev.notes || '' }),
    };
    dialog(isNew ? 'New event' : 'Event', [
      row('Title', f.title),
      el('div', { class: 'form-2' }, row('Date', f.date), row('Calendar', f.cal), row('Starts (empty = all day)', f.start), row('Ends', f.end)),
      row('Repeat', f.repeat), row('Notes', f.notes),
      !isNew && ev.repeat ? el('p', { class: 'muted', text: 'Changes apply to every repeat of this event.' }) : null,
    ], {
      save() {
        const title = f.title.value.trim();
        if (!title) return false;
        const start = f.start.value;
        let end = f.end.value;
        if (start && (!end || end <= start)) end = clock(Math.min(minutes(start) + 60, 1439));
        put('events', Object.assign({}, ev, { id: ev.id || uid(), title, date: f.date.value, start, end: start ? end : '', cal: f.cal.value, repeat: f.repeat.value, notes: f.notes.value.trim() }));
      },
      remove: isNew ? null : () => { remove('events', ev.id); toast('Event deleted', () => put('events', ev)); },
    });
  }

  const CATEGORIES = [
    { id: 'body', name: 'Body', color: '#C23B57', icon: '<path d="M3 12h4l2-5 4 10 2-5h6"/>' },
    { id: 'money', name: 'Money', color: '#1F7A4D', icon: '<path d="M12 4v16M16 7.500c-1-1.300-7-2-7 1.300s7 2.200 7 5.700-6.500 3-8 1.200"/>' },
    { id: 'work', name: 'Work', color: '#3A6DBF', icon: '<rect x="4" y="8" width="16" height="11" rx="2"/><path d="M9 8V5h6v3M4 13h16"/>' },
    { id: 'professional', name: 'Professional', color: '#34427F', icon: '<circle cx="9" cy="9" r="3"/><path d="M3 19c0-3.500 2.500-5 6-5s6 1.500 6 5M16 6.500a3 3 0 0 1 0 5M18 14.500c2 .7 3 2.200 3 4.500"/>' },
    { id: 'reading', name: 'Reading', color: '#A87410', icon: '<path d="M12 6v14M12 6c-2-2-6-2-9-1v13c3-1 7-1 9 2 2-3 6-3 9-2V5c-3-1-7-1-9 1z"/>' },
    { id: 'learning', name: 'Learning', color: '#12818A', icon: '<path d="M2 9l10-5 10 5-10 5zM6 11.500V16c3 2.500 9 2.500 12 0v-4.500"/>' },
    { id: 'house', name: 'House', color: '#C15C22', icon: '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>' },
    { id: 'personal', name: 'Personal', color: '#8148A0', icon: '<path d="M12 20s-8-5-8-11a4.300 4.300 0 0 1 8-2 4.300 4.300 0 0 1 8 2c0 6-8 11-8 11z"/>' },
  ];

  // ---------- page building ----------
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;            // only for fixed strings in this code
      else if (k === 'style') n.style.cssText = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k in n && !k.startsWith('aria')) n[k] = v;
      else n.setAttribute(k, v);
    });
    n.append(...kids.flat().filter(x => x != null && x !== false));
    return n;
  }
  function select(options, value) {
    const s = el('select', { class: 'field' }, options.map(([v, label]) => el('option', { value: v, text: label })));
    s.value = value;
    return s;
  }
  function row(label, field) { return el('label', { class: 'form-row' }, label, field); }
  // A delete button that needs two taps.
  function confirmButton(label, onConfirm, cls) {
    const b = el('button', { type: 'button', class: cls || 'btn-2 danger', text: label });
    let armed = 0;
    b.addEventListener('click', () => {
      if (armed) { onConfirm(); return; }
      b.textContent = 'Tap again to delete';
      armed = setTimeout(() => { armed = 0; b.textContent = label; }, 3000);
    });
    return b;
  }
  function dialog(title, body, opts) {
    opts = opts || {};
    const d = el('dialog', { class: 'dlg' });
    const close = () => d.close();
    const form = el('form', { onsubmit: (e) => { e.preventDefault(); if (opts.save() !== false) close(); } },
      el('h2', { text: title }), body,
      el('div', { class: 'dlg-actions' },
        opts.remove && confirmButton('Delete', () => { opts.remove(); close(); }),
        el('button', { type: 'button', class: 'btn-2', text: opts.save ? 'Cancel' : 'Close', onclick: close }),
        opts.save && el('button', { type: 'submit', class: 'btn', text: opts.saveLabel || 'Save' })));
    d.append(form);
    d.addEventListener('close', () => { d.remove(); if (opts.onClose) opts.onClose(); });
    document.body.append(d);
    d.showModal();
    return d;
  }
  let toastTimer = 0;
  function toast(text, undo) {
    document.querySelectorAll('.toast-b').forEach(t => t.remove());
    clearTimeout(toastTimer);
    const t = el('div', { class: 'toast-b', role: 'status' }, el('span', { text }),
      undo && el('button', { type: 'button', text: 'Undo', onclick: () => { t.remove(); undo(); } }));
    document.body.append(t);
    toastTimer = setTimeout(() => t.remove(), 7000);
  }

  // ---------- vision board pictures ----------
  // New pictures wait on this device under "visionimg:<id>" until they are
  // uploaded to the private bucket. After that they load by signed link.
  const BUCKET = 'progress-photos';
  const links = {};
  const uploading = new Set();
  const cloud = () => (window.dashCloud && window.dashCloud.client) || null;
  let signedIn = false;
  function pictureSrc(item) {
    const local = localStorage.getItem('visionimg:' + item.id);
    if (local) return local;
    const l = links[item.path];
    return l && l.expires > Date.now() ? l.url : '';
  }
  async function loadPictures() {
    const paths = list('vision').filter(v => v.path && !pictureSrc(v)).map(v => v.path);
    if (!signedIn || !paths.length) return;
    try {
      const { data } = await cloud().storage.from(BUCKET).createSignedUrls(paths, 3600);
      (data || []).forEach(d => { if (d.signedUrl) links[d.path] = { url: d.signedUrl, expires: Date.now() + 3300000 }; });
      if ((data || []).some(d => d.signedUrl)) window.dispatchEvent(new Event('planner-changed'));
    } catch (e) {}
  }
  function uploadPictures() {
    if (!signedIn) return;
    list('vision').filter(v => v.kind === 'img' && !v.path && !uploading.has(v.id)).forEach(async (v) => {
      const local = localStorage.getItem('visionimg:' + v.id);
      if (!local) return;
      uploading.add(v.id);
      try {
        const blob = await (await fetch(local)).blob();
        const path = 'vision/' + v.id + '.jpg';
        const { error } = await cloud().storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
        if (!error) {
          links[path] = { url: URL.createObjectURL(blob), expires: Infinity };
          const now = find('vision', v.id);
          localStorage.removeItem('visionimg:' + v.id);
          if (now) put('vision', Object.assign({}, now, { path }));
          else cloud().storage.from(BUCKET).remove([path]);
        }
      } catch (e) {}
      uploading.delete(v.id);
    });
  }
  function removePicture(item) {
    remove('vision', item.id);
    localStorage.removeItem('visionimg:' + item.id);
    if (item.path && signedIn) cloud().storage.from(BUCKET).remove([item.path]).catch(() => {});
  }

  window.planner = {
    raw, list, find, put, remove, uid, merge,
    MONTHS, DAYS, key, parse, today, addDays, weekStart, short, long, dueLabel, monthLast, nextMonth,
    finishTask, reopenTask, editTask, importOldGoals,
    CALENDARS, calendar, eventsOn, editEvent, minutes, clock, time,
    CATEGORIES, el, select, row, confirmButton, dialog, toast,
    pictureSrc, loadPictures, uploadPictures, removePicture,
  };

  // ---------- start ----------
  tidy();
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof initCloudSync === 'function') {
      initCloudSync({
        appKey: 'planner',
        syncedPrefixes: [PREFIX],
        merge,
        onApplied: () => { window.dispatchEvent(new Event('planner-changed')); loadPictures(); },
      });
    }
    if (window.dashCloud) window.dashCloud.whenSignedIn(() => { signedIn = true; loadPictures(); uploadPictures(); });
  });
  // Another tab changed something.
  window.addEventListener('storage', (e) => { if (e.key && e.key.indexOf(PREFIX) === 0) window.dispatchEvent(new Event('planner-changed')); });
  // Redraw after midnight or when coming back to the app.
  let shown = today();
  const refresh = () => { if (today() !== shown) { shown = today(); window.dispatchEvent(new Event('planner-changed')); } };
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); loadPictures(); } });
})();
