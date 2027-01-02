  /* ---------- status ---------- */
  var lastSyncMsg = '';
  function setStatus(kind, msg) {
    var hm = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    var cls = 'js-status status', txt, full;
    if (kind === 'local' || kind === 'off') { cls += ' ok'; txt = 'Saved ' + hm; full = 'Saved on this device at ' + hm; }
    else if (kind === 'pending') { txt = 'Syncing soon'; full = 'Saved here, syncing soon'; }
    else if (kind === 'paused') { cls += ' warn'; txt = 'Sync paused'; full = 'Sync is paused while sample figures are showing'; lastSyncMsg = ''; }
    else if (kind === 'busy') { cls += ' busy'; txt = full = 'Syncing…'; }
    else if (kind === 'ok') { cls += ' ok'; txt = 'Synced ' + hm; full = 'Synced at ' + hm; lastSyncMsg = ''; }
    else if (kind === 'offline') { cls += ' warn'; txt = 'Offline, retrying'; full = 'Offline. Sync will retry.'; lastSyncMsg = msg || ''; }
    else if (kind === 'pass') { cls += ' warn'; txt = full = 'Passphrase needed'; lastSyncMsg = msg || ''; }
    else if (kind === 'readonly') { cls += ' bad'; txt = full = 'Read-only'; }
    else { cls += ' bad'; txt = full = msg === 'Not saving' ? 'Not saving' : 'Not synced'; if (msg && msg !== 'Not saving') lastSyncMsg = msg; }
    Array.prototype.forEach.call(document.querySelectorAll('.js-status'), function (c) {
      c.className = cls; c.textContent = txt;
      c.title = full + (syncOn() ? '. Open sync settings.' : '. Set up sync between devices.');
      c.setAttribute('aria-label', c.title);
    });
    reportSync = !storageOk || readOnly ? 'attention' : !syncOn() ? 'local' : kind === 'ok' ? 'synced' : kind === 'busy' ? 'syncing' : kind === 'pending' ? 'pending' : kind === 'offline' ? 'offline' : ['pass','bad','readonly'].indexOf(kind)>=0 ? 'attention' : 'unknown';
    refreshRecoveryStatus();
    if (state) renderSettings();
  }

  /* ---------- toast ---------- */
  var toastTimer;
  function toast(msg, undo, ms) {
    var t = $('#toast');
    t.innerHTML = '';
    var s = document.createElement('span'); s.textContent = msg; t.appendChild(s);
    if (undo) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo';
      b.onclick = function () { undo(); t.classList.remove('show'); };
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 7000);
  }

