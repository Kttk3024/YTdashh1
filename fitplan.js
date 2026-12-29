// =============================================================
// Training plan: weeks, sessions, evenings and sleep.
// Load with defer after planner.js. Used by Fitness, Home and Calendar.
//
// The plan itself is private, so it is never written in this code. It is
// added on the Fitness page and saved in the synced planner data:
//   cos:fitplan  one item, id 'plan'
//   cos:fitday   { id: 'YYYY-MM-DD', session, start, end, study, done } (your changes and
//                ticks; study is [start, end], or 'none' for no study that day;
//                items is { session, list }: that day's own exercises)
//   cos:foodday  { id: 'YYYY-MM-DD', menu } (a different menu for one day)
// =============================================================
(function () {
  'use strict';
  const P = window.planner, el = P.el;
  const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const plan = () => P.find('fitplan', 'plan') || null;
  const dow = (k) => DOW[P.parse(k).getDay()];
  const end = (p) => P.addDays(p.start, p.weeks.length * 7 - 1);
  const inside = (p, k) => k >= p.start && k <= end(p);
  const weekNo = (p, k) => Math.floor(Math.round((P.parse(k) - P.parse(p.start)) / 86400000) / 7);

  // Study time for day k as [start, end], or null.
  function studyTime(k) {
    const p = plan();
    if (!p || !inside(p, k)) return null;
    const own = (P.find('fitday', k) || {}).study;
    if (own) return own === 'none' ? null : own;
    return p.study.skip.includes(k) ? null : p.study.times[dow(k)] || null;
  }
  const span = (s) => P.time(s[0]) + ' to ' + P.time(s[1]);
  // The day's timeline, with study added at its current time.
  function steps(k) {
    const d = day(k), s = studyTime(k);
    if (!d || !d.routine) return [];
    const long = s && P.minutes(s[1]) - P.minutes(s[0]) > 180;
    return d.routine.steps.concat(s ? { time: s[0], text: 'Study until ' + P.time(s[1]) + (long ? '. Take 10 minutes off every hour and a proper lunch' : ', phone in another room') } : [])
      .sort((a, b) => a.time.localeCompare(b.time));
  }
  function editStudy(k) {
    const now = studyTime(k), usual = plan().study.times[dow(k)], name = P.DAYS[P.parse(k).getDay()];
    const start = el('input', { class: 'field', type: 'time', value: (now || usual || ['20:00'])[0] }), finish = el('input', { class: 'field', type: 'time', value: (now || usual || ['', '21:30'])[1] });
    const off = el('input', { type: 'checkbox', class: 'check', checked: !now });
    const scope = P.select([['day', 'Just ' + P.short(k)], ['all', 'Every ' + name]], 'day');
    const error = el('p', { class: 'auth-error', role: 'alert' });
    const sync = () => { start.disabled = finish.disabled = off.checked; };
    off.addEventListener('change', sync); sync();
    P.dialog('Study time, ' + name, [
      el('label', { class: 'row-b', style: 'margin-bottom:14px' }, off, el('span', { class: 'row-t', text: 'No study' })),
      el('div', { class: 'form-2' }, P.row('Starts', start), P.row('Finishes', finish)), P.row('Change', scope), error,
    ], {
      save() {
        if (!off.checked && !(start.value && finish.value > start.value)) { error.textContent = 'The finish time needs to be after the start time.'; return false; }
        const slot = off.checked ? null : [start.value, finish.value], p = plan(), own = P.find('fitday', k);
        const back = () => { P.put('fitplan', p); if (own) P.put('fitday', own); else P.remove('fitday', k); };
        if (scope.value === 'all') {
          const times = { ...p.study.times };
          if (slot) times[dow(k)] = slot; else delete times[dow(k)];
          P.put('fitplan', { ...p, study: { ...p.study, times } });
          if (own && own.study) P.put('fitday', { ...own, study: '' });
        } else P.put('fitday', { ...(own || {}), id: k, study: slot || 'none' });
        P.toast(slot ? 'Study time is now ' + span(slot) : 'No study ' + (scope.value === 'all' ? 'on ' + name + 's' : 'that day'), back);
      },
    });
  }

  // What is on for day k: your own change first, then special dates, then the normal week.
  function day(k) {
    const p = plan();
    if (!p || !inside(p, k)) return null;
    const own = P.find('fitday', k) || {}, special = p.dates[k] || {};
    const id = own.session || special.session || p.week[dow(k)] || 'rest';
    let session = p.sessions[id] || null;
    if (session && own.start && own.end) session = { ...session, start: own.start, end: own.end };
    const swapped = !!(session && own.items && own.items.session === id);
    if (swapped) session = { ...session, items: own.items.list };
    const routine = p.routines[(!own.session && special.routine) || (session && session.routine) || (p.routines[dow(k)] && dow(k)) || (['sat', 'sun'].includes(dow(k)) ? 'weekend' : 'work')] || null;
    return { id: session ? id : 'rest', session, note: own.session ? '' : special.note || '', done: !!own.done, swapped, routine, week: p.weeks[weekNo(p, k)] };
  }
  // Sessions and study time for the calendar.
  function on(k) {
    const d = day(k), out = [];
    if (!d) return out;
    if (d.session && d.session.start) out.push({ id: 'fit:' + k, title: d.session.name + (d.session.optional ? ' (optional)' : ''), date: k, start: d.session.start, end: d.session.end, cal: 'workouts', ro: true });
    const s = studyTime(k);
    if (s) out.push({ id: 'study:' + k, title: 'Study', date: k, start: s[0], end: s[1], cal: 'exams', ro: true });
    return out;
  }
  function tonight() {
    const t = P.today(), a = day(t), b = day(P.addDays(t, 1));
    if (!a || !a.routine) return '';
    return 'Lights out ' + P.time(a.routine.sleep) + (b && b.routine ? ', up at ' + P.time(b.routine.wake) + ' tomorrow' : '');
  }

  // ---------- adding a plan ----------
  const words = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && P.key(P.parse(v)) === v;
  const clock = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
  const num = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v) || a));
  const slug = (v) => words(v, 40).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const entries = (o) => Object.entries(o && typeof o === 'object' ? o : {});
  const arr = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
  function read(text) {
    let r;
    try { r = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).plan; } catch (e) { throw new Error('I couldn’t read that file.'); }
    if (!r || !isDay(r.start) || !arr(r.weeks).length || !entries(r.sessions).length) throw new Error('That isn’t a training plan.');
    const p = { id: 'plan', name: words(r.name, 80), start: P.weekStart(r.start), sessions: {}, week: {}, dates: {}, routines: {}, study: { times: {}, skip: [] } };
    p.weeks = arr(r.weeks).slice(0, 30).map(w => ({ title: words(w.title, 80), note: words(w.note, 400), sets: num(w.sets, 1, 10), effort: words(w.effort, 120), kcal: w.kcal ? num(w.kcal, 1500, 4000) : 0 }));
    entries(r.sessions).forEach(([id, s]) => {
      p.sessions[slug(id)] = {
        name: words(s.name, 60), start: clock(s.start), end: clock(s.end), optional: !!s.optional, lift: !!s.lift, routine: slug(s.routine), note: words(s.note, 400),
        items: arr(s.items).slice(0, 20).map(x => ({ id: slug(x.id || x.name), name: words(x.name, 80), sets: x.sets ? num(x.sets, 1, 10) : 0, min: x.min ? num(x.min, 1, 100) : 0, max: x.max ? num(x.max, 1, 100) : 0, step: +x.step > 0 ? Math.min(20, +x.step) : 2.5, bw: !!x.bw, detail: words(x.detail, 80), note: words(x.note, 300) })),
      };
    });
    DOW.forEach((d) => { p.week[d] = slug((r.week || {})[d]) || 'rest'; const t = ((r.study || {}).times || {})[d]; if (Array.isArray(t) && clock(t[0]) && clock(t[1])) p.study.times[d] = [t[0], t[1]]; });
    entries(r.dates).forEach(([k, v]) => { if (isDay(k) && v) p.dates[k] = { session: slug(v.session), note: words(v.note, 300), routine: slug(v.routine) }; });
    p.study.skip = ((r.study || {}).skip || []).filter(k => typeof k === 'string' && isDay(k));
    entries(r.routines).forEach(([id, x]) => { if (clock(x.wake) && clock(x.sleep)) p.routines[slug(id)] = { name: words(x.name, 60), wake: x.wake, sleep: x.sleep, steps: arr(x.steps).slice(0, 20).map(s => ({ time: clock(s.time), text: words(s.text, 160) })).filter(s => s.time && s.text) }; });
    if (r.food) {
      const recipes = arr(r.food.recipes).slice(0, 60).map(x => ({
        id: slug(x.id || x.name), name: words(x.name, 80), meal: ['breakfast', 'lunch', 'dinner', 'snack'].includes(x.meal) ? x.meal : 'snack', minutes: num(x.minutes, 1, 600), makes: num(x.makes, 1, 12), kcal: num(x.kcal, 1, 3000), protein: Math.max(0, Math.min(300, Math.round(+x.protein) || 0)), keep: words(x.keep, 200),
        items: arr(x.items).slice(0, 25).map(i => ({ name: words(i.name, 60), grams: num(i.grams, 1, 5000) })), steps: (Array.isArray(x.steps) ? x.steps : []).slice(0, 12).map(s => words(s, 300)).filter(Boolean),
      }));
      p.food = { kcal: num(r.food.kcal, 1500, 4000), protein: num(r.food.protein, 40, 300), recipes, menu: {}, prep: (Array.isArray(r.food.prep) ? r.food.prep : []).slice(0, 12).map(s => words(s, 400)).filter(Boolean) };
      DOW.forEach((d) => { p.food.menu[d] = ((r.food.menu || {})[d] || []).filter(id => recipes.some(x => x.id === id)); });
    }
    p.targets = arr(r.targets).slice(0, 12).map(x => ({ label: words(x.label, 60), value: words(x.value, 80), note: words(x.note, 300) }));
    p.tips = arr(r.tips).slice(0, 20).map(x => ({ text: words(x.text, 400), source: words(x.source, 100), url: /^https:\/\//.test(x.url) ? words(x.url, 300) : '' }));
    return p;
  }

  // Calorie and protein target for day k. Your own target wins.
  function target(k) {
    const own = P.find('foodset', 'target'), p = plan(), f = p && p.food;
    if (own) return { kcal: own.kcal, protein: own.protein, own: true };
    if (!f) return null;
    const week = inside(p, k) ? p.weeks[weekNo(p, k)] : null;
    return { kcal: (week && week.kcal) || f.kcal, protein: f.protein, extra: !!(week && week.kcal > f.kcal) };
  }
  function eaten(k) {
    const items = P.list('food').filter(x => x.date === k).sort((a, b) => (a.made || 0) - (b.made || 0));
    return { items, kcal: items.reduce((s, x) => s + x.kcal, 0), protein: items.reduce((s, x) => s + (x.protein || 0), 0) };
  }

  // Save a new exercise list for one day, or for every time this session comes up.
  // Returns a function that undoes it.
  function setItems(k, id, list, always) {
    const p = plan(), own = P.find('fitday', k);
    const back = () => { P.put('fitplan', p); if (own) P.put('fitday', own); else P.remove('fitday', k); };
    if (always) P.put('fitplan', { ...p, sessions: { ...p.sessions, [id]: { ...p.sessions[id], items: list } } });
    if (!always) P.put('fitday', { ...(own || {}), id: k, items: { session: id, list } });
    return back;
  }
  // The recipes on the menu for day k.
  function menu(k) {
    const f = (plan() || {}).food, own = P.find('foodday', k);
    if (!f) return [];
    return ((own && own.menu) || f.menu[dow(k)] || []).map(id => f.recipes.find(r => r.id === id)).filter(Boolean);
  }
  function setMenu(k, ids, always) {
    const p = plan(), own = P.find('foodday', k);
    const back = () => { P.put('fitplan', p); if (own) P.put('foodday', own); else if (P.find('foodday', k)) P.remove('foodday', k); };
    if (always) { P.put('fitplan', { ...p, food: { ...p.food, menu: { ...p.food.menu, [dow(k)]: ids } } }); if (own) P.remove('foodday', k); }
    else P.put('foodday', { id: k, menu: ids });
    return back;
  }
  function setFood(change) { const p = plan(); P.put('fitplan', { ...p, food: { ...p.food, ...change } }); return () => P.put('fitplan', p); }

  window.fitplan = { setItems, menu, setMenu, setFood, slug, target, eaten, dow, plan, day, on, tonight, weekNo, end, inside, read, studyTime, steps, editStudy, span };
})();
