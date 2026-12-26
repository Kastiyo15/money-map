
/* ==========================================================================
   Built-in regression tests. Open the page with #selftest at the end of the
   address. Everything runs in memory against a simulated GitHub; your saved
   numbers and sync settings are never read or changed.
   ========================================================================== */
(function () {
  'use strict';
  if (location.hash !== '#selftest') return;

  var tests = [];
  function test(group, name, fn) { tests.push({ group: group, name: name, fn: fn }); }
  function eq(a, b, msg) { if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); }
  function ok(c, msg) { if (!c) throw new Error(msg || 'check failed'); }
  function rejects(p, check) {
    return p.then(function () { throw new Error('expected an error'); }, function (e) { if (check) check(e); });
  }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function stateWith(amount) {
    return MP.normState({ currency: 'GBP', income: [{ id: 'i1', name: 'Pay', amount: amount, freq: 'monthly' }],
      expenses: [{ id: 'e1', name: 'SecretRent', amount: 900, freq: 'monthly', cat: 'Housing' }], subs: [{ id: 's1', name: 'Music', amount: 11.99, freq: 'monthly' }] });
  }

  /* ---------- amounts and rounding ---------- */
  test('Amounts', 'Valid amounts are read exactly, in pence', function () {
    [['12.99', 1299], ['12.9', 1290], ['0', 0], ['.5', 50], ['12.', 1200], ['1,200', 120000], [10.99, 1099], ['10000000', 1000000000], [' 7 ', 700]]
      .forEach(function (c) { var p = MP.parseAmount(c[0]); eq(p.state, 'ok', String(c[0])); eq(p.pence, c[1], String(c[0])); });
  });
  test('Amounts', 'Invalid amounts are rejected with a reason', function () {
    ['-1', '12.999', 'abc', '1e5', '10000000.01', '99999999999', NaN, Infinity, {}].forEach(function (v) {
      var p = MP.parseAmount(v); eq(p.state, 'invalid', String(v)); ok(p.error, 'has a message');
    });
    eq(MP.parseAmount('').state, 'empty'); eq(MP.parseAmount(null).state, 'empty');
  });
  test('Rounding', 'Each frequency converts by the documented rule', function () {
    [['10', 'weekly', 52000, 4333], ['33.33', 'fortnightly', 86658, 7222], ['100', 'fourweekly', 130000, 10833], ['10.99', 'monthly', 13188, 1099],
     ['100', 'quarterly', 40000, 3333], ['95', 'yearly', 9500, 792], ['1200', 'yearly', 120000, 10000], ['0.01', 'quarterly', 4, 0], ['0.06', 'yearly', 6, 1]]
      .forEach(function (c) { var l = MP.line({ amount: c[0], freq: c[1] }); eq(l.annual, c[2], c[0] + ' ' + c[1] + ' yearly'); eq(l.monthly, c[3], c[0] + ' ' + c[1] + ' monthly'); });
  });
  test('Rounding', 'Totals always equal the sum of the lines shown (2,000 random plans)', function () {
    var r = rng(42), freqs = Object.keys(MP.FREQ);
    function item(kind) {
      var o = { name: 'x', amount: (Math.floor(r() * 500000) / 100).toFixed(r() < 0.5 ? 2 : 1), freq: freqs[Math.floor(r() * freqs.length)] };
      if (kind === 'expenses') o.cat = MP.EXP_CATS[Math.floor(r() * MP.EXP_CATS.length)];
      return o;
    }
    for (var n = 0; n < 2000; n++) {
      var s = MP.normState({ income: Array.from({ length: 1 + Math.floor(r() * 3) }, function () { return item('income'); }),
        expenses: Array.from({ length: Math.floor(r() * 12) }, function () { return item('expenses'); }),
        subs: Array.from({ length: Math.floor(r() * 8) }, function () { return item('subs'); }) });
      var t = MP.totals(s);
      var lines = function (k) { return s[k].map(MP.line); };
      eq(t.inc, lines('income').reduce(function (a, l) { return a + l.monthly; }, 0), 'income');
      eq(t.out, lines('expenses').concat(lines('subs')).reduce(function (a, l) { return a + l.monthly; }, 0), 'allocated');
      eq(t.left, t.inc - t.out, 'unallocated'); eq(t.leftA, t.incA - t.outA, 'unallocated per year');
      eq(t.spend + t.savings, t.out, 'spending plus savings equals allocated');
      eq(MP.EXP_CATS.reduce(function (a, c) { return a + t.byCat[c]; }, 0), t.exp, 'groups add up');
      ok([t.inc, t.out, t.left, t.incA].every(Number.isInteger), 'whole pence only');
    }
  });
  test('Rounding', 'Entered values are never changed by calculations', function () {
    var s = MP.normState({ income: [{ name: 'a', amount: '10.50', freq: 'weekly' }], expenses: [{ name: 'b', amount: 95.5, freq: 'yearly', cat: 'Bills' }], subs: [] });
    var before = JSON.stringify(s); MP.totals(s); MP.compareKey(s); MP.normState(s);
    eq(JSON.stringify(s), before); eq(s.income[0].amount, '10.50'); eq(s.expenses[0].amount, 95.5);
  });

  /* ---------- data model ---------- */
  test('Data', 'Unknown fields and values from future versions are kept', function () {
    var s = MP.normState({ goals: [{ id: 'g' }], income: [{ id: 'a', name: 'Pay', amount: 100, freq: 'daily', note: 'keep me' }],
      expenses: [{ id: 'b', name: 'Nursery', amount: 50, freq: 'monthly', cat: 'Childcare', tag: 1 }], subs: [] });
    eq(s.goals.length, 1, 'top-level field'); eq(s.income[0].note, 'keep me', 'item field');
    eq(s.income[0].freq, 'daily', 'unknown frequency kept'); eq(s.expenses[0].cat, 'Childcare', 'unknown group kept');
    var t = MP.totals(s);
    eq(t.inc, 0, 'unknown frequency not counted'); eq(t.issues, 1, 'flagged as an issue'); eq(t.byCat.Other, 5000, 'unknown group counted as Other');
    eq(MP.canonical(MP.normState(MP.clone(s))), MP.canonical(s), 'stable when normalised again');
  });
  test('Data', 'Data from the previous format upgrades without loss', function () {
    var v1 = { v: 1, currency: 'GBP', sample: false, lastBackup: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-10T10:00:00.000Z',
      income: [{ id: 'x1', name: 'Pay', amount: 2800, freq: 'monthly' }], expenses: [{ id: 'x2', name: 'Rent', amount: 900, freq: 'monthly', cat: 'Housing' }], subs: [] };
    var s = MP.normState(MP.clone(v1));
    eq(s.schemaVersion, MP.SCHEMA); ok(!('v' in s), 'old marker removed');
    eq(s.income[0].id, 'x1'); eq(s.income[0].amount, 2800); eq(s.lastBackup, v1.lastBackup);
    eq(MP.compareKey(s), MP.compareKey(MP.normState(s)), 'upgrade is repeatable');
  });
  test('Data', 'Data written by a newer version is recognised', function () {
    ok(MP.isNewer({ schemaVersion: MP.SCHEMA + 1 })); ok(!MP.isNewer({ schemaVersion: MP.SCHEMA })); ok(!MP.isNewer({ v: 1 }));
  });

  /* ---------- backups ---------- */
  test('Backups', 'A downloaded backup restores to exactly the same data', function () {
    var s = stateWith(2850); s.lastBackup = '2026-12-01T00:00:00.000Z';
    return MP.makeBackup(s, '2026-12-14T12:00:00.000Z').then(MP.readBackup).then(function (r) {
      eq(MP.compareKey(r.data), MP.compareKey(s)); eq(r.info.format, 'current'); ok(r.info.verified, 'checksum verified');
    });
  });
  test('Backups', 'Damaged or edited backups are refused', function () {
    var s = stateWith(2850);
    return MP.makeBackup(s, '2026-12-14T12:00:00.000Z').then(function (text) {
      var edited = text.replace('2850', '9850');
      return Promise.all([
        rejects(MP.readBackup(edited), function (e) { ok(/checksum/.test(e.message), e.message); }),
        rejects(MP.readBackup(text.slice(0, 40)), function (e) { ok(/valid JSON/.test(e.message), e.message); }),
        rejects(MP.readBackup('{"hello":1}'), function (e) { ok(/doesn’t look like a backup/.test(e.message), e.message); }),
        rejects(MP.readBackup(text.replace('"schemaVersion": 2', '"schemaVersion": 99')), function (e) { ok(/newer version/.test(e.message), e.message); })
      ]);
    });
  });
  test('Backups', 'Backups from earlier versions still restore', function () {
    var old = JSON.stringify({ v: 1, currency: 'GBP', income: [{ id: 'a', name: 'Pay', amount: 2000, freq: 'monthly' }], expenses: [], subs: [] });
    return MP.readBackup(old).then(function (r) { eq(r.info.format, 'older'); eq(r.data.income[0].amount, 2000); });
  });

  /* ---------- encryption ---------- */
  test('Encryption', 'Encrypts, decrypts, and rejects a wrong passphrase', function () {
    return MP.encrypt({ a: 1 }, 'correct horse', { iter: 1000 }).then(function (r) {
      ok(r.text.indexOf('"a"') < 0, 'no plain text');
      return MP.decrypt(r.text, 'correct horse', { minIter: 1000 }).then(function (d) { eq(d.data.a, 1); })
        .then(function () { return rejects(MP.decrypt(r.text, 'wrong', { minIter: 1000 }), function (e) { eq(e.code, 'wrongpass'); }); });
    });
  });

  /* ---------- sync (simulated GitHub, two or more devices) ---------- */
  var FILE = 'money-data.v2.enc.json', LEGACY = 'money-data.enc.json';
  function mockGitHub() {
    var gh = { files: {}, n: 0, log: [], hooks: {} };
    function res(status, json) { return { status: status, ok: status >= 200 && status < 300, headers: { get: function () { return null; } }, text: function () { return Promise.resolve(json === undefined ? '' : JSON.stringify(json)); } }; }
    gh.res = res;
    gh.fetch = function (url, opts) {
      var m = opts.method, path = (url.split('/contents/')[1] || '');
      gh.log.push(m + ' ' + path);
      if (gh.hooks.before) { var h = gh.hooks.before(m, path, opts); if (h) return h; }
      if (!path) return Promise.resolve(res(200, { private: true }));
      if (m === 'GET') { var f = gh.files[path]; return Promise.resolve(f ? res(200, { sha: f.sha, content: btoa(f.text) }) : res(404, {})); }
      var body = JSON.parse(opts.body), cur = gh.files[path];
      if (cur && body.sha !== cur.sha) return Promise.resolve(res(409, {}));
      if (!cur && body.sha) return Promise.resolve(res(422, {}));
      var sha = 'sha' + (++gh.n); gh.files[path] = { text: atob(body.content), sha: sha };
      var out = res(200, { content: { sha: sha } });
      return gh.hooks.afterPut ? gh.hooks.afterPut(out, path) : Promise.resolve(out);
    };
    gh.read = function (path, pass) { return MP.decrypt(gh.files[path || FILE].text, pass || 'pw', { minIter: 1000 }).then(function (r) { return r.data; }); };
    gh.puts = function () { return gh.log.filter(function (l) { return l.indexOf('PUT') === 0; }).length; };
    return gh;
  }
  function device(gh, initial, pass) {
    var mem = {};
    var dev = { state: initial ? MP.normState(MP.clone(initial)) : MP.normState({ sample: true, income: [], expenses: [], subs: [] }),
      rev: initial ? 1 : 0, snaps: [], asked: 0, choice: 'cloud', statuses: [], legacy: null, pass: pass || 'pw' };
    dev.engine = MP.createSync({
      fetch: gh.fetch, store: { get: function (k) { return k in mem ? mem[k] : null; }, set: function (k, v) { mem[k] = String(v); }, remove: function (k) { delete mem[k]; } },
      metaKey: 'meta', config: function () { return { repo: 'me/data', token: 'github_pat_test', pass: dev.pass }; },
      getLocal: function () { return { state: dev.state, rev: dev.rev }; },
      applyRemote: function (rs) { dev.state = MP.normState(MP.clone(rs)); dev.state.sample = false; dev.rev += 1; return dev.rev; },
      snapshot: function (reason, st) { dev.snaps.push({ reason: reason, state: MP.clone(st) }); },
      askConflict: function () { dev.asked++; return Promise.resolve(dev.choice); },
      onStatus: function (k) { dev.statuses.push(k); },
      onLegacyChange: function (ls, sha) { dev.legacy = { state: ls, sha: sha }; },
      iterations: 1000, minIter: 1000, timers: { set: function () { return 0; }, clear: function () {} }, locks: null, tabId: MP.newId(),
      isReadOnly: function () { return false; }
    });
    dev.edit = function (fn) { fn(dev.state); dev.state.sample = false; dev.rev += 1; };
    dev.amount = function () { return dev.state.income[0] && dev.state.income[0].amount; };
    return dev;
  }

  test('Sync', 'First device uploads encrypted data; a new device takes it without asking', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () {
      ok(gh.files[FILE], 'file created'); ok(gh.files[FILE].text.indexOf('SecretRent') < 0 && gh.files[FILE].text.indexOf('2800') < 0, 'encrypted');
      return B.engine.run(true);
    }).then(function () { eq(B.amount(), 2800); eq(B.asked, 0, 'no prompt'); ok(!B.state.sample, 'sample flag cleared'); });
  });
  test('Sync', 'Decisions don’t depend on device clocks', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      A.edit(function (s) { s.income[0].amount = 2900; s.updatedAt = '2099-01-01T00:00:00.000Z'; });
      return A.engine.run(true);
    }).then(function () { return B.engine.run(true); }).then(function () {
      eq(B.amount(), 2900);
      B.edit(function (s) { s.income[0].amount = 3000; s.updatedAt = '1999-01-01T00:00:00.000Z'; });   // clock far behind
      return B.engine.run(true);
    }).then(function () { return gh.read(); }).then(function (d) { eq(d.income[0].amount, 3000, 'edit uploaded despite an old clock'); });
  });
  test('Sync', 'Concurrent edits never silently overwrite newer cloud data', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      A.edit(function (s) { s.income[0].amount = 3200; }); B.edit(function (s) { s.income[0].amount = 3300; });
      return A.engine.run(true);
    }).then(function () { B.choice = 'cloud'; return B.engine.run(true); }).then(function () {
      eq(B.asked, 1, 'asked once'); eq(B.amount(), 3200, 'took the cloud version as chosen');
      ok(B.snaps.some(function (s) { return s.state.income[0].amount === 3300; }), 'its own version kept as a saved copy');
      return gh.read();
    }).then(function (d) { eq(d.income[0].amount, 3200, 'cloud unchanged'); });
  });
  test('Sync', 'Choosing this device keeps a copy of the cloud version first', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      A.edit(function (s) { s.income[0].amount = 1; }); B.edit(function (s) { s.income[0].amount = 2; });
      return A.engine.run(true);
    }).then(function () { B.choice = 'local'; return B.engine.run(true); }).then(function () {
      ok(B.snaps.some(function (s) { return s.state.income[0].amount === 1; }), 'cloud version saved locally');
      return gh.read();
    }).then(function (d) { eq(d.income[0].amount, 2); });
  });
  test('Sync', 'Upload race (409) is retried and resolved, never forced', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh), raced = false;
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      B.edit(function (s) { s.income[0].amount = 4000; });
      gh.hooks.before = function (m, path) {   // A slips in an upload between B's read and B's write
        if (m === 'PUT' && !raced) { raced = true; gh.hooks.before = null; A.edit(function (s) { s.income[0].amount = 5000; }); return A.engine.run(true).then(function () { return gh.fetch('https://api.github.com/repos/x/contents/' + path, { method: 'PUT', body: JSON.stringify({ content: '', sha: 'stale' }) }); }); }
      };
      B.choice = 'cloud'; return B.engine.run(true);
    }).then(function () { return gh.read(); }).then(function (d) { eq(d.income[0].amount, 5000, 'newer upload survived'); eq(B.asked, 1, 'B asked instead of overwriting'); });
  });
  test('Sync', 'Edits made while an upload is in flight are uploaded next', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800));
    return A.engine.run(true).then(function () {
      A.edit(function (s) { s.income[0].amount = 3400; });
      gh.hooks.afterPut = function (r) { gh.hooks.afterPut = null; A.edit(function (s) { s.income[0].amount = 3500; }); return Promise.resolve(r); };
      return A.engine.run(true);
    }).then(function () { return gh.read(); }).then(function (d) {
      eq(d.income[0].amount, 3400, 'first upload has the earlier value');
      return A.engine.run(true);
    }).then(function () { return gh.read(); }).then(function (d) { eq(d.income[0].amount, 3500, 'later edit uploaded'); });
  });
  test('Sync', 'An upload that succeeded but lost its reply doesn’t cause a false conflict', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800));
    return A.engine.run(true).then(function () {
      A.edit(function (s) { s.income[0].amount = 3600; });
      gh.hooks.afterPut = function () { gh.hooks.afterPut = null; return Promise.reject(new TypeError('connection dropped')); };
      return A.engine.run(true);
    }).then(function () {
      eq(A.statuses[A.statuses.length - 1], 'offline', 'reported as offline');
      A.edit(function (s) { s.income[0].amount = 3700; });
      return A.engine.run(true);
    }).then(function () { eq(A.asked, 0, 'no conflict prompt'); return gh.read(); }).then(function (d) { eq(d.income[0].amount, 3700); });
  });
  test('Sync', 'Network and sign-in failures change nothing and report clearly', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800));
    gh.hooks.before = function () { return Promise.reject(new TypeError('offline')); };
    return A.engine.run(true).then(function () {
      eq(A.engine.lastError().code, 'network'); eq(A.amount(), 2800);
      gh.hooks.before = function () { return Promise.resolve(gh.res(401, {})); };
      return A.engine.run(true);
    }).then(function () {
      eq(A.engine.lastError().code, 'auth'); eq(A.statuses[A.statuses.length - 1], 'bad');
      gh.hooks.before = function () { return Promise.resolve(gh.res(503, {})); };
      return A.engine.run(true);
    }).then(function () { eq(A.engine.lastError().code, 'server'); eq(gh.puts(), 0, 'nothing uploaded'); });
  });
  test('Sync', 'Wrong passphrase never overwrites anything', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), E = device(gh, null, 'wrong');
    return A.engine.run(true).then(function () { var before = gh.puts(); return E.engine.run(true).then(function () { return before; }); })
      .then(function (before) { eq(E.engine.lastError().code, 'wrongpass'); eq(gh.puts(), before, 'no upload'); ok(E.state.sample, 'local untouched'); });
  });
  test('Sync', 'Cloud data from a newer version is never touched', function () {
    var gh = mockGitHub(), C = device(gh, stateWith(1));
    var future = MP.cloudPayload(stateWith(9)); future.schemaVersion = MP.SCHEMA + 1;
    return MP.encrypt(future, 'pw', { iter: 1000 }).then(function (r) {
      gh.files[FILE] = { text: r.text, sha: 'future' };
      return C.engine.run(true);
    }).then(function () { eq(C.engine.lastError().code, 'newer'); eq(gh.puts(), 0, 'no upload'); eq(C.amount(), 1, 'local unchanged'); });
  });
  test('Sync', 'Previous version’s cloud file is migrated, never modified', function () {
    var gh = mockGitHub(), D = device(gh);
    var old = { v: 1, currency: 'GBP', updatedAt: '2026-12-14T10:00:00.000Z', income: [{ id: 'o1', name: 'Pay', amount: 3100, freq: 'monthly' }], expenses: [], subs: [] };
    return MP.encrypt(old, 'pw', { iter: 1000 }).then(function (r) {
      gh.files[LEGACY] = { text: r.text, sha: 'legacy1' };
      return D.engine.run(true);
    }).then(function () {
      eq(D.amount(), 3100, 'brought in'); eq(gh.files[LEGACY].sha, 'legacy1', 'old file untouched'); ok(gh.files[FILE], 'new file created');
      return MP.encrypt(MP.normState({ income: [{ name: 'Pay', amount: 3999, freq: 'monthly' }], expenses: [], subs: [] }), 'pw', { iter: 1000 });
    }).then(function (r) {
      gh.files[LEGACY] = { text: r.text, sha: 'legacy2' };     // an old copy of the app writes to its own file
      return D.engine.run(true);
    }).then(function () { ok(D.legacy && D.legacy.sha === 'legacy2', 'older app’s changes detected'); return gh.read(); })
      .then(function (d) { eq(d.income[0].amount, 3100, 'new data unaffected'); });
  });
  test('Sync', 'Decide later asks once, then waits for you', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      A.edit(function (s) { s.income[0].amount = 10; }); B.edit(function (s) { s.income[0].amount = 20; });
      return A.engine.run(true);
    }).then(function () { B.choice = 'later'; return B.engine.run(true); })
      .then(function () { return B.engine.run(false); })
      .then(function () { eq(B.asked, 1, 'asked once'); eq(B.engine.lastError().code, 'conflict'); eq(B.amount(), 20, 'local kept'); });
  });
  test('Sync', 'Identical edits on two devices don’t need a decision', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      A.edit(function (s) { s.income[0].amount = 3100; }); B.edit(function (s) { s.income[0].amount = 3100; });
      return A.engine.run(true);
    }).then(function () { return B.engine.run(true); }).then(function () { eq(B.asked, 0); });
  });
  test('Sync', 'Clearing your data syncs, and other devices keep a copy first', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      A.edit(function (s) { s.income = []; s.expenses = []; s.subs = []; });
      return A.engine.run(true);
    }).then(function () { return B.engine.run(true); }).then(function () {
      eq(B.state.income.length, 0, 'cleared on B'); ok(B.snaps.some(function (s) { return s.state.income.length === 1; }), 'B kept a copy');
    });
  });
  test('Sync', 'An untouched new device never uploads sample data', function () {
    var gh = mockGitHub(), F = device(gh);
    return F.engine.run(true).then(function () { eq(gh.puts(), 0); });
  });

  /* ---------- batch 4: dates, goals, net worth ---------- */
  test('Dates', 'Monthly dates on the 31st fall on the last day of short months, then return', function () {
    var i = { due: '2026-01-31', freq: 'monthly' };
    eq(MP.nextDue(i, '2026-02-10'), '2026-02-28'); eq(MP.nextDue(i, '2026-03-01'), '2026-03-31');
    eq(MP.nextDue({ due: '2027-01-31', freq: 'monthly' }, '2028-02-01'), '2028-02-29', 'leap year');
  });
  test('Dates', 'Weekly, yearly and future dates step correctly; bad dates are ignored', function () {
    eq(MP.nextDue({ due: '2026-12-01', freq: 'weekly' }, '2026-12-14'), '2026-12-15');
    eq(MP.nextDue({ due: '2026-12-15', freq: 'weekly' }, '2026-12-15'), '2026-12-15', 'due today');
    eq(MP.nextDue({ due: '2025-03-10', freq: 'yearly' }, '2026-12-14'), '2027-03-10');
    eq(MP.nextDue({ due: '2027-06-01', freq: 'quarterly' }, '2026-12-14'), '2027-06-01', 'future date kept');
    eq(MP.nextDue({ due: '2026-02-30', freq: 'monthly' }, '2026-12-14'), null); eq(MP.nextDue({ due: '', freq: 'monthly' }, '2026-12-14'), null);
  });
  test('Dates', 'Coming up lists every payment in the window, across the year end', function () {
    var s = MP.normState({ income: [], expenses: [{ name: 'Gym', amount: 10, freq: 'weekly', due: '2026-12-01', cat: 'Other' }], subs: [{ name: 'Box', amount: 95, freq: 'yearly', due: '2025-12-20' }] });
    var u = MP.upcoming(s, '2026-12-14', 30);
    eq(u.filter(function (x) { return x.item.name === 'Gym'; }).map(function (x) { return x.date; }).join(','), '2026-12-15,2026-12-22,2026-12-29,2027-01-05,2027-01-12');
    eq(u.filter(function (x) { return x.item.name === 'Box'; })[0].date, '2026-12-20'); eq(u[0].inDays, 1);
  });
  test('Net worth', 'Totals and history use only recorded balances', function () {
    var s = MP.normState({ income: [], expenses: [], subs: [], accounts: [
      { id: 'a', name: 'Saver', type: 'savings', balances: [{ date: '2026-01-01', amount: 1000 }, { date: '2026-03-01', amount: 1500 }] },
      { id: 'c', name: 'Card', type: 'credit', balances: [{ date: '2026-02-01', amount: 200 }] }] });
    var n = MP.netWorth(s); eq(n.assets, 150000); eq(n.liabilities, 20000); eq(n.net, 130000);
    eq(MP.netWorthSeries(s).map(function (p) { return p.date + ':' + p.net; }).join(','), '2026-01-01:100000,2026-02-01:80000,2026-03-01:130000');
  });
  test('Goals', 'Progress, completion estimate and target-date check', function () {
    var s = MP.normState({ income: [], expenses: [{ id: 'p', name: 'Pot', amount: 100, freq: 'monthly', cat: 'Savings' }], subs: [],
      accounts: [{ id: 'a', name: 'Saver', type: 'savings', balances: [{ date: '2026-12-01', amount: 300 }] }] });
    var g = MP.goalStatus({ target: 1200, account: 'a', planItem: 'p', targetDate: '2027-06-01' }, s, '2026-12-14');
    eq(g.saved, 30000); eq(g.monthly, 10000); eq(g.remaining, 90000); eq(g.months, 9); eq(g.eta, '2027-09-01');
    eq(g.need, 15000); eq(g.onTrack, false); ok(!g.brokenLink);
    var gone = MP.goalStatus({ target: 1200, account: 'deleted', saved: 500 }, s, '2026-12-14');
    ok(gone.brokenLink, 'removed account flagged'); eq(gone.saved, 0, 'no stale balance used');
    eq(MP.goalStatus({ target: 100, saved: 150 }, s, '2026-12-14').done, true);
  });
  test('Data', 'Goals, accounts and payment dates are kept, and count as real data', function () {
    var s = MP.normState({ income: [{ name: '', amount: '', due: '2026-12-01' }], expenses: [], subs: [], goals: [{ id: 'g', name: 'Car', target: 5000, extra: 1 }], accounts: [{ id: 'x', balances: [{ date: '2026-01-01', amount: 1, note: 'n' }] }] });
    eq(s.goals[0].extra, 1); eq(s.accounts[0].balances[0].note, 'n'); eq(s.income[0].due, '2026-12-01');
    ok(!MP.isPristine(s), 'accounts make a device not pristine');
    eq(MP.canonical(MP.normState(MP.clone(s))), MP.canonical(s), 'stable when normalised again');
  });

  /* ---------- batch 5 ---------- */
  test('Pay', 'Deductions come off pay entered before deductions, and only then', function () {
    var base = { expenses: [], subs: [], deductions: [{ name: 'Tax', amount: 790, freq: 'monthly', cat: 'Tax and National Insurance' }, { name: 'Pension', amount: 195, freq: 'monthly', cat: 'Pension' }] };
    var g = MP.totals(MP.normState(Object.assign({ income: [{ name: 'Salary', amount: 3835, freq: 'monthly', basis: 'gross' }] }, MP.clone(base))));
    eq(g.inc, 285000, 'take-home'); ok(g.dedApplied); eq(g.ded, 98500); eq(g.pension, 19500); eq(g.payBefore, 383500); eq(g.left, 285000);
    var n = MP.totals(MP.normState(Object.assign({ income: [{ name: 'Salary', amount: 2850, freq: 'monthly' }] }, MP.clone(base))));
    eq(n.inc, 285000, 'take-home not reduced again'); ok(!n.dedApplied); eq(n.payBefore, 383500, 'pay before deductions for reference');
    var o = MP.totals(MP.normState(Object.assign({ income: [{ name: 'Salary', amount: 500, freq: 'monthly', basis: 'gross' }] }, MP.clone(base))));
    ok(o.dedOver && o.issues === 1, 'deductions larger than gross pay are flagged');
  });
  test('History', 'Only the current month is recorded or updated; past months never change', function () {
    var s = MP.normState({ income: [{ name: 'Pay', amount: 2000, freq: 'monthly' }], expenses: [], subs: [], history: [{ month: '2026-11', inc: 1, left: 1 }] });
    ok(MP.recordHistory(s, '2026-12-14')); eq(s.history.length, 2); eq(s.history[1].inc, 200000);
    ok(!MP.recordHistory(s, '2026-12-20'), 'no change, no new record');
    s.income[0].amount = 2100; ok(MP.recordHistory(s, '2026-12-20')); eq(s.history[1].inc, 210000); eq(s.history[0].inc, 1, 'November untouched');
    ok(!MP.recordHistory(MP.normState({ sample: true, income: [], expenses: [], subs: [] }), '2026-12-14'), 'sample data is never recorded');
  });
  test('Cash flow', 'Dated bills land in their month; undated ones are spread evenly', function () {
    var s = MP.normState({ income: [{ name: 'Pay', amount: 3000, freq: 'monthly', due: '2026-11-28' }],
      expenses: [{ name: 'Insurance', amount: 540, freq: 'yearly', due: '2026-03-10', cat: 'Insurance' }, { name: 'Food', amount: 310, freq: 'monthly', cat: 'Bills' }], subs: [] });
    var cf = MP.cashflow(s, '2026-12-01', 12);
    eq(cf.length, 12); eq(cf[0].month, '2026-12'); eq(cf[0].inn, 300000, 'December pay on the 28th');
    var mar = cf.filter(function (b) { return b.month === '2027-03'; })[0];
    eq(mar.out, 54000 + 31000, 'insurance lands in March'); eq(cf[1].out, 31000, 'January has only the spread bill');
    eq(cf[11].cum, cf.reduce(function (a, b) { return a + b.net; }, 0), 'running total adds up');
    var mid = MP.cashflow(s, '2026-12-17', 1)[0]; eq(mid.out, Math.round(31000 * 15 / 31), 'this month in proportion to days left');
  });
  test('Data', 'Deductions, history and targets are kept and validated', function () {
    var s = MP.normState({ income: [], expenses: [], subs: [], deductions: [{ name: 'SL', amount: 65, freq: 'monthly', x: 1 }], history: [{ month: 'bad' }, { month: '2026-12', inc: 5 }], targets: { spend: 55, save: 'abc', left: 140 } });
    eq(s.deductions[0].x, 1); eq(s.deductions[0].cat, 'Other deduction'); eq(s.history.length, 1); eq(s.targets.spend, 55); eq(s.targets.save, ''); eq(s.targets.left, '');
    eq(MP.canonical(MP.normState(MP.clone(s))), MP.canonical(s));
  });

  test('Sync', 'Monthly history from both devices is merged, never lost or treated as a conflict', function () {
    var gh = mockGitHub(), A = device(gh, stateWith(2800)), B = device(gh);
    return A.engine.run(true).then(function () { return B.engine.run(true); }).then(function () {
      A.state.history = [{ month: '2026-11', inc: 1, left: 1 }]; A.rev += 1;
      B.state.history = [{ month: '2026-12', inc: 2, left: 2 }]; B.rev += 1;
      B.edit(function (s) { s.income[0].amount = 2900; });
      return B.engine.run(true);
    }).then(function () { return A.engine.run(true); }).then(function () {
      eq(A.asked + B.asked, 0, 'no conflict prompts'); eq(A.amount(), 2900);
      eq(A.state.history.map(function (h) { return h.month; }).join(','), '2026-11,2026-12', 'both months kept');
      return gh.read();
    }).then(function (d) { ok(d.history.some(function (h) { return h.month === '2026-12'; }), 'cloud has December'); });
  });

  /* ---------- batch 7: end dates, ISA allowance, cash runway ---------- */
  test('End dates', 'An item stops counting after its end date, and only then', function () {
    var s = MP.normState({ income: [{ name: 'Pay', amount: 3000, freq: 'monthly' }], expenses: [{ name: 'Season ticket loan', amount: 120, freq: 'monthly', cat: 'Debt', end: '2027-03-31' }], subs: [{ name: 'Trial', amount: 10, freq: 'monthly', end: '2026-12-01' }] });
    var a = MP.totals(s, '2026-12-15'); eq(a.out, 12000, 'loan counts, expired trial does not');
    eq(MP.totals(s, '2027-03-31').out, 12000, 'still counts on its last day'); eq(MP.totals(s, '2027-04-01').out, 0, 'gone the day after');
    eq(MP.totals(s).out, 13000, 'without a date, nothing is excluded');
  });
  test('End dates', 'Next payment, upcoming and cash flow all stop at the end date', function () {
    var i = { due: '2026-12-10', freq: 'monthly', amount: 50, end: '2027-02-15' };
    eq(MP.nextDue(i, '2027-02-09'), '2027-02-10', 'last payment is still shown'); eq(MP.nextDue(i, '2027-02-11'), null, 'the next one would be after the end date');
    var s = MP.normState({ income: [], expenses: [{ name: 'Gym', amount: 50, freq: 'monthly', due: '2026-12-10', end: '2027-02-15', cat: 'Other' }, { name: 'Food', amount: 310, freq: 'monthly', end: '2027-01-15', cat: 'Bills' }], subs: [] });
    eq(MP.upcoming(s, '2026-12-01', 120).map(function (x) { return x.date; }).filter(function (d) { return d > '2027-02-01'; }).join(','), '2027-02-10', 'upcoming stops');
    var cf = MP.cashflow(s, '2026-12-01', 4); eq(cf[2].out, 5000, 'February: the gym is paid on the 10th, before it ends'); eq(cf[3].out, 0, 'March has nothing');
  });
  test('End dates', 'Undated amounts are spread up to the end date, not beyond', function () {
    var s = MP.normState({ income: [], expenses: [{ name: 'Food', amount: 310, freq: 'monthly', end: '2027-01-15', cat: 'Bills' }], subs: [] });
    var cf = MP.cashflow(s, '2026-12-01', 3);
    eq(cf[0].out, 31000, 'December in full'); eq(cf[1].out, Math.round(31000 * 15 / 31), 'half of January'); eq(cf[2].out, 0, 'nothing after');
  });
  test('End dates', 'Ending soon lists what stops and what it does to your month', function () {
    var s = MP.normState({ income: [{ name: 'Contract', amount: 2000, freq: 'monthly', end: '2027-02-28' }], expenses: [{ name: 'Loan', amount: 120, freq: 'monthly', cat: 'Debt', end: '2027-03-31' }, { name: 'Far', amount: 5, freq: 'monthly', cat: 'Other', end: '2028-01-01' }], subs: [] });
    var e = MP.endingSoon(s, '2026-12-17', 120);
    eq(e.map(function (x) { return x.item.name + ':' + x.effect; }).join(','), 'Contract:-200000,Loan:12000'); eq(e[1].from, '2027-04-01');
  });
  test('Tax year', 'The tax year turns over on 6 April', function () {
    eq(MP.taxYear('2027-04-05').label, '2026/27'); eq(MP.taxYear('2027-04-06').label, '2027/28'); eq(MP.taxYear('2026-12-17').end, '2027-04-05'); eq(MP.taxYear('2026-12-17').daysLeft, 109);
  });
  test('ISA', 'Planned payments to 5 April use real dates when set and an even spread when not', function () {
    var dated = { amount: 100, freq: 'monthly', due: '2026-12-28' }, undated = { amount: 100, freq: 'monthly' };
    eq(MP.plannedBetween(dated, '2026-12-17', '2027-04-05'), 40000, 'Dec, Jan, Feb, Mar payments');
    eq(MP.plannedBetween(undated, '2026-12-17', '2027-04-05'), Math.round(120000 * 109 / 365), 'spread over the days left');
    eq(MP.plannedBetween({ amount: 100, freq: 'monthly', due: '2026-12-28', end: '2027-01-31' }, '2026-12-17', '2027-04-05'), 20000, 'stops at the end date');
  });
  test('ISA', 'Allowance used = paid so far + planned, with the Lifetime ISA bonus and limit checks', function () {
    var s = MP.normState({ income: [], subs: [], expenses: [
      { id: 'a', name: 'LISA', amount: 300, freq: 'monthly', due: '2026-12-28', cat: 'Savings', isa: 'lisa' },
      { id: 'b', name: 'Cash ISA', amount: 100, freq: 'monthly', due: '2026-12-28', cat: 'Savings', isa: 'cash' }],
      isa: { paid: { '2026': { cash: 1000, ss: 2000, lisa: 3000 } } } });
    var r = MP.isaStatus(s, '2026-12-17');
    eq(r.rows.lisa.paid, 300000); eq(r.rows.lisa.planned, 120000); eq(r.rows.lisa.total, 420000); ok(r.lisaOver, 'Lifetime ISA over its £4,000');
    eq(r.lisaBonus, 100000, 'bonus capped at 25% of £4,000'); eq(r.total, 420000 + 140000 + 200000); eq(r.remaining, 2000000 - 760000); ok(!r.over);
    s.isa.paid['2026'].ss = 20000; ok(MP.isaStatus(s, '2026-12-17').over, 'over the overall allowance is flagged');
    eq(MP.isaStatus(s, '2027-04-10').rows.lisa.paid, 0, 'a new tax year starts with nothing paid in');
  });
  test('ISA', 'Allowances are editable, validated settings', function () {
    var i = MP.normIsa({ limit: 'abc', lisaLimit: -5, cashLimit: 12000, paid: { '2026': { cash: 5, x: 1 }, bad: {} } });
    eq(i.limit, 20000); eq(i.lisaLimit, 4000); eq(i.cashLimit, 12000); eq(i.paid['2026'].cash, 5); ok(!('bad' in i.paid));
    var r = MP.isaStatus(MP.normState({ income: [], expenses: [{ name: 'c', amount: 1000, freq: 'monthly', due: '2026-12-28', cat: 'Savings', isa: 'cash' }], subs: [], isa: { cashLimit: 2000 } }), '2026-12-17');
    ok(r.cashOver, 'optional cash ISA sub-limit is checked when set');
  });
  test('Runway', 'Months of spending your cash would cover, from the latest recorded balances', function () {
    var s = MP.normState({ income: [], subs: [], expenses: [{ name: 'Rent', amount: 1000, freq: 'monthly', cat: 'Housing' }, { name: 'Pot', amount: 500, freq: 'monthly', cat: 'Savings' }],
      accounts: [{ id: 'c', name: 'Current', type: 'current', balances: [{ date: '2026-12-01', amount: 1000 }] }, { id: 's', name: 'Saver', type: 'savings', balances: [{ date: '2026-09-01', amount: 2000 }, { date: '2026-12-10', amount: 3000 }] },
        { id: 'i', name: 'Shares', type: 'ssisa', balances: [{ date: '2026-12-10', amount: 9000 }] }, { id: 'l', name: 'LISA', type: 'lisa', balances: [{ date: '2026-12-10', amount: 4000 }] }] });
    var r = MP.cashRunway(s, '2026-12-17'); eq(r.cash, 400000, 'only cash accounts, latest balance'); eq(r.spend, 100000, 'savings contributions are not spending'); eq(r.months, 4);
    ok(!r.stale); ok(MP.cashRunway(s, '2027-02-20').stale, 'old balances are flagged'); eq(MP.cashRunway(MP.normState({ income: [], expenses: [], subs: [] }), '2026-12-17').months, null);
  });
  test('Data', 'End dates, ISA choices and settings survive normalising and syncing', function () {
    var s = MP.normState({ income: [], subs: [], expenses: [{ id: 'e', name: 'x', amount: 1, freq: 'monthly', cat: 'Savings', end: '2027-03-31', isa: 'lisa', future: 1 }], isa: { limit: 18000, paid: { '2026': { lisa: 100 } } } });
    eq(s.expenses[0].end, '2027-03-31'); eq(s.expenses[0].isa, 'lisa'); eq(s.expenses[0].future, 1); eq(s.isa.limit, 18000);
    eq(MP.canonical(MP.normState(MP.clone(s))), MP.canonical(s), 'stable');
  });

  /* ---------- runner ---------- */
  function run() {
    document.title = 'Self-test: My monthly picture';
    document.body.className = 'selftest';
    document.body.innerHTML = '<main class="main st-main"><div class="wrap"><div class="page-h"><div><h1>Self-test</h1><p class="lede">Version ' + MP.VERSION + '. Runs in memory against a simulated GitHub. Your saved numbers and sync settings are not read or changed.</p></div></div><div class="card"><div id="stSummary" class="st-summary">Running…</div><div id="stOut"></div></div></div></main>';
    var out = document.getElementById('stOut'), results = [], i = 0, started = Date.now();
    function next() {
      if (i >= tests.length) {
        var failed = results.filter(function (r) { return !r.ok; }).length;
        document.getElementById('stSummary').innerHTML = (failed ? '<span class="neg">' + failed + ' of ' + results.length + ' checks failed</span>' : '<span class="pos">All ' + results.length + ' checks passed</span>') + ' <span class="mu">in ' + ((Date.now() - started) / 1000).toFixed(1) + ' seconds</span>';
        window.__selftest = { total: results.length, failed: failed, results: results };
        return;
      }
      var t = tests[i++];
      Promise.resolve().then(t.fn).then(function () { return null; }, function (e) { return e; }).then(function (e) {
        results.push({ group: t.group, name: t.name, ok: !e, error: e ? String(e.message || e) : '' });
        var row = document.createElement('div'); row.className = 'st-row';
        row.innerHTML = '<span class="st-mark ' + (e ? 'neg' : 'pos') + '">' + (e ? 'Failed' : 'Passed') + '</span><span><b></b> <span class="mu"></span><span class="st-err neg"></span></span>';
        row.querySelector('b').textContent = t.group; row.querySelector('.mu').textContent = t.name;
        if (e) row.querySelector('.st-err').textContent = String(e.message || e);
        out.appendChild(row); next();
      });
    }
    next();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();

