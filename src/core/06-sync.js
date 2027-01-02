  /* ---------- sync engine ----------
     Decisions use a local change counter (rev) and content comparison, never
     clocks. Uploads always name the cloud version they replace (GitHub sha),
     so a newer cloud copy can't be overwritten silently. */
  function createSync(d) {
    var FILE = d.filePath || 'money-data.v2.enc.json';
    var LEGACY = d.legacyPath || 'money-data.enc.json';
    var ITER = d.iterations || 600000, MIN_ITER = d.minIter || 100000;
    var LOCK = d.lockKey || 'syncLock';
    var T = d.timers || { set: function (f, ms) { return setTimeout(f, ms); }, clear: function (t) { clearTimeout(t); } };
    var RETRY = ['network', 'server', 'ratelimit', 'race', 'changed'];
    var st = { running: false, again: false, timer: null, backoff: 0, deferred: false, lastError: null, legacyAt: 0, salt: null, saltIter: 0, current: null };

    function E(code, msg) { var e = new Error(msg); e.code = code; return e; }
    function meta() { try { var m = JSON.parse(d.store.get(d.metaKey) || 'null'); return isObj(m) ? m : {}; } catch (e) { return {}; } }
    function setMeta(m) { d.store.set(d.metaKey, JSON.stringify(m)); }
    function cfg() { return d.config() || {}; }
    function needsUpload(cur, m) {
      if (cur.state.sample) return false;          // made-up figures never leave the device
      if (isPristine(cur.state) && !m.baseSha) return false;
      return m.baseRev !== cur.rev && compareKey(cur.state) !== m.baseKey;
    }

    function request(method, path, body) {
      var c = cfg();
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var to = ctrl ? setTimeout(function () { ctrl.abort(); }, d.timeoutMs || 30000) : null;
      var headers = { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
      if (body) headers['Content-Type'] = 'application/json';
      return Promise.resolve().then(function () {
        return d.fetch('https://api.github.com/repos/' + c.repo + path, {
          method: method, headers: headers, cache: 'no-store', body: body ? JSON.stringify(body) : undefined, signal: ctrl ? ctrl.signal : undefined
        });
      }).then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
          return { status: r.status, ok: r.ok, json: j, headers: r.headers };
        });
      }, function () {
        throw E('network', 'Can’t reach GitHub right now.');
      }).then(function (r) { if (to) clearTimeout(to); return r; }, function (e) { if (to) clearTimeout(to); throw e; });
    }
    function httpError(r) {
      if (r.status === 401) return E('auth', 'GitHub didn’t accept the access token. It may have expired or been revoked. Update it in sync settings.');
      if (r.status === 403 || r.status === 429) {
        var rem = r.headers && r.headers.get ? r.headers.get('x-ratelimit-remaining') : null;
        if (r.status === 429 || rem === '0') return E('ratelimit', 'GitHub is limiting requests for a while.');
        return E('forbidden', 'GitHub refused access. Check the token has “Contents: Read and write” for this repository.');
      }
      if (r.status === 404) return E('notfound', 'The repository wasn’t found, or the token can’t access it.');
      if (r.status >= 500) return E('server', 'GitHub is having problems.');
      return E('http', 'GitHub returned an unexpected response (' + r.status + ').');
    }
    function getFile(path) {
      return request('GET', '/contents/' + path).then(function (r) {
        if (r.status === 404) return null;
        if (!r.ok) throw httpError(r);
        if (!r.json || typeof r.json.content !== 'string' || !r.json.sha) throw E('format', 'GitHub sent back an unexpected response.');
        var text;
        try { text = atob(r.json.content.replace(/\s/g, '')); } catch (e) { throw E('format', 'The cloud file is damaged. Nothing has been changed.'); }
        return { sha: r.json.sha, text: text };
      });
    }
    function putFile(path, text, sha) {
      var body = { message: 'Update', content: btoa(text) };
      if (sha) body.sha = sha;
      return request('PUT', '/contents/' + path, body).then(function (r) {
        if (r.status === 409 || r.status === 422) throw E('race', 'The cloud copy changed while saving.');
        if (r.status === 404) throw E('forbidden', 'GitHub wouldn’t let this page save. Check the token has “Contents: Read and write” for this repository.');
        if (!r.ok) throw httpError(r);
        if (!r.json || !r.json.content || !r.json.content.sha) throw E('format', 'GitHub sent back an unexpected response.');
        return r.json.content.sha;
      });
    }
    function decryptRemote(text) {
      return decrypt(text, cfg().pass, { minIter: MIN_ITER }).then(function (res) {
        if (isNewer(res.data)) throw E('newer', 'The cloud copy was saved by a newer version of the app. Update this page on this device. Nothing has been changed.');
        if (!hasLists(res.data)) throw E('format', 'The cloud file isn’t in a format this app understands. Nothing has been changed.');
        st.salt = res.salt; st.saltIter = res.iter;
        var ns = normState(res.data); st.remoteHistory = ns.history;
        return ns;
      });
    }
    function encryptLocal(state) {
      var reuse = st.salt && st.saltIter === ITER ? st.salt : null;
      var payload = cloudPayload(state);
      if (st.remoteHistory) payload.history = mergeHistory(payload.history, st.remoteHistory);
      return encrypt(payload, cfg().pass, { iter: ITER, salt: reuse }).then(function (r) {
        st.salt = r.salt; st.saltIter = ITER; return r.text;
      });
    }
    function setBase(sha, rev, key) { var m = meta(); m.baseSha = sha; m.baseRev = rev; m.baseKey = key; delete m.pending; setMeta(m); }

    function push(sha) {
      var cur = d.getLocal(), key = compareKey(cur.state);
      if (cur.state.sample) return Promise.resolve('paused');
      var m = meta(); m.pending = { rev: cur.rev, key: key }; setMeta(m);
      return encryptLocal(cur.state).then(function (text) { return putFile(FILE, text, sha); })
        .then(function (newSha) { setBase(newSha, cur.rev, key); return 'pushed'; });
    }
    function adopt(sha, rs, expectRev, message) {
      var now = d.getLocal();
      if (expectRev !== null && now.rev !== expectRev) throw E('changed', 'Your numbers changed during sync.');
      if (!isPristine(now.state)) d.snapshot('Before updating from the cloud copy', now.state);
      rs = Object.assign({}, rs, { history: mergeHistory(rs.history, now.state.history) });
      var rev = d.applyRemote(rs, message);
      setBase(sha, rev, compareKey(d.getLocal().state));
      return 'pulled';
    }
    function conflict(sha, rs, cur, manual, kind, afterCloud) {
      var later = E('conflict', 'Two versions need a decision. Open sync settings to choose which to keep.');
      if (st.deferred && !manual) return Promise.reject(later);
      st.deferred = false;
      return d.askConflict(cur.state, rs, kind).then(function (choice) {
        if (choice === 'local') {
          d.snapshot(kind === 'legacy' ? 'Previous version’s cloud copy, before it was replaced' : 'Cloud copy, before it was replaced', rs);
          return push(sha);
        }
        if (choice === 'cloud') { var r = adopt(sha, rs, null, null); return afterCloud ? afterCloud() : r; }
        st.deferred = true;
        throw later;
      });
    }
    function handleRemote(sha, rs, start, manual) {
      var cur = d.getLocal();
      if (cur.rev !== start.rev) throw E('changed', 'Your numbers changed during sync.');
      var m = meta(), lk = compareKey(cur.state), rk = compareKey(rs);
      if (m.pending && sha !== m.baseSha && rk === m.pending.key) {   // an upload that finished after the connection dropped
        setBase(sha, m.pending.rev, m.pending.key); m = meta();
      }
      var dirty = needsUpload(cur, m);
      if (m.baseSha && sha === m.baseSha) return dirty ? push(sha) : 'uptodate';
      if (rk === lk) { setBase(sha, cur.rev, lk); return 'same'; }
      if (m.baseSha && !dirty) return adopt(sha, rs, cur.rev, 'Updated with changes from your other device.');
      if (!m.baseSha && isPristine(cur.state)) return adopt(sha, rs, cur.rev, null);
      return conflict(sha, rs, cur, manual, 'device');
    }
    function handleMissing(start, manual) {
      var cur = d.getLocal(), m = meta();
      if (cur.rev !== start.rev) throw E('changed', 'Your numbers changed during sync.');
      if (!m.baseSha && !m.legacyChecked) {
        return getFile(LEGACY).then(function (leg) {
          if (!leg) { var a = meta(); a.legacyChecked = true; setMeta(a); return isPristine(cur.state) ? 'nothing' : push(null); }
          return decryptRemote(leg.text).then(function (ls) {
            var b = meta(); b.legacyChecked = true; b.legacySha = leg.sha; setMeta(b);
            var now = d.getLocal();
            if (compareKey(ls) === compareKey(now.state)) return push(null);
            if (isPristine(now.state)) { adopt(null, ls, now.rev, 'Brought in your numbers from the previous version of the app.'); return push(null); }
            return conflict(null, ls, now, manual, 'legacy', function () { return push(null); });
          });
        });
      }
      return needsUpload(cur, m) || m.baseSha ? push(null) : 'nothing';
    }
    function runOnce(manual) {
      var c = cfg();
      if (!c.repo || !c.token) return Promise.resolve('off');
      if (!c.pass) return Promise.reject(E('pass', 'Enter your passphrase to sync on this device.'));
      if (d.isReadOnly && d.isReadOnly()) return Promise.reject(E('readonly', 'Sync is paused while this page is read-only.'));
      var start = d.getLocal();
      if (start.state.sample && meta().baseSha) return Promise.resolve('paused');   // leave the real cloud copy alone
      return getFile(FILE).then(function (remote) {
        if (!remote) return handleMissing(start, manual);
        return decryptRemote(remote.text).then(function (rs) { return handleRemote(remote.sha, rs, start, manual); });
      });
    }
    function attempt(manual, n) {
      return runOnce(manual).catch(function (e) {
        if ((e.code === 'race' || e.code === 'changed') && n < 3) return attempt(manual, n + 1);
        throw e;
      });
    }
    function checkLegacy(manual) {
      var m = meta();
      if (!m.legacySha || !d.onLegacyChange) return Promise.resolve();
      var now = Date.now();                       // throttling only, never used for data decisions
      if (!manual && now - st.legacyAt < 30 * 60000) return Promise.resolve();
      st.legacyAt = now;
      return getFile(LEGACY).then(function (leg) {
        if (!leg || leg.sha === m.legacySha) return;
        return decryptRemote(leg.text).then(function (ls) { d.onLegacyChange(ls, leg.sha); });
      }).catch(function () {});
    }
    function withLock(fn) {
      if (d.locks && d.locks.request) {
        return d.locks.request('monthlyPicture-sync', { ifAvailable: true }, function (lock) {
          return lock ? fn() : Promise.reject(E('locked', 'Another tab is syncing.'));
        });
      }
      var me = d.tabId || 'tab', cur = null;
      try { cur = JSON.parse(d.store.get(LOCK) || 'null'); } catch (e) {}
      if (cur && cur.owner !== me && cur.until > Date.now()) return Promise.reject(E('locked', 'Another tab is syncing.'));
      d.store.set(LOCK, JSON.stringify({ owner: me, until: Date.now() + 120000 }));
      function release() { try { var c = JSON.parse(d.store.get(LOCK) || 'null'); if (c && c.owner === me) d.store.remove(LOCK); } catch (e) {} }
      return Promise.resolve().then(fn).then(function (r) { release(); return r; }, function (e) { release(); throw e; });
    }
    function fail(e) {
      st.lastError = e;
      if (e.code === 'locked') { d.onStatus('pending'); schedule(5000); return; }
      if (RETRY.indexOf(e.code) > -1) {
        st.backoff = Math.min(st.backoff ? st.backoff * 2 : 15000, 300000);
        d.onStatus('offline', e.message + ' Sync will try again in ' + Math.round(st.backoff / 1000) + ' seconds.', e.code);
        schedule(st.backoff);
        return;
      }
      d.onStatus(e.code === 'pass' ? 'pass' : 'bad', e.message, e.code);
    }
    function run(manual) {
      if (st.running) { st.again = true; return st.current; }
      st.running = true; T.clear(st.timer); st.timer = null;
      d.onStatus('busy');
      var isManual = manual === true;
      var p = withLock(function () {
        return attempt(isManual, 0).then(function (r) { return checkLegacy(isManual).then(function () { return r; }); });
      }).then(function (r) {
        st.backoff = 0; st.lastError = null; d.onStatus(r === 'off' || r === 'paused' ? r : 'ok'); return r;
      }, function (e) { fail(e); return 'error'; }).then(function (r) {
        st.running = false; st.current = null;
        var again = st.again; st.again = false;
        if (cfg().repo && (again || (r !== 'error' && needsUpload(d.getLocal(), meta())))) schedule(800);
        return r;
      });
      st.current = p;
      return p;
    }
    function schedule(ms) {
      if (!cfg().repo) return;
      T.clear(st.timer);
      st.timer = T.set(function () { st.timer = null; run(false); }, ms);
    }
    function changed() { if (st.running) { st.again = true; return; } schedule(2500); }
    function reset() { T.clear(st.timer); st.timer = null; st.deferred = false; st.lastError = null; st.backoff = 0; st.salt = null; d.store.remove(d.metaKey); }
    function acknowledgeLegacy(sha) { var m = meta(); m.legacySha = sha; setMeta(m); }
    function hasPendingWork() { return !!st.timer || st.running; }
    return { run: run, schedule: schedule, changed: changed, reset: reset, acknowledgeLegacy: acknowledgeLegacy,
      lastError: function () { return st.lastError; }, hasPendingWork: hasPendingWork, isRunning: function () { return st.running; } };
  }

