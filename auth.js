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
  const css = `
.auth-strip, .auth-account {
  position: relative; z-index: 3;
  display: flex; align-items: center; justify-content: center; gap: 10px;
  padding: 8px max(14px, env(safe-area-inset-right)) 8px max(14px, env(safe-area-inset-left));
  font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
  color: rgba(255, 255, 255, 0.65);
}
.auth-strip button, .auth-account button {
  padding: 6px 12px; border-radius: 9px; cursor: pointer;
  font: inherit; font-weight: 600; color: #FAFAFA;
  background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.12);
}
.auth-account { padding-top: 24px; flex-wrap: wrap; overflow-wrap: anywhere; }
.auth-dialog {
  width: min(360px, calc(100vw - 32px)); box-sizing: border-box; padding: 22px;
  color: #FAFAFA; background: #141416;
  border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 16px;
  font: 15px/1.45 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
}
.auth-dialog::backdrop { background: rgba(0, 0, 0, 0.7); }
.auth-dialog h2 { margin: 0 0 14px; font-size: 19px; color: #FAFAFA; }
.auth-dialog label { display: block; margin-bottom: 12px; font-size: 13px; color: rgba(255, 255, 255, 0.7); }
.auth-dialog input {
  display: block; width: 100%; box-sizing: border-box; margin-top: 5px; padding: 11px 12px;
  font-size: 16px; color: #FAFAFA; background: #0a0a0b;
  border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 10px;
}
.auth-dialog .auth-error { min-height: 20px; margin: 0 0 10px; font-size: 13px; color: #ff8a8a; }
.auth-dialog .auth-actions { display: flex; gap: 10px; }
.auth-dialog .auth-actions button {
  flex: 1; padding: 11px; border-radius: 10px; cursor: pointer;
  font: inherit; font-weight: 600; color: #FAFAFA;
  background: transparent; border: 1px solid rgba(255, 255, 255, 0.16);
}
.auth-dialog .auth-actions button[type="submit"] { color: #0a0a0b; background: #FAFAFA; }
.auth-dialog button:disabled { opacity: 0.5; }
`;
  let dialog = null;

  function embedded() {
    try { return window.self !== window.top; } catch (e) { return true; }
  }

  function openDialog() {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'auth-dialog';
      dialog.innerHTML = `
<form>
  <h2>Sign in to sync</h2>
  <label>Email<input name="email" type="email" autocomplete="username" required></label>
  <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
  <p class="auth-error" role="alert"></p>
  <div class="auth-actions">
    <button type="button">Cancel</button>
    <button type="submit">Sign in</button>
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
    if (!document.getElementById('auth-style')) {
      const style = document.createElement('style');
      style.id = 'auth-style';
      style.textContent = css;
      document.head.appendChild(style);
    }
    document.querySelectorAll('.auth-strip, .auth-account').forEach((el) => el.remove());
    if (!session) {
      const strip = bar('auth-strip', 'Sync is off on this device', 'Sign in', openDialog);
      const topbar = document.getElementById('topbar');
      if (topbar) topbar.after(strip); else document.body.prepend(strip);
    } else if (document.querySelector('.dash-title')) {
      // Home page only: account line at the bottom.
      document.body.appendChild(bar('auth-account', 'Syncing as ' + session.user.email, 'Sign out',
        () => client.auth.signOut({ scope: 'local' })));
    }
  }
  document.addEventListener('DOMContentLoaded', renderUI);
})();
