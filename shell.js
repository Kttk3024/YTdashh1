// =============================================================
// Shared menu. Load with defer on every page:
//     <body class="cos" data-page="home">
// Left menu on computers, bar at the bottom on phones.
// Also provides today's water and stack progress (window.dashDaily).
// =============================================================
(function () {
  'use strict';

  const ICONS = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    goals: '<path d="M6 21V4h12l-3 4 3 4H6"/>',
    study: '<path d="M2 9l10-5 10 5-10 5zM6 11.5V16c3 2.5 9 2.5 12 0v-4.5"/>',
    food: '<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21v-8c-2 0-3-2-3-5s1.500-5 3-5z"/>',
    notes: '<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8 9h8M8 13h4"/>',
    vision: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9" r="1.6"/><path d="M4 17l5-5 4 4 3-3 4 4"/>',
    stack: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-40 12 12)"/><path d="M9.8 9.3l4.4 5.3"/>',
    water: '<path d="M12 3.5c3.5 4.2 6 7 6 10.300a6 6 0 0 1-12 0c0-3.300 2.500-6.100 6-10.300z"/>',
    fitness: '<path d="M3 12h2M19 12h2M8 12h8M6.500 8v8M17.500 8v8"/>',
    money: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 11h18M7 7l9-3v3M16 15h2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  };
  const GROUPS = [
    ['Productivity', [['home', 'Home', 'index.html'], ['calendar', 'Calendar', 'calendar.html'], ['study', 'Study', 'study.html'], ['goals', 'Monthly Goals', 'goals.html'], ['notes', 'Notes', 'notes.html']]],
    ['Wellness', [['stack', 'Stack', 'health.html'], ['water', 'Water', 'po-water.html'], ['fitness', 'Fitness', 'gym.html'], ['food', 'Food', 'food.html']]],
    ['Lifestyle', [['money', 'Money', 'finance.html']]],
  ];
  const BAR = [['home', 'Home', 'index.html'], ['calendar', 'Calendar', 'calendar.html'], ['goals', 'Goals', 'goals.html'], ['fitness', 'Fitness', 'gym.html']];
  const icon = (name) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';

  // Pages shown inside another page don't get their own menu.
  let embedded = false;
  try { embedded = window.self !== window.top; } catch (e) { embedded = true; }

  function buildMenu() {
    if (embedded || document.querySelector('.cos-nav')) return;
    const page = document.body.dataset.page;
    const link = ([id, label, href], cls) =>
      '<a class="' + cls + '" href="' + href + '"' + (id === page ? ' aria-current="page"' : '') + '>' + icon(id) + '<span>' + label + '</span></a>';

    const nav = document.createElement('nav');
    nav.className = 'cos-nav';
    nav.id = 'cosNav';
    nav.setAttribute('aria-label', 'All pages');
    nav.innerHTML = '<a class="cos-brand" href="index.html">Katie\'s Dashboard</a>' +
      GROUPS.map(([title, links]) => '<div class="cos-nav-group">' + title + '</div>' + links.map(l => link(l, 'cos-link')).join('')).join('') +
      '<div class="cos-account" id="cosAccount"></div>';

    const inBar = BAR.some(b => b[0] === page);
    const bar = document.createElement('nav');
    bar.className = 'cos-bar';
    bar.setAttribute('aria-label', 'Main pages');
    bar.innerHTML = BAR.map(l => link(l, '')).join('') +
      '<button type="button" aria-expanded="false" aria-controls="cosNav"' + (inBar ? '' : ' aria-current="true"') + '>' + icon('menu') + '<span>Menu</span></button>';

    const scrim = document.createElement('div');
    scrim.className = 'cos-scrim';
    const btn = bar.querySelector('button');
    function toggle(open) {
      nav.classList.toggle('open', open);
      scrim.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    }
    btn.addEventListener('click', () => toggle(!nav.classList.contains('open')));
    scrim.addEventListener('click', () => toggle(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
    document.body.prepend(nav);
    document.body.append(scrim, bar);
  }

  // Stop the page behind a pop-up from scrolling (Fitness and Water pages).
  function watchPopups() {
    const sel = ['.modal-bg', '.po-modal-bg', '.wt-overlay', '.wt-viewer', '.wt-cam']
      .map(s => s + '.show,' + s + '.is-open').join(',');
    const sync = () => {
      const open = !!document.querySelector(sel);
      if (document.body.classList.contains('modal-open') !== open) document.body.classList.toggle('modal-open', open);
    };
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
    sync();
  }

  // -------- Today's water and stack --------
  function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  function dateKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // The stack page counts a day from 6 AM to 6 AM.
  function stackDayKey() {
    const d = new Date();
    if (d.getHours() < 6) d.setDate(d.getDate() - 1);
    return dateKey(d);
  }
  function defaultWaterState() {
    return {
      unit: 'bottle', bottleMl: 500, glassMl: 250, weightUnit: 'kg',
      profile: { weightKg: 75, age: 25, sex: 'm', activityHrsPerWeek: 5 },
      caffeineMgPerDay: 200, substances: [], logs: {}
    };
  }
  window.dashDaily = {
    stack() {
      const items = read('stack:items');
      const taken = read('stack:taken:' + stackDayKey()) || {};
      const list = Array.isArray(items) ? items : [];
      return { done: list.filter(i => i && taken[i.id]).length, total: list.length };
    },
    // Same formula as po-water.html.
    water() {
      const state = read('po_water_v1') || defaultWaterState();
      const p = state.profile || { weightKg: 75 };
      const kg = state.weightUnit === 'lb' ? (p.weightKg || 0) / 2.20462 : (p.weightKg || 0);
      const extras = (state.substances || []).reduce((s, x) => {
        const dose = (x && x.dose != null ? x.dose : (x && x.defaultDose)) || 0;
        return s + Math.max(0, dose * ((x && x.mlPerUnit) || 0));
      }, 0);
      const ml = kg * 35 + (p.activityHrsPerWeek || 0) / 7 * 500 +
        Math.max(0, (state.caffeineMgPerDay || 0) - 200) * 1.5 + extras +
        (p.sex === 'm' ? 200 : 0) + ((p.age || 0) >= 50 ? 100 : 0);
      const unitMl = { glass: state.glassMl || 250, oz: 30, ml: 1 }[state.unit] || state.bottleMl || 500;
      return { done: (state.logs || {})[dateKey(new Date())] || 0, total: Math.max(1, Math.ceil(ml / unitMl)), unit: state.unit || 'bottle' };
    },
    addWater(n) {
      const state = read('po_water_v1') || defaultWaterState();
      state.logs = state.logs || {};
      const k = dateKey(new Date());
      const next = Math.max(0, (state.logs[k] || 0) + n);
      if (next) state.logs[k] = next; else delete state.logs[k];
      try { localStorage.setItem('po_water_v1', JSON.stringify(state)); } catch (e) {}
    },
  };

  buildMenu();
  watchPopups();
})();
