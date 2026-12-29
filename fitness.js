// Draws the training plan at the top of the Fitness page. Load after fitplan.js.
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const P = window.planner, F = window.fitplan, el = P.el, root = document.getElementById('plan');
  let at = P.today(), drawn = '';

  // The week decides how many sets to do, unless you typed your own number.
  const setsFor = (x, week) => (!x.sets ? 0 : x.fixed ? x.sets : Math.min(x.sets, week.sets));
  // Substitutes that train the same muscles, for when equipment is taken.
  // [pattern in the exercise name, [name, bodyweight?], ...]
  const SWAPS = [
    [/split squat|lunge|step-up/i, ['Reverse lunge'], ['Step-up'], ['Walking lunge'], ['Smith machine split squat']],
    [/hip thrust|glute bridge/i, ['Smith machine hip thrust'], ['Hip thrust machine'], ['Dumbbell glute bridge'], ['Single-leg hip thrust', 1], ['Cable pull-through']],
    [/deadlift|good morning/i, ['Dumbbell Romanian deadlift'], ['Smith machine Romanian deadlift'], ['Single-leg Romanian deadlift'], ['Cable pull-through']],
    [/abduct/i, ['Cable hip abduction'], ['Banded seated abduction', 1], ['Banded side steps', 1], ['Side-lying leg raise', 1]],
    [/leg press|squat/i, ['Hack squat'], ['Smith machine squat'], ['Goblet squat'], ['Leg press'], ['Step-up']],
    [/back extension|pull-through/i, ['Cable pull-through'], ['Dumbbell Romanian deadlift'], ['Single-leg hip thrust', 1]],
    [/leg curl/i, ['Seated leg curl'], ['Lying leg curl'], ['Stability ball leg curl', 1], ['Slider leg curl', 1]],
    [/walk|bike|cross-trainer|treadmill|stair/i, ['Incline walk'], ['Bike'], ['Cross-trainer'], ['Stair climber'], ['Outdoor walk']],
    [/plank|pallof|dead bug|crunch/i, ['Dead bug', 1], ['Side plank', 1], ['Bird dog', 1], ['Reverse crunch', 1], ['Pallof press (band)', 1]],
  ];
  // Add an exercise, or change x.
  function editItem(d, x) {
    const list = d.session.items, k = at, shown = x ? setsFor(x, d.week) : d.week.sets;
    const num = (v) => el('input', { class: 'field', type: 'number', inputMode: 'numeric', min: 0, max: 100, value: v || '' });
    const f = { name: el('input', { class: 'field', value: x ? x.name : '', required: true, maxLength: 80, placeholder: 'e.g. Smith machine hip thrust' }), sets: num(shown), min: num(x ? x.min : 8), max: num(x ? x.max : 12),
      detail: el('input', { class: 'field', value: x ? x.detail : '', maxLength: 80, placeholder: 'e.g. rest 90 s, or 20 min' }), note: el('textarea', { class: 'field', rows: 2, value: x ? x.note : '' }), bw: el('input', { type: 'checkbox', class: 'check', checked: !!(x && x.bw) }) };
    const found = x && SWAPS.find(s => s[0].test(x.name));
    const ideas = found ? found.slice(1).filter(s => s[0].toLowerCase() !== x.name.toLowerCase()) : [];
    const scope = P.select([['day', 'Just ' + P.short(k)], ['all', 'Every ' + d.session.name + ' session']], 'day');
    const save2 = (next, text) => P.toast(text, F.setItems(k, d.id, next, scope.value === 'all'));
    // "Every time" starts from the usual list, so one-day changes don't leak into it.
    const base = () => (scope.value === 'all' ? F.plan().sessions[d.id].items : list);
    P.dialog(x ? 'Swap or edit' : 'Add an exercise', [
      P.row('Exercise', f.name),
      ideas.length > 0 && el('div', { class: 'swap-chips' }, ideas.map(([name, bw]) => el('button', { type: 'button', text: name, onclick: () => { f.name.value = name; f.bw.checked = !!bw; f.note.value = ''; } }))),
      el('div', { class: 'form-3' }, P.row('Sets', f.sets), P.row('Reps from', f.min), P.row('Reps to', f.max)), P.row('Rest or time', f.detail),
      d.session.lift && el('label', { class: 'row-b', style: 'margin:-6px 0 12px;border:0' }, f.bw, el('span', { class: 'row-t', text: 'Bodyweight, so only log reps' })),
      P.row('Notes', f.note), P.row('Use this', scope),
    ], {
      save() {
        const name = f.name.value.trim(), sets = Math.min(10, Math.round(+f.sets.value) || 0), min = Math.round(+f.min.value) || 0;
        if (!name) return false;
        const items = base(), same = x && name === x.name;
        let id = same ? x.id : F.slug(name);
        if (!same) while (items.some(i => i.id === id && !(x && i.id === x.id))) id += '-2';
        const next = { ...(x || { step: 2.5 }), id, name, sets: x && sets === shown ? x.sets : sets, fixed: x && sets === shown ? !!x.fixed : sets > 0, min, max: Math.max(min, Math.round(+f.max.value) || 0), detail: f.detail.value.trim(), note: f.note.value.trim(), bw: f.bw.checked };
        const i = x ? items.findIndex(o => o.id === x.id) : -1;
        save2(i < 0 ? items.concat(next) : items.map((o, j) => (j === i ? next : o)), x && !same ? 'Swapped to ' + name : 'Saved');
        // An "every time" change should also show on a day that has its own list.
        if (scope.value === 'all' && d.swapped) F.setItems(k, d.id, x ? list.map(o => (o.id === x.id ? next : o)) : list.concat(next), false);
      },
      remove: x ? () => save2(base().filter(o => o.id !== x.id), x.name + ' removed') : null,
    });
  }
  const setsText = (x, week) => {
    const sets = setsFor(x, week);
    const reps = x.min ? (x.max > x.min ? x.min + '–' + x.max : x.min) + ' reps' : '';
    return [sets && sets + (sets === 1 ? ' set' : ' sets') + (reps ? ' of ' + reps : ''), !sets && reps, x.detail].filter(Boolean).join(', ');
  };
  function save(k, change) { P.put('fitday', { ...(P.find('fitday', k) || {}), id: k, ...change }); }
  function change(k, d) {
    const p = F.plan(), pick = P.select([['rest', 'Rest']].concat(Object.entries(p.sessions).map(([id, s]) => [id, s.name])), d.id);
    const time = (v) => el('input', { class: 'field', type: 'time', value: v || '' }), start = time(d.session && d.session.start), finish = time(d.session && d.session.end);
    pick.addEventListener('change', () => { const s = p.sessions[pick.value] || {}; start.value = s.start || ''; finish.value = s.end || ''; });
    P.dialog('Change ' + P.long(k), [P.row('What do you want to do?', pick), el('div', { class: 'form-2' }, P.row('Starts', start), P.row('Finishes', finish)), el('p', { class: 'muted', text: 'Try to leave at least one full day between leg sessions.' })], {
      save() { const old = P.find('fitday', k); const timed = pick.value !== 'rest' && start.value && finish.value > start.value; save(k, { session: pick.value, start: timed ? start.value : '', end: timed ? finish.value : '' }); P.toast('Day changed', () => (old ? P.put('fitday', old) : P.remove('fitday', k))); },
    });
  }
  function item(x, d) {
    return el('div', { class: 'row-b fit-row' }, el('div', { class: 'row-t' }, x.name, el('span', { class: 'ev-sub', text: setsText(x, d.week) }), x.note && el('span', { class: 'ev-sub', text: x.note })),
      el('div', { class: 'fit-btns' }, el('button', { type: 'button', class: 'btn-2', text: 'Swap', 'aria-label': 'Swap or edit ' + x.name, onclick: () => editItem(d, x) }),
        d.session.lift && x.sets ? el('button', { type: 'button', class: 'btn-2', text: 'Log', 'aria-label': 'Log ' + x.name, onclick: () => window.gymLog.open(d.id, d.session, x) }) : null));
  }
  function add() {
    const box = el('textarea', { class: 'field', rows: 4, placeholder: 'Paste a plan here' }), file = el('input', { type: 'file', class: 'field', accept: '.txt,.json,text/plain,application/json' });
    const note = el('p', { class: 'auth-error', role: 'alert' });
    let ready = null;
    const check = () => { ready = null; note.textContent = ''; if (!box.value.trim()) return; try { ready = F.read(box.value); note.textContent = 'Ready: ' + ready.name + ', ' + ready.weeks.length + ' weeks from ' + P.long(ready.start) + '.'; } catch (e) { note.textContent = e.message; } };
    box.addEventListener('input', check);
    file.addEventListener('change', async () => { if (file.files[0]) { box.value = await file.files[0].text(); check(); } });
    P.dialog(F.plan() ? 'Replace my plan' : 'Add a training plan', [P.row('Choose the file', file), P.row('Or paste it', box), note], {
      saveLabel: 'Use this plan',
      save() {
        check();
        if (!ready) { if (!note.textContent) note.textContent = 'Choose a file first.'; return false; }
        const old = F.plan(), log = window.gymLog.use(ready);
        P.put('fitplan', ready);
        P.toast('Your plan is ready', () => { if (old) P.put('fitplan', old); else P.remove('fitplan', 'plan'); log(); });
      },
    });
  }

  function render() {
    const p = F.plan();
    document.getElementById('dayPill').hidden = !!p;
    if (!p) {
      root.replaceChildren(el('section', { class: 'card-b wide' }, el('div', { class: 'card-h' }, el('h2', { text: 'Training plan' }), el('button', { type: 'button', class: 'btn', text: 'Add a plan', onclick: add })), el('p', { class: 'empty-b', text: 'Your weekly plan, evenings and sleep times will show here.' })));
      return;
    }
    const t = P.today();
    if (!F.inside(p, at)) at = at < p.start ? p.start : F.end(p);
    const n = F.weekNo(p, at), first = P.addDays(p.start, n * 7), days = [0, 1, 2, 3, 4, 5, 6].map(i => P.addDays(first, i)), week = p.weeks[n], d = F.day(at);
    const go = (by) => () => { const k = P.addDays(at, by * 7); if (F.inside(p, k)) { at = k; render(); } };
    const strip = el('div', { class: 'fit-week' }, days.map((k) => {
      const x = F.day(k);
      return el('button', { type: 'button', 'aria-pressed': String(k === at), class: (x.session ? 'on' : '') + (k === t ? ' now' : ''), onclick: () => { at = k; render(); } },
        el('small', { text: P.DAYS[P.parse(k).getDay()].slice(0, 3) + ' ' + +k.slice(8) }), el('b', { text: x.session ? x.session.name : 'Rest' }), el('span', { text: x.done ? 'Done ✓' : x.session && x.session.optional ? 'Optional' : '' }));
    }));
    const s = d.session;
    root.replaceChildren(
      el('section', { class: 'card-b wide' },
        el('div', { class: 'fit-top' }, el('button', { type: 'button', class: 'icon-b', text: '‹', 'aria-label': 'Previous week', disabled: n === 0, onclick: go(-1) }),
          el('div', {}, el('h2', { text: 'Week ' + (n + 1) + ' of ' + p.weeks.length + ': ' + week.title }), el('p', { class: 'muted', text: P.short(first) + ' to ' + P.short(days[6]) + (t < p.start ? ', starts ' + P.long(p.start) : '') })),
          el('button', { type: 'button', class: 'icon-b', text: '›', 'aria-label': 'Next week', disabled: n === p.weeks.length - 1, onclick: go(1) })),
        el('p', { class: 'fit-note', text: week.note }), strip),
      el('section', { class: 'card-b' },
        el('div', { class: 'card-h' }, el('h2', { text: P.long(at) }), el('button', { type: 'button', class: 'link-b', text: 'Change', onclick: () => change(at, d) })),
        el('p', { class: 'big', text: s ? s.name : 'Rest day' }),
        s && s.start && el('p', { class: 'muted', text: P.time(s.start) + ' to ' + P.time(s.end) + (s.optional ? ', optional' : '') + (s.lift ? '. ' + week.effort : '') }),
        d.note && el('p', { class: 'fit-note', text: d.note }), s && s.note && el('p', { class: 'fit-note', text: s.note }),
        s ? s.items.map(x => item(x, d)) : null,
        s && el('div', { class: 'fit-foot' }, el('button', { type: 'button', class: 'link-b', text: 'Add an exercise', onclick: () => editItem(d) }),
          d.swapped && el('button', { type: 'button', class: 'link-b', text: 'Go back to my usual exercises', onclick: () => { const old = P.find('fitday', at); save(at, { items: null }); P.toast('Back to your usual exercises', () => P.put('fitday', old)); } })),
        s && el('button', { type: 'button', class: d.done ? 'btn-2' : 'btn', style: 'margin-top:16px;width:100%', text: d.done ? 'Done ✓ (tap to undo)' : 'Mark session done', onclick: () => save(at, { done: !d.done }) })),
      el('div', { class: 'fit-side' },
        d.routine && el('section', { class: 'card-b' }, el('div', { class: 'card-h' }, el('h2', { text: 'Your day and sleep' }), el('button', { type: 'button', class: 'link-b', text: 'Change study time', onclick: () => F.editStudy(at) })),
          F.steps(at).map(x => el('div', { class: 'fit-step' }, el('b', { text: P.time(x.time) }), el('span', { text: x.text })))),
        p.targets.length > 0 && el('section', { class: 'card-b' }, el('div', { class: 'card-h' }, el('h2', { text: 'Food and tracking' })), p.targets.map(x => el('div', { class: 'fit-target' }, el('span', { text: x.label }), el('b', { text: x.value }), x.note && el('small', { text: x.note }))))),
      el('details', { class: 'card-b wide' }, el('summary', { text: 'How to progress, and why it’s built this way' }),
        el('ul', {}, p.tips.map(x => el('li', {}, x.text + ' ', x.url && el('a', { href: x.url, target: '_blank', rel: 'noopener', text: x.source || 'Source' })))),
        el('button', { type: 'button', class: 'link-b', text: 'Replace this plan', onclick: add })),
      el('h2', { class: 'cos-sub wide', text: 'Log your sets and progress' }));
    // Start the logger on the day's leg session.
    const today = F.day(t);
    if (today && today.session && today.session.lift && drawn !== t) { drawn = t; window.gymLog.show(today.id); }
  }
  render();
  window.addEventListener('planner-changed', render);
});
