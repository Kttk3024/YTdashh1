// =============================================================
// Shared cloud-sync helper. Each page calls initCloudSync({...}).
// Uses the same Supabase project URL + publishable key as
// topbar.js and gym.html. Each appKey is one row in public.app_state.
// =============================================================
(function () {
  'use strict';
  const SUPABASE_URL = 'https://pofefakxixxqrlkusjtm.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_oaQpVGc1LxaCmoZGVA5Dag_i0jiKdeO';

  // Postgres jsonb does not preserve key order, so compare with sorted keys.
  // Otherwise our own echoes look like changes made by another device.
  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    }
    return JSON.stringify(v);
  }
  function parse(raw) {
    try { return JSON.parse(raw); } catch (e) { return raw; }
  }

  window.initCloudSync = function (config) {
    const appKey = config && config.appKey;
    const syncedKeys = (config && config.syncedKeys) || [];
    const syncedPrefixes = (config && config.syncedPrefixes) || [];
    const onApplied = config && config.onApplied;
    if (!appKey || !window.supabase) return;
    if (!SUPABASE_URL || !SUPABASE_KEY) return;
    if (SUPABASE_URL.indexOf('PASTE-') === 0 || SUPABASE_KEY.indexOf('PASTE-') === 0) return;

    let supa = null, pushTimer = null, suppressSync = false, lastSyncedJson = null;
    // Nothing is pushed until the cloud copy has been read once. A new or
    // offline device must never overwrite the cloud with its empty state.
    let ready = false;
    // Keys edited here but not yet saved to the cloud. Remote updates skip them.
    let dirty = new Set();

    function matches(k) {
      if (!k) return false;
      if (syncedKeys.indexOf(k) !== -1) return true;
      return syncedPrefixes.some(p => k.indexOf(p) === 0);
    }
    function listAllKeys() {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (matches(k)) out.push(k);
      }
      return out;
    }
    function collect() {
      const out = {};
      for (const k of listAllKeys()) {
        const v = localStorage.getItem(k);
        if (v != null) out[k] = parse(v);
      }
      return out;
    }
    function noteLocalChange(k) {
      if (suppressSync || !matches(k)) return;
      dirty.add(k);
      schedulePush();
    }

    // Patch the prototype: assigning to localStorage.setItem directly is
    // treated by some browsers as storing an item named "setItem".
    const origSet = Storage.prototype.setItem;
    const origRemove = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (k, v) {
      origSet.call(this, k, v);
      try { if (this === window.localStorage) noteLocalChange(String(k)); } catch (e) {}
    };
    Storage.prototype.removeItem = function (k) {
      origRemove.call(this, k);
      try { if (this === window.localStorage) noteLocalChange(String(k)); } catch (e) {}
    };

    function applyRemote(remote, keepMissing) {
      if (!remote || typeof remote !== 'object') return false;
      suppressSync = true;
      let changed = false;
      try {
        for (const k of Object.keys(remote)) {
          if (!matches(k) || dirty.has(k)) continue;
          const local = localStorage.getItem(k);
          if (local != null && stable(parse(local)) === stable(remote[k])) continue;
          try { origSet.call(localStorage, k, JSON.stringify(remote[k])); changed = true; } catch (e) {}
        }
        if (!keepMissing) {
          for (const k of listAllKeys()) {
            if (k in remote || dirty.has(k)) continue;
            try { origRemove.call(localStorage, k); changed = true; } catch (e) {}
          }
        }
      } finally { suppressSync = false; }
      if (changed && typeof onApplied === 'function') { try { onApplied(); } catch (e) {} }
      return changed;
    }

    async function pushNow() {
      if (!supa || !ready) return;
      const state = collect();
      const json = stable(state);
      const sent = dirty;
      dirty = new Set();
      if (json === lastSyncedJson) return;
      let ok = false;
      try {
        const { error } = await supa.from('app_state').upsert(
          { key: appKey, data: state, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
        ok = !error;
        if (error) console.warn('Cloud sync: save failed for "' + appKey + '":', error.message);
      } catch (e) {}
      if (ok) lastSyncedJson = json;
      else sent.forEach(k => dirty.add(k));
    }
    function schedulePush() { clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 250); }

    function flushOnUnload() {
      if (!ready) return;
      const state = collect();
      const json = stable(state);
      if (json === lastSyncedJson) return;
      try {
        fetch(SUPABASE_URL + '/rest/v1/app_state?on_conflict=key', {
          method: 'POST',
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': 'Bearer ' + SUPABASE_KEY,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates',
          },
          body: JSON.stringify({ key: appKey, data: state, updated_at: new Date().toISOString() }),
          keepalive: true,
        }).catch(() => {});
        lastSyncedJson = json;
      } catch (e) {}
    }

    async function pull() {
      try {
        const { data, error } = await supa.from('app_state').select('data').eq('key', appKey).maybeSingle();
        if (error) {
          console.warn('Cloud sync: load failed for "' + appKey + '":', error.message);
          return;
        }
        const first = !ready;
        ready = true;
        if (data && data.data) {
          lastSyncedJson = stable(data.data);
          // On the first read, keep local keys the cloud has never seen.
          applyRemote(data.data, first);
        }
        const state = collect();
        if (Object.keys(state).length > 0 && stable(state) !== lastSyncedJson) schedulePush();
      } catch (e) {}
    }

    supa = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    pull();
    supa.channel('app_state_' + appKey)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'app_state', filter: 'key=eq.' + appKey,
      }, (payload) => {
        if (!ready || !payload.new || !payload.new.data) return;
        const incoming = stable(payload.new.data);
        if (incoming === lastSyncedJson) return;
        lastSyncedJson = incoming;
        applyRemote(payload.new.data, false);
      })
      .subscribe();

    window.addEventListener('beforeunload', flushOnUnload);
    window.addEventListener('pagehide', flushOnUnload);
    // Phones suspend background tabs and miss live updates, so save when
    // hidden and re-read the cloud copy when the page is shown again.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushOnUnload(); else pull();
    });
    window.addEventListener('storage', (e) => { if (e.key) noteLocalChange(e.key); });
  };
})();
