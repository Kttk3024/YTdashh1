// =============================================================
// Shared Supabase connection + email sign-in.
// Load right after supabase-js and before sync.js, without defer:
//     <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//     <script src="auth.js"></script>
// Cloud sync only runs while signed in. The key below is safe to
// publish: supabase-setup.sql limits all data to one account.
// =============================================================
(function () {
  'use strict';
  const SUPABASE_URL = 'https://pofefakxixxqrlkusjtm.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_oaQpVGc1LxaCmoZGVA5Dag_i0jiKdeO';

  const client = window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  let session = null;
  let known = false;          // true once the saved session has been checked
  const waiting = [];

  window.dashCloud = {
    client,
    // Run cb once, as soon as there is a signed-in account.
    whenSignedIn(cb) {
      if (session) setTimeout(cb, 0); else waiting.push(cb);
    },
    // Save a row while the page is closing, when normal requests get cancelled.
    saveOnUnload(key, data) {
      if (!session) return false;
      fetch(SUPABASE_URL + '/rest/v1/app_state?on_conflict=key', {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + session.access_token,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates',
        },
        body: JSON.stringify({ key, data, updated_at: new Date().toISOString() }),
        keepalive: true,
      }).catch(() => {});
      return true;
    },
  };
  if (!client) return;

  client.auth.onAuthStateChange((event, next) => {
    const wasSignedIn = !!session;
    session = next;
    known = true;
    if (wasSignedIn && !session) { window.location.reload(); return; }
    // Supabase calls must not run inside this callback, so defer them.
    if (session) waiting.splice(0).forEach((cb) => setTimeout(cb, 0));
    renderUI();
  });

  // -------- Sign-in UI --------
  let dialog = null;

  function embedded() {
    try { return window.self !== window.top; } catch (e) { return true; }
  }

  function openDialog() {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'dlg auth-dialog';
      dialog.innerHTML = `
<form>
  <h2>Sign in to sync</h2>
  <label class="form-row">Email<input class="field" name="email" type="email" autocomplete="username" required></label>
  <label class="form-row">Password<input class="field" name="password" type="password" autocomplete="current-password" required></label>
  <p class="auth-error" role="alert"></p>
  <div class="dlg-actions">
    <button type="button" class="btn-2">Cancel</button>
    <button type="submit" class="btn">Sign in</button>
  </div>
</form>`;
      const form = dialog.querySelector('form');
      const errorEl = dialog.querySelector('.auth-error');
      const submit = dialog.querySelector('[type="submit"]');
      dialog.querySelector('[type="button"]').addEventListener('click', () => dialog.close());
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errorEl.textContent = '';
        submit.disabled = true;
        let message = '';
        try {
          const { error } = await client.auth.signInWithPassword({
            email: form.elements.email.value.trim(),
            password: form.elements.password.value,
          });
          if (error) message = error.message;
        } catch (err) { message = 'Could not reach the server. Try again.'; }
        submit.disabled = false;
        errorEl.textContent = message;
        if (!message) { form.reset(); dialog.close(); }
      });
      document.body.appendChild(dialog);
    }
    dialog.showModal();
  }

  function bar(className, text, label, onClick) {
    const el = document.createElement('div');
    el.className = className;
    const span = document.createElement('span');
    span.textContent = text;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    el.append(span, btn);
    return el;
  }

  function renderUI() {
    if (!known || !document.body || document.readyState === 'loading' || embedded()) return;
    document.querySelectorAll('.auth-strip').forEach((el) => el.remove());
    const slot = document.getElementById('cosAccount');
    if (slot) slot.textContent = '';
    if (!session) {
      const strip = bar('auth-strip', 'Sync is off on this device', 'Sign in', openDialog);
      strip.classList.add('cos-main');
      strip.querySelector('button').className = 'btn-2';
      const head = document.querySelector('.cos-head');
      if (head) head.after(strip); else document.body.prepend(strip);
    } else if (slot) {
      slot.append(...bar('', 'Syncing as ' + session.user.email, 'Sign out',
        () => client.auth.signOut({ scope: 'local' })).childNodes);
    }
  }
  document.addEventListener('DOMContentLoaded', renderUI);
})();
