  /* ---------- sync configuration ---------- */
  function loadCfg() {
    var c = lsJSON(K.sync);
    cfg = (c && c.repo && c.token) ? { repo: c.repo, token: c.token, pass: c.pass || null } : null;
  }
  function syncOn() { return !!cfg; }
  function sessionPass() { try { return sessionStorage.getItem(K.pass); } catch (e) { return null; } }
  function currentPass() { return (cfg && cfg.pass) || memPass || sessionPass(); }
  function setPass(pass, remember) {
    memPass = pass;
    if (remember) {
      cfg.pass = pass; lsSet(K.sync, JSON.stringify({ repo: cfg.repo, token: cfg.token, pass: pass }));
      try { sessionStorage.removeItem(K.pass); } catch (e) {}
    } else {
      cfg.pass = null; lsSet(K.sync, JSON.stringify({ repo: cfg.repo, token: cfg.token }));
      try { sessionStorage.setItem(K.pass, pass); } catch (e) {}
    }
  }
  function forgetPassEverywhere() { memPass = null; try { sessionStorage.removeItem(K.pass); } catch (e) {} }

  function makeEngine() {
    engine = MP.createSync({
      fetch: function (u, o) { return fetch(u, o); },
      store: { get: lsGet, set: function (k, v) { if (!lsSet(k, v)) throw new Error('storage'); }, remove: lsRemove },
      metaKey: K.meta, lockKey: K.lock, tabId: tabId,
      locks: navigator.locks || null,
      config: function () { return cfg ? { repo: cfg.repo, token: cfg.token, pass: currentPass() } : null; },
      getLocal: function () { return { state: state, rev: rev }; },
      applyRemote: function (rs, message) {
        var keep = state.lastBackup;
        state = MP.normState(MP.clone(rs)); state.sample = false; state.lastBackup = keep; MP.stampDates(state, todayISO());
        rev += 1; writeData(); renderAll();
        if (message) toast(message + ' The previous copy is under Earlier versions.');
        return rev;
      },
      snapshot: function (reason, st) { if (!takeSnapshot(reason, st)) throw new Error('There isn’t room on this device to keep a copy of your numbers first, so nothing was changed. Download a backup, then sync again.'); },
      askConflict: ask,
      onStatus: function (kind, msg) {
        setStatus(kind, msg);
        if ($('#syncDlg').open && syncOn()) {
          if (kind === 'ok') syMsg('All synced.', 'ok');
          else if (msg && (kind === 'bad' || kind === 'offline' || kind === 'pass')) syMsg(msg, 'bad');
        }
      },
      onLegacyChange: function (ls, sha) { showLegacyBanner('legacy-change', ls, function () { engine.acknowledgeLegacy(sha); }); },
      isReadOnly: function () { return readOnly; }
    });
  }

  function syMsg(text, cls) {
    var m = $('#syMsg');
    if (!cls && /…$/.test(text)) { m.className = 'dlg-msg is-busy'; m.setAttribute('aria-busy', 'true'); m.innerHTML = '<span class="skel" aria-hidden="true"></span><span class="sr-only">' + esc(text) + '</span>'; return; }
    m.removeAttribute('aria-busy'); m.textContent = text; m.className = 'dlg-msg' + (cls ? ' ' + cls : '') + (text && !reduced() ? ' reveal' : '');
  }
  function showSyncState() {
    var on = syncOn();
    $('#syForm').hidden = on; $('#syConnected').hidden = !on;
    $('#syActionsForm').hidden = on; $('#syActionsOn').hidden = !on;
    if (on) {
      $('#syRepoName').textContent = cfg.repo;
      $('#syPassState').textContent = cfg.pass ? 'Your passphrase is remembered on this device.' : 'Your passphrase isn’t stored on this device. You’ll be asked for it once per session.';
      $('#syPassToggle').textContent = cfg.pass ? 'Stop remembering the passphrase' : 'Remember the passphrase here';
    }
  }
  function openSyncDlg() {
    showSyncState();
    if (!syncOn()) { $('#syRepo').value = ''; $('#syToken').value = ''; $('#syPass').value = ''; $('#syRemember').checked = false; syMsg(''); }
    else if (lastSyncMsg) syMsg(lastSyncMsg, 'bad'); else syMsg('');
    var d = $('#syncDlg'); if (!d.open) d.showModal();
  }
  function connect() {
    var repo = $('#syRepo').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
    var token = $('#syToken').value.trim(), pass = $('#syPass').value, remember = $('#syRemember').checked;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return syMsg('Enter the repository as yourname/repo-name.', 'bad');
    if (!token) return syMsg('Paste in your access token.', 'bad');
    if (/^gh[pousr]_/.test(token)) return syMsg('This is a classic token, which can reach every repository you own. Create a fine-grained token limited to this one repository instead (see the steps below).', 'bad');
    if (pass.length < 8) return syMsg('Choose a passphrase of at least 8 characters. 12 or more is better.', 'bad');
    if (!(window.crypto && crypto.subtle)) return syMsg('This browser won’t allow encryption here. Open the page from its https address.', 'bad');
    syMsg('Checking the repository…');
    return fetch('https://api.github.com/repos/' + repo, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, cache: 'no-store' })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) {
          if (r.status === 401) throw new Error('GitHub didn’t accept that token. Check you copied all of it.');
          if (r.status === 404) throw new Error('Can’t find that repository with this token. Check the name, and that the token was given access to it.');
          if (!r.ok) throw new Error('GitHub sent back an error (status ' + r.status + ').');
          if (j && j.private === false) throw new Error('That repository is public. Make it private on GitHub first, then try again.');
        });
      })
      .then(function () {
        cfg = { repo: repo, token: token, pass: null };
        lsSet(K.sync, JSON.stringify({ repo: repo, token: token }));
        if(myspace) myspace.accountChanged(); revokePaymentFeed();
        setPass(pass, remember);
        engine.reset();
        syMsg('Connected. Doing the first sync…');
        return engine.run(true);
      })
      .then(function () {
        if (!syncOn()) return;
        showSyncState();
        var e = engine.lastError();
        if (e && e.code === 'wrongpass') {
          disconnect(true); showSyncState();
          syMsg('That passphrase doesn’t match your existing cloud data. Nothing was changed. Try again.', 'bad');
          return;
        }
        if (e) syMsg(e.message, 'bad'); else if (state.sample) syMsg('Connected. Nothing is uploaded while sample figures are showing.', 'ok'); else syMsg('All synced. Changes now sync automatically.', 'ok');
      })
      .catch(function (e) { syMsg(e instanceof TypeError ? 'Can’t reach GitHub. Check your connection.' : e.message, 'bad'); });
  }
  function disconnect(quiet) {
    engine.reset();
    cfg = null; forgetPassEverywhere(); lsRemove(K.sync);
    if(myspace) myspace.accountChanged(); revokePaymentFeed();
    setStatus('local');
    if (!quiet) { closeIf('#syncDlg'); toast('This device is disconnected. Your numbers stay here and in the cloud.'); }
  }
  function openPassDlg() { $('#pdPass').value = ''; $('#pdRemember').checked = false; $('#pdMsg').textContent = ''; $('#passDlg').showModal(); }
  function unlock() {
    var pass = $('#pdPass').value;
    if (!pass) { $('#pdMsg').textContent = 'Enter your passphrase.'; return; }
    setPass(pass, $('#pdRemember').checked);
    $('#pdMsg').textContent = 'Checking…';
    return engine.run(true).then(function () {
      var e = engine.lastError();
      if (e && e.code === 'wrongpass') {
        setPass('', false); memPass = null; forgetPassEverywhere(); if (cfg) cfg.pass = null;
        lsSet(K.sync, JSON.stringify({ repo: cfg.repo, token: cfg.token }));
        $('#pdMsg').textContent = 'That passphrase doesn’t match your cloud data. Try again.';
        setStatus('pass');
        return;
      }
      closeIf('#passDlg');
    });
  }
  function startSync() {
    if (!syncOn() || readOnly) return;
    if (!currentPass()) { setStatus('pass'); try { if (!sessionStorage.getItem('monthlyPicture.v2.askedPass')) { sessionStorage.setItem('monthlyPicture.v2.askedPass', '1'); openPassDlg(); } } catch (e) {} return; }
    setStatus('pending'); engine.run(false);
  }

