  /* ---------- storage ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsRemove(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function lsJSON(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
  function testStorage() {
    try { localStorage.setItem('monthlyPicture.test', '1'); localStorage.removeItem('monthlyPicture.test'); }
    catch (e) { storageOk = false; }
  }
  function withIds(list) { return list.map(function (i) { i.id = MP.newId(); return i; }); }
  /* The sample touches every part of the app. Dates are relative to today so Coming up, Ending soon and the
     tax-year figures always have something to show. Sample history is flagged so it never mixes with real history. */
  function isoPlus(n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function monthKey(n) { var d = new Date(); d = new Date(d.getFullYear(), d.getMonth() + n, 1); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function sampleState() {
    var id = MP.newId, A = { cur: id(), sav: id(), cash: id(), ss: id(), lisa: id(), pen: id(), card: id(), loan: id() }, P = { holiday: id(), lisa: id() };
    function bal(arr) { return arr.map(function (v, k) { return { date: isoPlus(-30 * (arr.length - 1 - k) - 2), amount: v }; }); }
    var raw = {
      currency: 'GBP', sample: true,
      income: withIds([{ name: 'Salary', amount: 3835, freq: 'monthly', basis: 'gross', due: isoPlus(11) }]),
      deductions: withIds([
        { name: 'Income tax and NI', amount: 640, freq: 'monthly', cat: 'Tax and National Insurance' },
        { name: 'Workplace pension', amount: 195, freq: 'monthly', cat: 'Pension' },
        { name: 'Student loan', amount: 100, freq: 'monthly', cat: 'Student loan' },
        { name: 'Season ticket loan', amount: 50, freq: 'monthly', cat: 'Other deduction', end: isoPlus(75) }
      ]),
      expenses: [
        { id: id(), name: 'Rent', amount: 1000, freq: 'monthly', cat: 'Housing', due: isoPlus(4) },
        { id: id(), name: 'Council tax', amount: 165, freq: 'monthly', cat: 'Bills', due: isoPlus(15) },
        { id: id(), name: 'Energy and water', amount: 135, freq: 'monthly', cat: 'Bills', due: isoPlus(19) },
        { id: id(), name: 'Car finance', amount: 210, freq: 'monthly', cat: 'Transport', due: isoPlus(8) },
        { id: id(), name: 'Car insurance', amount: 540, freq: 'yearly', cat: 'Insurance', due: isoPlus(26) },
        { id: id(), name: 'Phone and broadband', amount: 58, freq: 'monthly', cat: 'Bills', due: isoPlus(22), end: isoPlus(100) },
        { id: P.holiday, name: 'Holiday pot', amount: 100, freq: 'monthly', cat: 'Savings', due: isoPlus(12) },
        { id: P.lisa, name: 'Lifetime ISA', amount: 250, freq: 'monthly', cat: 'Savings', isa: 'lisa', due: isoPlus(13) },
        { id: id(), name: 'Cash ISA', amount: 100, freq: 'monthly', cat: 'Savings', isa: 'cash', due: isoPlus(14) },
        { id: id(), name: 'Stocks and shares ISA', amount: 200, freq: 'monthly', cat: 'Savings', isa: 'ss', due: isoPlus(13) }
      ],
      subs: withIds([
        { name: 'Streaming service', amount: 10.99, freq: 'monthly', due: isoPlus(6) },
        { name: 'Music', amount: 11.99, freq: 'monthly', due: isoPlus(9) },
        { name: 'Gym', amount: 32, freq: 'monthly', due: isoPlus(10) },
        { name: 'Delivery membership', amount: 95, freq: 'yearly', due: isoPlus(24) },
        { name: 'Cloud storage', amount: 2.99, freq: 'monthly', due: isoPlus(17) },
        { name: 'Old free trial', amount: 9.99, freq: 'monthly', end: isoPlus(-20) }
      ]),
      accounts: [
        { id: A.cur, name: 'Current account', type: 'current', balances: bal([1420, 1280, 1710, 1360, 1530, 1640]) },
        { id: A.sav, name: 'Easy-access saver', type: 'savings', balances: bal([2600, 2950, 3300, 3550, 3900, 4250]) },
        { id: A.cash, name: 'Cash ISA', type: 'isa', balances: bal([3000, 3180, 3350, 3520, 3700, 3880]) },
        { id: A.ss, name: 'Stocks and shares ISA', type: 'ssisa', balances: bal([6400, 6700, 6550, 7200, 7650, 8100]) },
        { id: A.lisa, name: 'Lifetime ISA', type: 'lisa', balances: bal([3900, 4150, 4400, 4650, 4900, 5150]) },
        { id: A.pen, name: 'Workplace pension', type: 'pension', balances: bal([13800, 14200, 14650, 15000, 15500, 15900]) },
        { id: A.card, name: 'Credit card', type: 'credit', balances: bal([420, 610, 380, 290, 330, 240]) },
        { id: A.loan, name: 'Student loan', type: 'otherdebt', balances: bal([31400, 31350, 31300, 31250, 31200, 31150]) }
      ],
      goals: [
        { id: id(), name: 'Emergency fund', target: 6000, account: A.sav, monthly: 150, targetDate: isoPlus(420) },
        { id: id(), name: 'Holiday', target: 2400, saved: 950, savedAt: isoPlus(-2), planItem: P.holiday, targetDate: isoPlus(270) },
        { id: id(), name: 'House deposit', target: 20000, account: A.lisa, planItem: P.lisa, targetDate: isoPlus(2000) },
        { id: id(), name: 'New laptop', target: 1200, saved: 1200 }
      ],
      targets: { spend: 55, save: 20, left: 15 },
      isa: { paid: {} }
    };
    raw.isa.paid[String(MP.taxYear(todayISO()).startYear)] = { cash: 1200, ss: 1500, lisa: 1000, asOf: isoPlus(-2) };
    var t = MP.totals(MP.normState(raw), todayISO()), spendAdj = [-9500, 4200, -2100, 7800, 1300, -3600], saveAdj = [-10000, -10000, 0, 0, 15000, 0];
    raw.history = spendAdj.map(function (adj, k) {
      var spend = t.spend + adj, savings = t.savings + saveAdj[k];
      return { month: monthKey(k - 6), inc: t.inc, spend: spend, savings: savings, left: t.inc - spend - savings, ded: t.ded, pension: t.pension, sub: t.sub, byCat: MP.clone(t.byCat), sample: true };
    });
    return MP.stampDates(MP.normState(raw), todayISO());
  }
  function blankState(currency) {
    return MP.normState({
      currency: currency || 'GBP', sample: false,
      income: withIds([{ name: '', amount: '', freq: 'monthly' }]),
      expenses: withIds([{ name: '', amount: '', freq: 'monthly', cat: 'Housing' }]),
      subs: withIds([{ name: '', amount: '', freq: 'monthly' }]),
      deductions: []
    });
  }
  function loadLocal() {
    if (!storageOk) return { kind: 'nostorage' };
    var raw2 = lsGet(K.data);
    if (raw2 !== null) {
      var w;
      try { w = JSON.parse(raw2); } catch (e) { return { kind: 'unreadable', raw: raw2, source: 'current' }; }
      if (!isObj(w) || !MP.hasLists(w.state)) return { kind: 'unreadable', raw: raw2, source: 'current' };
      if (MP.isNewer(w) || MP.isNewer(w.state)) return { kind: 'newer', state: MP.normState(w.state), rev: w.rev | 0 };
      var st = MP.stampDates(MP.normState(w.state), todayISO());
      if (st.sample && !('sampleEdited' in w.state)) st.sampleEdited = true;   // saved before edits were tracked, so assume there are some
      return { kind: 'ok', state: st, rev: typeof w.rev === 'number' ? w.rev : 0 };
    }
    var raw1 = lsGet(K.legacy);
    if (raw1 !== null) {
      var o;
      try { o = JSON.parse(raw1); } catch (e) { return { kind: 'unreadable', raw: raw1, source: 'previous' }; }
      if (!MP.hasLists(o)) return { kind: 'unreadable', raw: raw1, source: 'previous' };
      if (MP.isNewer(o)) return { kind: 'newer', state: MP.normState(o), rev: 0 };
      return { kind: 'migrate', state: MP.stampDates(MP.normState(Object.assign({}, o, { sampleEdited: !!o.sample })), todayISO()), raw: raw1 };
    }
    return { kind: 'empty' };
  }
  function writeData() {
    if (!storageOk) return false;
    var text = JSON.stringify({ schemaVersion: MP.SCHEMA, rev: rev, savedAt: new Date().toISOString(), state: state });
    if (lsSet(K.data, text)) { refreshMySpace(); return true; }
    var snaps = loadSnaps();                         // storage full: make room by dropping the oldest saved copies
    while (snaps.length > 3) {
      snaps = snaps.slice(0, Math.ceil(snaps.length / 2));
      lsSet(K.snaps, JSON.stringify(snaps));
      if (lsSet(K.data, text)) { refreshMySpace(); return true; }
    }
    storageOk = false; $('#storageWarn').hidden = false; setStatus('bad', 'Not saving');
    return false;
  }
  /* whole: the entire dataset was just replaced. Any other save while the sample is showing means someone has typed into it. */
  function save(whole) {
    if (readOnly) return;
    if (state.sample && !whole && !state.sampleEdited) { state.sampleEdited = true; renderBanners(); }
    rev += 1;
    state.updatedAt = new Date().toISOString();    // shown to you only; sync never relies on it
    MP.recordHistory(state, todayISO());
    if (!writeData()) return;
    if (syncOn()) { setStatus(state.sample ? 'paused' : 'pending'); engine.changed(); } else setStatus('local');
  }

  /* ---------- saved copies (snapshots) ---------- */
  function loadSnaps() { var a = lsJSON(K.snaps); return Array.isArray(a) ? a.filter(function (s) { return isObj(s) && isObj(s.state); }) : []; }
  function takeSnapshot(reason, st) {
    if (!storageOk || !st || !MP.hasLists(st)) return false;
    var snaps = loadSnaps();
    if (snaps.length && MP.compareKey(MP.normState(snaps[0].state)) === MP.compareKey(st)) return true;
    var t = totalsNow(MP.normState(MP.clone(st)));
    snaps.unshift({ id: MP.newId(), at: new Date().toISOString(), reason: reason, inc: t.inc, out: t.out, state: MP.clone(st) });
    snaps = snaps.slice(0, 30);
    while (snaps.length) {
      if (lsSet(K.snaps, JSON.stringify(snaps))) { refreshRecoveryStatus(); return true; }
      if (snaps.length === 1) return false;
      snaps.pop();
    }
    return false;
  }
  function dailySnapshot() {
    if (!state || MP.isPristine(state)) return;
    var snaps = loadSnaps(), today = new Date().toDateString();
    if (!snaps.some(function (s) { return new Date(s.at).toDateString() === today; })) takeSnapshot('Daily copy', state);
  }

