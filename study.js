// =============================================================
// Exams, study tasks and updates from the LPC professor.
// Load with defer after planner.js. Used by Study and Home.
//
// cos:exams  { id, title, date, end, time, finish, note }
// cos:study  { id, name, due ('' = no day yet), exam, mins, note, done, doneOn }
// Study tasks never appear in the ordinary task list.
// =============================================================
(function () {
  'use strict';
  const P = window.planner, el = P.el;
  const days = (k) => Math.round((P.parse(k) - P.parse(P.today())) / 86400000);
  const exams = () => P.list('exams').sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = () => exams().filter(e => (e.end || e.date) >= P.today());
  const byDay = (a, b) => (a.due || '9').localeCompare(b.due || '9') || (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name);
  const open = () => P.list('study').filter(t => !t.done).sort(byDay);
  const length = (m) => (m >= 60 ? Math.floor(m / 60) + ' h' : '') + (m % 60 ? (m >= 60 ? ' ' : '') + m % 60 + ' min' : '');
  const when = (e) => P.long(e.date) + (e.end && e.end !== e.date ? ' to ' + P.long(e.end) : '') + (e.time ? ', ' + P.time(e.time) + (e.finish ? ' to ' + P.time(e.finish) : '') : '');

  function toggle(t) {
    P.put('study', { ...t, done: !t.done, doneOn: t.done ? '' : P.today() });
    if (!t.done) P.toast('Checked off “' + t.name + '”', () => P.put('study', t));
  }
  function editTask(t) {
    const f = {
      name: el('input', { class: 'field', value: t.name || '', required: true, maxLength: 200 }),
      due: el('input', { class: 'field', type: 'date', value: t.due || '' }),
      mins: el('input', { class: 'field', type: 'number', min: 0, max: 1440, value: t.mins || '' }),
      exam: P.select([['', 'General']].concat(exams().map(e => [e.id, e.title])), t.exam || ''),
      note: el('textarea', { class: 'field', rows: 3, value: t.note || '' }),
    };
    P.dialog(t.id ? 'Study task' : 'New study task', [P.row('What to do', f.name),
      el('div', { class: 'form-2' }, P.row('Day (optional)', f.due), P.row('Minutes (optional)', f.mins)), P.row('For', f.exam), P.row('Notes', f.note)], {
      save() {
        const name = f.name.value.trim();
        if (!name) return false;
        P.put('study', { done: false, ...t, id: t.id || P.uid(), name, due: f.due.value, mins: +f.mins.value || 0, exam: f.exam.value, note: f.note.value.trim() });
      },
      remove: t.id ? () => { P.remove('study', t.id); P.toast('Study task deleted', () => P.put('study', t)); } : null,
    });
  }
  function editExam(e) {
    const f = {
      title: el('input', { class: 'field', value: e.title || '', required: true, maxLength: 160 }),
      date: el('input', { class: 'field', type: 'date', value: e.date || '', required: true }),
      end: el('input', { class: 'field', type: 'date', value: e.end || '' }),
      time: el('input', { class: 'field', type: 'time', value: e.time || '' }),
      finish: el('input', { class: 'field', type: 'time', value: e.finish || '' }),
      note: el('textarea', { class: 'field', rows: 2, value: e.note || '' }),
    };
    P.dialog(e.id ? 'Exam' : 'New exam or deadline', [P.row('Name', f.title),
      el('div', { class: 'form-2' }, P.row('Date', f.date), P.row('Last day, if longer', f.end), P.row('Starts', f.time), P.row('Finishes', f.finish)), P.row('Notes', f.note)], {
      save() {
        const title = f.title.value.trim();
        if (!title || !f.date.value) return false;
        P.put('exams', { ...e, id: e.id || P.uid(), title, date: f.date.value, end: f.end.value > f.date.value ? f.end.value : '', time: f.time.value, finish: f.finish.value, note: f.note.value.trim() });
      },
      remove: e.id ? () => { P.remove('exams', e.id); P.toast('Exam deleted', () => P.put('exams', e)); } : null,
    });
  }

  function taskRow(t) {
    const exam = P.find('exams', t.exam), late = !t.done && t.due && t.due < P.today();
    const meta = t.done ? '' : !t.due ? 'Pick a day' : late ? 'Planned for ' + P.short(t.due) : P.dueLabel(t.due);
    return el('div', { class: 'row-b' + (t.done ? ' is-done' : '') },
      el('input', { type: 'checkbox', class: 'check', checked: t.done, 'aria-label': 'Done: ' + t.name, onchange: () => toggle(t) }),
      el('button', { type: 'button', class: 'row-t', onclick: () => editTask(t) }, t.name,
        el('span', { class: 'ev-sub', text: [exam && exam.title, t.mins && length(t.mins)].filter(Boolean).join(', ') })),
      meta && el('span', { class: 'row-m' + (t.due === P.today() ? ' hot' : ''), text: meta }));
  }
  function countdown(e) {
    const n = Math.max(0, days(e.date));
    return el('button', { type: 'button', class: 'count-b', onclick: () => editExam(e) },
      el('b', { text: n || (days(e.date) < 0 ? 'Now' : 'Today') }), n > 0 && el('span', { text: n === 1 ? 'day to go' : 'days to go' }),
      el('strong', { text: e.title }), el('small', { text: when(e) }), !e.time && el('small', { class: 'hot', text: 'Start time not set' }));
  }

  // ---------- updates from the professor ----------
  const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && P.key(P.parse(v)) === v;
  const day = (v) => (isDay(v) ? v : '');
  const clock = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
  const words = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const slug = (v) => words(v, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // Turns pasted text into clean items, or throws a message to show.
  function read(text) {
    let raw;
    try { raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch (e) { throw new Error('I couldn’t read that. Copy the whole block your professor gave you, including the { and }.'); }
    const arr = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
    const out = {
      exams: arr(raw.exams).map(x => ({ id: slug(x.id || x.title), title: words(x.title, 160), date: day(x.date), end: day(x.end), time: clock(x.time), finish: clock(x.finish), note: words(x.note, 1000) })).filter(x => x.id && x.title && x.date),
      study: arr(raw.tasks).map((x, i) => ({ id: slug(x.id || x.name), name: words(x.name, 200), due: day(x.date), exam: slug(x.exam), mins: Math.min(1440, Math.max(0, Math.round(+x.minutes) || 0)), note: words(x.note, 1000), order: i, done: x.done === true })).filter(x => x.id && x.name),
      goals: arr(raw.goals).map(x => ({ id: slug(x.id || x.month + ' ' + x.name), month: /^\d{4}-(0[1-9]|1[0-2])$/.test(x.month) ? x.month : '', name: words(x.name, 160), cat: P.CATEGORIES.some(c => c.id === x.category) ? x.category : 'learning', status: 'open' })).filter(x => x.id && x.name && x.month),
    };
    if (!out.exams.length && !out.study.length && !out.goals.length) throw new Error('There are no exams, tasks or goals in that.');
    return out;
  }
  // Only what the professor changed since last time is updated. Your own edits,
  // ticks and deletions stay.
  function plan(found) {
    const out = {}, tally = { added: 0, updated: 0 };
    ['exams', 'study', 'goals'].forEach((name) => {
      out[name] = [];
      const all = P.raw(name);
      found[name].forEach((x) => {
        const { id, done, status, ...src } = x;
        const old = all.find(o => o.id === id);
        if (old && old.del && !old.undone) return;
        if (!old || old.del) { out[name].push({ ...x, ...(name === 'study' ? { doneOn: done ? P.today() : '' } : {}), src }); tally.added++; return; }
        const next = { ...old, src };
        let diff = false;
        Object.keys(src).forEach((k) => { if (src[k] !== (old.src || {})[k] && src[k] !== old[k]) { next[k] = src[k]; if (k !== 'order') diff = true; } });
        if (done && !old.done) { next.done = true; next.doneOn = P.today(); diff = true; }
        if (diff) { out[name].push(next); tally.updated++; }
      });
    });
    return { out, tally };
  }
  function apply(out) {
    const before = {};
    Object.keys(out).forEach((name) => {
      if (!out[name].length) return;
      before[name] = out[name].map(x => P.find(name, x.id) || { id: x.id, gone: true });
      P.put(name, ...out[name]);
    });
    return () => Object.keys(before).forEach(name => P.put(name, ...before[name].map(x => (x.gone ? { id: x.id, del: 1, undone: 1 } : x))));
  }
  const REQUEST = () => 'Please give me an update for my dashboard. Today is ' + P.today() + '.\n\n' +
    'Reply with one code block of JSON and nothing else, in exactly this shape:\n' +
    '{"exams":[{"id":"","title":"","date":"YYYY-MM-DD","end":"","time":"HH:MM","finish":"HH:MM","note":""}],\n' +
    ' "tasks":[{"id":"","name":"","date":"YYYY-MM-DD","exam":"id of the exam it is for","minutes":60,"note":"","done":false}]}\n\n' +
    'Rules: use my real exam dates and my current study plan. Leave a date or time as "" if you do not know it, and never guess one. ' +
    'Only set done to true if I told you it is finished. Put any weak area to focus on in the note. Keep these ids for things already on my dashboard:\n' +
    exams().map(e => '- exam ' + e.id + ': ' + e.title).concat(P.list('study').map(t => '- task ' + t.id + ': ' + t.name + (t.done ? ' (done)' : ''))).join('\n');

  window.study = { exams, upcoming, open, days, when, length, toggle, editTask, editExam, taskRow, countdown, read, plan, apply, REQUEST };
})();
