// Generated from src/app; npm run build.
(function () {
  'use strict';
  if (location.hash === '#selftest') return;          // the self-test runs instead of the app

  var K = {
    data: 'monthlyPicture.v2.data', legacy: 'monthlyPicture.v1', snaps: 'monthlyPicture.v2.snapshots',
    meta: 'monthlyPicture.v2.syncMeta', mig: 'monthlyPicture.v2.migration', sync: 'monthlyPicture.sync',
    theme: 'monthlyPicture.theme', pass: 'monthlyPicture.v2.pass', lock: 'monthlyPicture.v2.syncLock',
    unreadable: 'monthlyPicture.v2.unreadable', oldUnreadable: 'monthlyPicture.v1.unreadable'
  };
  var SYMBOLS = { GBP: '£', EUR: '€', USD: '$' };
  var FREQ = MP.FREQ, EXP_CATS = MP.EXP_CATS;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  var isObj = MP.isObj;

  var state, rev = 0, storageOk = true, readOnly = false, readOnlyReason = '', memPass = null, cfg = null, engine = null;
  var tabId = MP.newId(), myspace = null, paymentFeed = null;
  function refreshMySpace() { if (myspace) myspace.refresh(); if(paymentFeed)paymentFeed.refresh(); }
  function initMySpace() {
    myspace = MoneyMapMySpace.createMySpace({appId:'money-map',widgets:['next-reminder'],dataKey:K.data,configKey:K.sync,accountId:function(){try{var c=JSON.parse(localStorage.getItem(K.sync)||'{}');return JSON.stringify([c.repo||'',!!c.token]);}catch{return ''; }},readContents:function(){
      var saved = loadLocal();
      if (saved.kind !== 'ok' || saved.state.sample) return null;
      return MoneyMapMySpace.reminderContents(MP.upcoming(saved.state,todayISO(),7));
    }});
  }

  function paintPaymentFeed(result) {
    if(!paymentFeed)return;
    var box=$('#calendar-feed-share'),detail=$('#calendar-feed-detail'),note=$('#calendar-feed-status');
    box.checked=paymentFeed.enabled();box.disabled=!paymentFeed.supported&&!box.checked;
    detail.checked=paymentFeed.detailEnabled();detail.disabled=!box.checked||(!paymentFeed.supported&&!detail.checked);
    note.textContent=result&&!result.ok?'Calendar feed unavailable ('+result.reason+'). No new events published.':
      !box.checked?'Sharing is off.':result?.reason==='no-data'?'Sharing is enabled, but there is no eligible saved data.':result?.reason==='detail-unavailable'?'Payment days shared, but details are unavailable.':detail.checked?'Sharing payment days and optional details on this device.':'Sharing scheduled payment days on this device.';
  }
  function revokePaymentFeed(){if(paymentFeed)paymentFeed.change(false);}
  function initPaymentFeed(){
    var hosted=location.protocol==='https:'||(location.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname));
    paymentFeed=MoneyMapEventFeed.createPaymentPublisher({hosted,today:todayISO,readSchedule:function(date,withDetails){
      var saved=loadLocal();
      if(readOnly||saved.kind!=='ok'||saved.state.sample)return null;
      return MoneyMapEventFeed.paymentSchedule(MP,saved.state,date,withDetails);
    },onStatus:paintPaymentFeed});
    var box=$('#calendar-feed-share');
    box.addEventListener('change',function(){var value=box.checked;box.disabled=true;$('#calendar-feed-detail').disabled=true;paymentFeed.change(value);});
    $('#calendar-feed-detail').addEventListener('change',function(){var detail=this;detail.disabled=true;paymentFeed.changeDetail(detail.checked);});
    window.addEventListener('focus',function(){paymentFeed.refresh();});
    document.addEventListener('visibilitychange',function(){if(!document.hidden)paymentFeed.refresh();});
    window.addEventListener('storage',function(e){
      if(e.key===K.sync){revokePaymentFeed();return;}
      if(e.key===null||e.key===K.data||e.key===MoneyMapEventFeed.PAYMENT_FEED_PREF||e.key===MoneyMapEventFeed.PAYMENT_DETAIL_PREF)paymentFeed.refresh();
    });
    if(hosted)window.setInterval(function(){if(!document.hidden)paymentFeed.refresh();},300000);
    paintPaymentFeed();if(hosted)paymentFeed.refresh();
    else $('#calendar-feed-status').textContent='Calendar sharing requires the hosted app on the same origin.';
  }

  /* ---------- formatting (all money is held in pence) ---------- */
  function cur() { return SYMBOLS[state && state.currency] ? state.currency : 'GBP'; }
  function fmt(p) {
    try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur(), minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p / 100); }
    catch (e) { return SYMBOLS[cur()] + (p / 100).toFixed(2); }
  }
  function fmtK(p) {
    var n = p / 100, a = Math.abs(n), s = SYMBOLS[cur()];
    if (a >= 1000) return (n < 0 ? '-' : '') + s + (a >= 10000 ? Math.round(a / 1000) : (a / 1000).toFixed(1).replace(/\.0$/, '')) + 'k';
    return (n < 0 ? '-' : '') + s + Math.round(a);
  }
  function pctS(x) { if (!isFinite(x)) return ''; var p = x * 100; return p > 0 && p < 1 ? '<1%' : Math.round(p) + '%'; }
  function when(iso) {
    if (!iso) return 'an unknown time';
    var d = new Date(iso);
    return isNaN(d) ? 'an unknown time' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }


  var statusReporter = null, reportSync = 'unknown';
  function recoveryMetadata() {
    var exported = state && !state.sample && state.lastBackup;
    var date = exported && Number.isFinite(Date.parse(exported)) ? new Date(exported).toISOString() : null;
    return {sync:reportSync,recovery:!storageOk||readOnly?'error':loadSnaps().length?'available':'none',exportRequestedAt:date};
  }
  function paintRecoverySharing(result) {
    if(!statusReporter)return;
    var box=$('#recovery-share'),note=$('#recovery-share-status');
    if(!box||!note)return;
    box.checked=statusReporter.enabled();box.disabled=!statusReporter.supported&&!box.checked;
    note.textContent=result&&!result.ok?'Status sharing unavailable. Check browser storage and Web Locks.':box.checked?'Status sharing enabled on this device.':'Status sharing is off.';
  }
  function refreshRecoveryStatus() {
    if(statusReporter) statusReporter.refresh(recoveryMetadata).then(paintRecoverySharing);
  }
  function initRecoveryStatus() {
    if(location.protocol==='file:')return;
    statusReporter=MySpaceRecoveryStatus.reporter('money-map');
    var box=$('#recovery-share');
    box.addEventListener('change',function(){statusReporter.change(box.checked,recoveryMetadata).then(paintRecoverySharing);});
    window.addEventListener('focus',refreshRecoveryStatus);
    window.addEventListener('storage',function(e){if(e.key===null||e.key===MySpaceRecoveryStatus.pref('money-map')){paintRecoverySharing();refreshRecoveryStatus();}});
    paintRecoverySharing();
  }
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

  /* ---------- rendering: outputs ---------- */
  var SVG_O = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">';
  var ICON_X = SVG_O + '<path d="M18 6 6 18M6 6l12 12"/></svg>';
  var ICON_SUN = SVG_O + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var ICON_MOON = SVG_O + '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  var ICON_OPTS = SVG_O + '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>';
  var detailsOpen = {};
  var ISA_SHORT = { cash: 'Cash ISA', ss: 'Shares ISA', lisa: 'LISA' };
  function fmtEnd(iso) { var d = MP.parseISO(iso), t = MP.parseISO(todayISO()); if (!d || !t) return ''; var gap = Math.abs(Date.UTC(d.y, d.m - 1, d.d) - Date.UTC(t.y, t.m - 1, t.d)) / 864e5; return fmtDay(iso, gap > 330); }
  var ICON_SYNC = SVG_O + '<path d="M21 12a9 9 0 0 0-15-6.7L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15 6.7l3-2.7"/><path d="M16 16h5v5"/></svg>';

  /* Chart palette: [deep, light] pairs used for gradients. Gold is reserved for unallocated money. */
  var CAT = {
    Housing: ['#3E6FA8', '#7AA6D6'], Bills: ['#5F9478', '#9FD4B3'], Transport: ['#2C8A84', '#5EC0B6'], Insurance: ['#7F8A4E', '#AEB878'],
    Debt: ['#A85A55', '#E47C7C'], Savings: ['#27875A', '#65D6A0'], Other: ['#5E6E66', '#8FA096'], Subscriptions: ['#6E6596', '#A39BC8']
  };
  var SPEND = ['#4E8A6A', '#8CC5A3'];
  function grad(pair, dir) { return 'linear-gradient(' + (dir || '90deg') + ', ' + pair[0] + ', ' + pair[1] + ')'; }
  function moneyHTML(p) {
    var s = fmt(p), m = s.match(/^(.*?)([.,]\d{2})$/);
    return m ? '<span class="mi">' + esc(m[1]) + '</span><span class="md">' + esc(m[2]) + '</span>' : esc(s);
  }

  function segments(t) {
    var segs = EXP_CATS.filter(function (c) { return t.byCat[c] > 0; })
      .map(function (c) { return { key: c, label: c === 'Savings' ? 'Savings contributions' : c, value: t.byCat[c], pair: CAT[c] }; });
    if (t.sub > 0) segs.push({ key: 'Subscriptions', label: 'Subscriptions', value: t.sub, pair: CAT.Subscriptions });
    segs.sort(function (a, b) { return b.value - a.value; });
    if (t.left > 0) segs.push({ label: 'Unallocated', value: t.left, left: true });
    return segs;
  }
  function renderLede(t) {
    var issues = $('#issuesNote');
    issues.hidden = !t.issues;
    issues.textContent = t.issues === 1 ? '1 amount needs fixing and isn’t counted yet.' : t.issues + ' amounts need fixing and aren’t counted yet.';
  }
  function renderLive(t) {
    var over = t.left < 0, base = Math.max(t.inc, t.out), segs = [[t.spend, grad(SPEND, '180deg')], [t.savings, grad(CAT.Savings, '180deg')]];
    if (t.left > 0) segs.push([t.left, 'var(--g-gold-v)']);
    var bar = base > 0 ? segs.filter(function (s) { return s[0] > 0; }).map(function (s) { return '<i style="flex:' + (s[0] / base * 1000).toFixed(2) + ' 1 0;background:' + s[1] + '"></i>'; }).join('') : '<i class="empty"></i>';
    $('#live').innerHTML = '<div class="live-top"><div class="live-k' + (over ? ' neg' : '') + '">' + (over ? 'Overcommitted' : 'Unallocated') + ' each month</div><div class="live-v' + (over ? ' neg' : '') + '">' + moneyHTML(Math.abs(t.left)) + '</div></div>' +
      '<div class="split live-bar" aria-hidden="true">' + bar + '</div><dl class="live-rows"><div><dt>Income</dt><dd>' + esc(fmt(t.inc)) + '</dd></div><div><dt>Spending commitments</dt><dd>−' + esc(fmt(t.spend)) +
      '</dd></div><div><dt>Planned savings</dt><dd>−' + esc(fmt(t.savings)) + '</dd></div></dl>' +
      (t.issues ? '<p class="live-note">' + t.issues + (t.issues === 1 ? ' amount isn’t' : ' amounts aren’t') + ' counted until fixed.</p>' : '') + '<p class="live-foot">Monthly averages. Changes save as you type.</p>';
  }
  function pctOf(v, base) { return base > 0 ? Math.min(100, v / base * 100) : 0; }
  var HERO = { spend: ['#78B796', '#A9D9BF'], save: ['#47C896', '#86E8BD'], left: ['#D6B263', '#EBD18F'] };
  function renderKpis(t) {
    var any = t.inc > 0 || t.out > 0, over = t.left < 0, base = Math.max(t.inc, t.out);
    var parts = [{ key: 'spend', label: 'Spending commitments', v: t.spend }, { key: 'save', label: 'Planned savings', v: t.savings }];
    if (t.left > 0) parts.push({ key: 'left', label: 'Unallocated', v: t.left });
    var share = function (v) { return t.inc > 0 ? pctS(v / t.inc) : ''; };
    var split = base > 0 ? parts.filter(function (x) { return x.v > 0; }).map(function (x) {
      var p = x.v / base, txt = p >= 0.16 ? '<b>' + share(x.v) + '</b><span class="amt">' + esc(fmt(x.v)) + '</span>' : (p >= 0.07 && share(x.v) ? '<b>' + share(x.v) + '</b>' : '');
      return '<i style="flex:' + (p * 1000).toFixed(2) + ' 1 0;background:' + grad(HERO[x.key]) + '" tabindex="0" aria-label="' + esc(x.label + ': ' + fmt(x.v)) +
        '" data-tip="' + esc(x.label) + '|' + esc(fmt(x.v)) + ' a month on average|' + share(x.v) + ' of income">' + txt + '</i>';
    }).join('') : '<i class="empty"></i>';
    if (over && t.inc > 0) split += '<span class="marker" style="left:calc(100% * ' + (t.inc / base).toFixed(4) + ' - 1px)" aria-hidden="true"></span>';
    var figCls = !any ? 'muted' : (over ? 'neg' : '');
    var sub = !any ? 'Add your income and commitments below to see what’s left each month.'
      : (over ? 'You’re committing <b>' + esc(fmt(-t.left)) + '</b> a month more than comes in, <b>' + esc(fmt(-t.leftA)) + '</b> over a year.'
        : (t.inc > 0 ? '<b>' + pctS(t.left / t.inc) + '</b> of income, ' : '') + '<b>' + esc(fmt(t.leftA)) + '</b> a year');
    function row(label, color, pct, value, cls) {
      return '<div class="plan-row' + (cls ? ' ' + cls : '') + '"><span class="plan-k">' + (color ? '<i style="background:' + color + '"></i>' : '') + esc(label) + '</span><span class="plan-pct">' + pct + '</span><span class="plan-v">' + value + '</span></div>';
    }
    var plan = '<div class="hero-plan"><div class="plan-title">This month’s plan <span>monthly averages</span></div>' +
      row(t.ded ? 'Take-home pay' : 'Income', '', '', esc(fmt(t.inc)), 'inc') +
      row('Spending commitments', HERO.spend[1], share(t.spend), esc(fmt(t.spend))) +
      row('Planned savings', HERO.save[1], share(t.savings), esc(fmt(t.savings))) +
      row(over ? 'Overcommitted' : 'Unallocated', over ? '#E47C7C' : HERO.left[1], over ? '' : share(t.left), esc(fmt(Math.abs(t.left))), over ? 'res neg' : 'res') +
      '<p class="plan-note">' + (t.ded ? esc(fmt(t.ded)) + ' a month is taken from your pay first. ' : '') + 'Planned savings rate ' + (t.inc > 0 ? pctS(t.savings / t.inc) : '0%') +
      (t.pension && t.payBefore > 0 ? ', or ' + pctS((t.savings + t.pension) / t.payBefore) + ' of pay before deductions including pension' : '') + '.</p></div>';
    $('#kpis').innerHTML = '<section class="hero" aria-labelledby="heroLabel"><div class="hero-main"><span class="hero-label' + (over ? ' neg' : '') + '" id="heroLabel">' + (over ? 'Overcommitted each month' : 'Unallocated each month') + '</span>' +
      '<div class="hero-fig ' + figCls + '">' + moneyHTML(Math.abs(t.left)) + '</div><p class="hero-sub" id="heroYear">' + sub + '</p></div>' + plan +
      '<div class="hero-bar"><div class="split" role="group" aria-label="How your income is allocated">' + split + '</div></div></section>';
  }
  function pct1(x) { if (!isFinite(x)) return ''; var p = x * 100; return p > 0 && p < 0.05 ? '<0.1%' : p.toFixed(1) + '%'; }
  function renderAlloc(t) {
    var segs = segments(t), total = sum(segs.map(function (s) { return s.value; })), base = t.inc > 0 ? t.inc : t.out, over = t.left < 0;
    $('#allocTotal').innerHTML = '<b>' + esc(fmt(t.out)) + '</b> allocated';
    var bar = $('#allocBar'), rows = $('#allocRows');
    if (!total) {
      bar.innerHTML = '<i class="empty"></i>';
      rows.innerHTML = '<li class="alloc-empty"><p class="empty-msg">Add your income and outgoings and your month will be broken down here.</p></li>';
      return;
    }
    bar.innerHTML = segs.map(function (s) {
      return '<i style="flex:' + (s.value / total * 1000).toFixed(2) + ' 1 0;background:' + (s.left ? 'var(--g-gold-soft)' : grad(s.pair)) + '" tabindex="0" aria-label="' + esc(s.label + ': ' + fmt(s.value)) +
        '" data-tip="' + esc(s.label) + '|' + esc(fmt(s.value)) + ' a month on average|' + pct1(s.value / total) + ' of the bar"></i>';
    }).join('');
    rows.innerHTML = segs.map(function (s) {
      return '<li class="alloc-row' + (s.left ? ' gold' : '') + '"><i class="alloc-sw" style="background:' + (s.left ? 'var(--g-gold-soft)' : grad(s.pair)) + '"></i><span class="alloc-name">' + esc(s.label) + '</span>' +
        '<span class="alloc-amt">' + esc(fmt(s.value)) + '</span><span class="alloc-pct">' + (base > 0 ? pct1(s.value / base) : '') + '</span></li>';
    }).join('') + (over ? '<li class="alloc-row neg"><i class="alloc-sw" style="background:var(--neg)"></i><span class="alloc-name">Overcommitted</span><span class="alloc-amt">' + esc(fmt(-t.left)) + '</span><span class="alloc-pct"></span></li>' : '');
  }
  function barsHTML(items, key) {
    var max = Math.max.apply(null, items.map(function (i) { return i[key]; }));
    return '<div class="hbars">' + items.map(function (i) {
      var v = i[key];
      return '<div class="hbar"><span class="hbar-name" title="' + esc(i.n || 'Untitled') + '">' + esc(i.n || 'Untitled') + '</span>' +
        '<span class="hbar-track" aria-hidden="true"><i style="width:' + Math.max(v / max * 100, 2).toFixed(1) + '%;background:' + grad(i.pair) + '"></i></span>' +
        '<span class="hbar-val">' + esc(fmt(v)) + '</span></div>';
    }).join('') + '</div>';
  }
  function renderCosts() {
    var items = liveList(state.expenses).map(function (e) { return { n: e.name, m: MP.line(e).monthly, pair: CAT[MP.groupOf(e)] }; })
      .concat(liveList(state.subs).map(function (s) { return { n: s.name, m: MP.line(s).monthly, pair: CAT.Subscriptions }; }))
      .filter(function (i) { return i.m > 0; }).sort(function (a, b) { return b.m - a.m; }).slice(0, 5);
    $('#costBars').innerHTML = items.length ? barsHTML(items, 'm') : '<p class="empty-msg">Add a bill or expense and it will show up here.</p>';
  }
  function renderSubs(t) {
    var items = liveList(state.subs).map(function (s) { return { n: s.name, y: MP.line(s).annual, pair: CAT.Subscriptions }; })
      .filter(function (i) { return i.y > 0; }).sort(function (a, b) { return b.y - a.y; });
    $('#subsBig').innerHTML = t.sub > 0 ? '<div class="sub-fig">' + moneyHTML(t.subA) + '<small>/ year</small></div><div class="sub-mo">' + esc(fmt(t.sub)) + ' / month</div>' : '<div class="sub-mo">Nothing added yet</div>';
    $('#subBars').innerHTML = items.length ? barsHTML(items.slice(0, 4), 'y') + (items.length > 4 ? '<p class="up-more">And ' + (items.length - 4) + ' more.</p>' : '') : '<p class="empty-msg">Subscriptions show here as a cost per year, which is usually more telling than the monthly price.</p>';
    var ins = $('#subInsight');
    ins.hidden = !items.length;
    if (items.length) {
      ins.innerHTML = 'Your priciest is <b>' + esc(items[0].n || 'Untitled') + '</b> at ' + esc(fmt(items[0].y)) + ' a year.' +
        (t.inc > 0 ? ' Together, subscriptions take <b>' + pctS(t.sub / t.inc) + '</b> of your income.' : '');
    }
  }
  function niceTicks(lo, hi, n) {
    var range = (hi - lo) || 1, rough = range / n, mag = Math.pow(10, Math.floor(Math.log(rough) / Math.LN10)), r = rough / mag;
    var step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
    var out = [], v = Math.floor(lo / step) * step, end = Math.ceil(hi / step) * step;
    for (; v <= end + step / 2; v += step) out.push(Math.round(v));
    return out;
  }
  function renderPanelTotals(t) {
    $('#total-income').innerHTML = '<b>' + esc(fmt(t.inc)) + '</b> take-home a month' + (t.dedApplied ? ' (' + esc(fmt(t.gross + t.net)) + ' before deductions)' : '');
    $('#total-deductions').innerHTML = t.ded ? '<b>' + esc(fmt(t.ded)) + '</b> a month' + (t.dedApplied ? '' : ', for reference') : '';
    $('#total-expenses').innerHTML = '<b>' + esc(fmt(t.exp)) + '</b> a month on average';
    $('#total-subs').innerHTML = '<b>' + esc(fmt(t.sub)) + '</b> a month on average, ' + esc(fmt(t.subA)) + ' a year';
  }
  /* Only the view on screen is redrawn after a change; the others are drawn when you open them. */
  function currentView() { var v = 'overview'; ['overview', 'plan', 'goals', 'networth', 'insights', 'preferences'].forEach(function (x) { var el = $('#view-' + x); if (el && !el.hidden) v = x; }); return v; }
  function renderOutputs() {
    var t = totalsNow(state), v = currentView();
    renderLede(t); renderPanelTotals(t);
    if (v === 'overview') { renderKpis(t); renderAlloc(t); renderCosts(); renderSubs(t); renderProjection(); renderUpcoming(); renderEnding(); renderGoals(); renderOvCards(); }
    else if (v === 'plan') { renderLive(t); renderDeductions(t); }
    else if (v === 'goals') { renderGoals(); renderIsaCard(); }
    else if (v === 'networth') { renderNetWorth(); renderNwRunway(); }
    else if (v === 'insights') renderInsights(t);
  }

  function renderBanners() {
    $('#sampleBanner').hidden = !state.sample || readOnly;
    if (state.sample) {
      var back = !!snapById(state.returnTo), edited = state.sampleEdited;
      $('#sampleText').textContent = back ? 'You’re looking at made-up sample figures. Your own numbers are saved on this device, and nothing here is synced.' + (edited ? ' Your changes to the sample aren’t kept unless you choose to.' : '')
        : edited ? 'You’ve changed some of these sample figures. Keep them to make them your own, or clear them to start fresh. Until you keep them, they aren’t synced or added to your history.'
        : 'You’re looking at made-up sample figures, including balances, goals and past months, so you can see how everything works. Clear them to start with your own numbers.';
      $('#bannerReturn').hidden = !back; $('#bannerClear').hidden = back; $('#bannerKeep').hidden = back && !edited;
      $('#bannerClear').classList.toggle('primary', !edited); $('#bannerKeep').classList.toggle('primary', edited && !back);
      $('#bannerKeep').textContent = edited ? 'Keep these as mine' : 'Keep and edit these';
    }
    $('#storageWarn').hidden = storageOk;
    var ro = $('#readOnlyBanner');
    ro.hidden = !readOnly;
    if (readOnly) {
      $('#readOnlyText').textContent = readOnlyReason === 'newer'
        ? 'Your saved numbers were written by a newer version of this app, so this older page won’t change them. Open the latest version of the page to edit. Nothing has been changed.'
        : 'Your saved numbers couldn’t be read. Editing is paused until you choose how to recover them.';
      $('#readOnlyAction').hidden = readOnlyReason !== 'unreadable';
    }
    document.body.classList.toggle('is-readonly', readOnly);
  }
  function renderFooter() {
    var has = !state.sample && !MP.isPristine(state), days = state.lastBackup ? (Date.now() - new Date(state.lastBackup).getTime()) / 864e5 : null;
    $('#backupNote').textContent = (state.lastBackup ? 'Last backup: ' + new Date(state.lastBackup).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + '.' : 'No backup downloaded yet.') +
      ' Backups are checked before they download, and earlier versions are kept on this device automatically.';
    $('#backupNudge').hidden = !(has && (days === null || days > 30)) || readOnly;
    $('#backupNudgeText').textContent = days === null ? 'You haven’t downloaded a backup yet. Keep one somewhere private in case this browser’s data is cleared.' : 'Your last backup is over a month old. A fresh one takes a second.';
  }
  function renderSettings() {
    var on = syncOn(), dark = document.documentElement.dataset.theme !== 'light';
    $('#setSyncState').textContent = on ? 'Connected to ' + cfg.repo + '. ' + (cfg.pass ? 'The passphrase is remembered on this device.' : 'You’ll be asked for the passphrase once per session.')
      : 'Not set up. Sync keeps your phone and computer in step, with everything encrypted before it leaves the device.';
    $('#setSyncBtn').innerHTML = ICON_SYNC + (on ? 'Manage sync' : 'Set up sync');
    $('#appVersion').textContent = 'Version ' + MP.VERSION + '. Check this matches on every device you use.';
    $('#themeDark').setAttribute('aria-pressed', String(dark)); $('#themeLight').setAttribute('aria-pressed', String(!dark));
    if (state) $('#currency').value = cur();
    if (myspace) myspace.paint();
  }

  /* ---------- rendering: editable rows ---------- */
  function makeSelect(options, value, unknownLabel) {
    var s = document.createElement('select');
    var known = options.some(function (o) { return o[0] === value; });
    if (!known && value) options = options.concat([[value, unknownLabel || value]]);
    options.forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; s.appendChild(op); });
    s.value = value;
    return s;
  }
  function changed() { save(); renderOutputs(); renderFooter(); }

  function makeRow(kind, item) {
    var row = document.createElement('div');
    row.className = 'row ' + kind;
    var label = function (what) { return (item.name ? item.name + ' ' : '') + what; };

    var name = document.createElement('input');
    name.type = 'text'; name.className = 'f-name'; name.value = item.name || ''; name.maxLength = MP.MAX_NAME;
    name.placeholder = { income: 'Salary', deductions: 'Income tax and NI', expenses: 'Rent', subs: 'Streaming' }[kind];

    var money = document.createElement('div'); money.className = 'money';
    var sym = document.createElement('span'); sym.className = 'sym'; sym.textContent = SYMBOLS[cur()];
    var amt = document.createElement('input');
    amt.type = 'text'; amt.inputMode = 'decimal'; amt.autocomplete = 'off'; amt.placeholder = '0.00';
    amt.value = item.amount === '' ? '' : String(item.amount);
    money.appendChild(sym); money.appendChild(amt);

    var freq = makeSelect(Object.keys(FREQ).map(function (k) { return [k, FREQ[k].label]; }), item.freq, 'Unrecognised (not counted)');
    var cat = null;
    if (kind === 'expenses') cat = makeSelect(EXP_CATS.map(function (c) { return [c, c]; }), item.cat, item.cat + ' (shown as Other)');
    else if (kind === 'deductions') cat = makeSelect(MP.DED_CATS.map(function (c) { return [c, c === 'Tax and National Insurance' ? 'Tax and NI' : c]; }), item.cat, item.cat);
    else if (kind === 'income') cat = makeSelect([['', 'Take-home'], ['gross', 'Before deductions']], item.basis || '', item.basis);
    var mon = document.createElement('div'); mon.className = 'mon';
    var due = document.createElement('input'); due.type = 'date'; due.className = 'f-due'; due.value = MP.parseISO(item.due) ? item.due : '';
    var del = document.createElement('button'); del.type = 'button'; del.className = 'x'; del.innerHTML = ICON_X;
    var act = document.createElement('div'); act.className = 'rowact';
    var dtl = document.createElement('button'); dtl.type = 'button'; dtl.className = 'dtl'; dtl.innerHTML = ICON_OPTS; dtl.setAttribute('aria-expanded', detailsOpen[item.id] ? 'true' : 'false');
    var extra = document.createElement('div'); extra.className = 'row-dtl'; extra.hidden = !detailsOpen[item.id];
    var endIn = document.createElement('input'); endIn.type = 'date'; endIn.value = MP.parseISO(item.end) ? item.end : '';
    var endClear = document.createElement('button'); endClear.type = 'button'; endClear.className = 'btn ghost sm'; endClear.textContent = 'Clear';
    var endF = document.createElement('label'); endF.className = 'dtl-f'; endF.appendChild(document.createTextNode('End date (optional)'));
    var endBox = document.createElement('span'); endBox.className = 'inl'; endBox.appendChild(endIn); endBox.appendChild(endClear); endF.appendChild(endBox);
    var isaSel = null, isaF = null;
    if (kind === 'expenses') {
      isaSel = makeSelect([['', 'Not an ISA']].concat(MP.ISA_KEYS.map(function (k) { return [k, MP.ISA_LABEL[k]]; })), item.isa || '', item.isa);
      isaF = document.createElement('label'); isaF.className = 'dtl-f'; isaF.appendChild(document.createTextNode('Counts towards')); isaF.appendChild(isaSel);
    }
    var hint = document.createElement('p'); hint.className = 'dtl-hint';
    var startIn = document.createElement('input'); startIn.type = 'date'; startIn.value = MP.parseISO(item.start) ? item.start : '';
    var startClear = document.createElement('button'); startClear.type = 'button'; startClear.className = 'btn ghost sm'; startClear.textContent = 'Clear';
    var startF = document.createElement('label'); startF.className = 'dtl-f'; startF.appendChild(document.createTextNode('Start date (optional)'));
    var startBox = document.createElement('span'); startBox.className = 'inl'; startBox.appendChild(startIn); startBox.appendChild(startClear); startF.appendChild(startBox);
    extra.appendChild(startF); extra.appendChild(endF); if (isaF) extra.appendChild(isaF); extra.appendChild(hint);
    var err = document.createElement('p'); err.className = 'row-err'; err.hidden = true;
    err.id = 'err-' + item.id; err.setAttribute('role', 'status');

    function labels() {
      name.setAttribute('aria-label', label('name').trim() || 'Name');
      amt.setAttribute('aria-label', label('amount'));
      freq.setAttribute('aria-label', label('frequency'));
      due.setAttribute('aria-label', label('payment date')); endIn.setAttribute('aria-label', label('end date')); startIn.setAttribute('aria-label', label('start date')); if (isaSel) isaSel.setAttribute('aria-label', label('counts towards'));
      dtl.setAttribute('aria-label', 'Options for ' + (item.name || 'this row') + (kind === 'expenses' ? ': start date, end date and ISA' : ': start and end dates'));
      if (cat) cat.setAttribute('aria-label', label(kind === 'income' ? 'pay type' : kind === 'deductions' ? 'deduction type' : 'group'));
      del.setAttribute('aria-label', 'Remove ' + (item.name || 'this row'));
    }
    function refresh() {
      var l = MP.line(item);
      var nd = MP.nextDue(item, todayISO());
      var endv = MP.parseISO(item.end) ? item.end : '', ph = MP.phase(item, todayISO()), ended = ph === 'ended', future = ph === 'future', bits = [];
      if (future) bits.push('starts ' + fmtEnd(item.start));
      if (nd && !future) bits.push('Next ' + fmtDay(nd)); if (endv) bits.push((ended ? 'ended ' : 'ends ') + fmtEnd(endv)); if (item.isa && ISA_SHORT[item.isa]) bits.push(ISA_SHORT[item.isa]);
      var tag = bits.join(', '); tag = tag.charAt(0).toUpperCase() + tag.slice(1);
      mon.innerHTML = (l.counted ? esc(fmt(l.monthly)) + '<span class="u"> a month on average</span>' : '') + (bits.length ? '<small>' + esc(tag) + '</small>' : '');
      row.classList.toggle('is-ended', ph !== 'live'); dtl.classList.toggle('has', !!endv || !!item.isa || !!MP.parseISO(item.start));
      hint.textContent = endv && item.start && item.start > endv ? 'The end date is before the start date, so this never counts.' : future ? 'Not counted in your totals until it starts.' : ended ? 'This has ended, so it no longer counts in your totals.' : endv ? 'Counted up to and including this date, then it stops.' : '';
      if (isaF) isaF.hidden = item.cat !== 'Savings';
      err.hidden = !l.issue; err.textContent = l.issue ? l.issue + ' Not counted until fixed.' : '';
      amt.classList.toggle('invalid', MP.parseAmount(item.amount).state === 'invalid');
      amt.setAttribute('aria-invalid', MP.parseAmount(item.amount).state === 'invalid' ? 'true' : 'false');
      if (!err.hidden) amt.setAttribute('aria-describedby', err.id); else amt.removeAttribute('aria-describedby');
    }
    labels(); refresh();
    if (readOnly) [name, amt, freq, cat, due, startIn, startClear, endIn, endClear, isaSel, del].forEach(function (el) { if (el) el.disabled = true; });

    name.addEventListener('input', function () { item.name = name.value.slice(0, MP.MAX_NAME); labels(); changed(); });
    amt.addEventListener('input', function () {
      var raw = amt.value, p = MP.parseAmount(raw);
      if (p.state === 'empty') item.amount = '';
      else if (p.state === 'ok') item.amount = p.pence / 100;
      else item.amount = raw;               // kept exactly as typed so nothing is lost; shown as needing a fix
      refresh(); changed();
    });
    freq.addEventListener('change', function () { item.freq = freq.value; refresh(); changed(); });
    due.addEventListener('change', function () { item.due = MP.parseISO(due.value) ? due.value : ''; refresh(); changed(); });
    if (cat) cat.addEventListener('change', function () {
      if (kind === 'income') { if (cat.value) item.basis = cat.value; else delete item.basis; }
      else { item.cat = cat.value; if (kind === 'expenses' && item.cat !== 'Savings' && item.isa) { delete item.isa; if (isaSel) isaSel.value = ''; } }
      refresh(); changed();
    });
    dtl.addEventListener('click', function () { var open = extra.hidden; extra.hidden = !open; dtl.setAttribute('aria-expanded', String(open)); if (open) { detailsOpen[item.id] = 1; startIn.focus(); } else delete detailsOpen[item.id]; });
    startIn.addEventListener('change', function () { item.start = MP.parseISO(startIn.value) ? startIn.value : ''; refresh(); changed(); });
    startClear.addEventListener('click', function () { startIn.value = ''; item.start = ''; refresh(); changed(); });
    endIn.addEventListener('change', function () { item.end = MP.parseISO(endIn.value) ? endIn.value : ''; refresh(); changed(); });
    endClear.addEventListener('click', function () { endIn.value = ''; item.end = ''; refresh(); changed(); });
    if (isaSel) isaSel.addEventListener('change', function () { if (isaSel.value) item.isa = isaSel.value; else delete item.isa; refresh(); changed(); });
    name.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); amt.focus(); } });
    amt.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var list = state[kind], idx = list.indexOf(item);
      if (idx === list.length - 1) addItem(kind);
      else { var names = $('#list-' + kind).querySelectorAll('.f-name'); if (names[idx + 1]) names[idx + 1].focus(); }
    });
    del.addEventListener('click', function () {
      var list = state[kind], idx = list.indexOf(item);
      if (idx < 0) return;
      settleIsa(item); list.splice(idx, 1);
      renderList(kind); changed();
      toast('Removed ' + (item.name ? '“' + item.name + '”' : 'the row') + '.', function () {
        state[kind].splice(Math.min(idx, state[kind].length), 0, item);
        renderList(kind); changed();
      });
    });
    row.appendChild(name); row.appendChild(money); row.appendChild(freq);
    if (cat) row.appendChild(cat);
    row.appendChild(due); row.appendChild(mon); act.appendChild(dtl); act.appendChild(del); row.appendChild(act); row.appendChild(extra); row.appendChild(err);
    return row;
  }
  function renderList(kind) {
    var host = $('#list-' + kind);
    host.innerHTML = '';
    if (!state[kind].length) {
      var p = document.createElement('p'); p.className = 'list-empty';
      p.textContent = 'Nothing here yet. Use the button below to add the first one.';
      host.appendChild(p);
    }
    state[kind].forEach(function (it) { host.appendChild(isCompact() ? makeCompactRow(kind, it) : makeRow(kind, it)); });
  }
  function renderPanels() { LISTS.forEach(renderList); }
  function addItem(kind) {
    if (readOnly) return;
    var it = MP.normItem({ name: '', amount: '', freq: 'monthly', cat: kind === 'expenses' ? 'Housing' : kind === 'deductions' ? 'Tax and National Insurance' : undefined }, kind);
    if (kind !== 'expenses' && kind !== 'deductions') delete it.cat;
    state[kind].push(it);
    renderList(kind); save(); renderOutputs(); renderFooter();
    if (isCompact()) { openEditor(kind, it, true); return; }
    var names = $('#list-' + kind).querySelectorAll('.f-name');
    if (names.length) names[names.length - 1].focus();
  }
  function renderAll() {
    renderPanels(); renderOutputs(); renderBanners(); renderFooter(); renderSettings(); refreshMySpace();
    Array.prototype.forEach.call(document.querySelectorAll('[data-add], #clearAll, #loadSample, #importJson, #addGoal, #addAcct, #updBal'), function (b) { b.disabled = readOnly; });
  }

  /* ---------- replace the whole dataset safely ---------- */
  function replaceState(next, reason, toastMsg) {
    var before = state;
    if (!MP.isPristine(before) && !readOnly && storageOk && !takeSnapshot(reason, before)) {
      toast('There isn’t room to keep a copy of your current numbers, so nothing was changed. Download a backup first, then try again.', null, 10000); return false;
    }
    var keepBackup = before ? before.lastBackup : null;
    state = MP.normState(MP.clone(next)); state.lastBackup = keepBackup; MP.stampDates(state, todayISO());
    if (readOnly && readOnlyReason === 'unreadable') { readOnly = false; readOnlyReason = ''; }
    save(true); renderAll();
    if (toastMsg) toast(toastMsg, function () { replaceState(before, 'Before undoing', null); });
    return true;
  }

  /* ---------- backup, restore, export ---------- */
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function stamp() { return new Date().toISOString().slice(0, 10); }
  function exportJson() {
    var iso = new Date().toISOString();
    MP.makeBackup(state, iso).then(function (text) {
      return MP.readBackup(text).then(function (res) {
        if (MP.compareKey(res.data) !== MP.compareKey(state)) throw new Error('mismatch');
        download('monthly-picture-backup-' + stamp() + '.json', text, 'application/json');
        state.lastBackup = iso; writeData(); renderFooter(); refreshRecoveryStatus();
        toast('Backup downloaded. It was checked and restores correctly. Keep it somewhere private.');
      });
    }).catch(function () { toast('The backup couldn’t be checked, so it wasn’t downloaded. Nothing has changed.'); });
  }
  function exportCsv() {
    var rows = [['Type', 'Name', 'Amount as entered', 'How often', 'Group', 'Per year', 'Monthly average', 'Counted', 'Payment date', 'Start date', 'End date', 'Counts towards']];
    function add(type, i) {
      var l = MP.line(i);
      rows.push([type, i.name, i.amount, FREQ[i.freq] ? FREQ[i.freq].label : i.freq, type === 'Expense' ? i.cat : '', (l.annual / 100).toFixed(2), (l.monthly / 100).toFixed(2), (l.counted && MP.live(i, todayISO())) ? 'Yes' : 'No', i.due || '', i.start || '', i.end || '', MP.ISA_LABEL[i.isa] || '']);
    }
    state.income.forEach(function (i) { add('Income', i); });
    state.expenses.forEach(function (i) { add('Expense', i); });
    state.subs.forEach(function (i) { add('Subscription', i); });
    state.deductions.forEach(function (i) { add('Taken from pay', i); });
    var csv = rows.map(function (r) {
      return r.map(function (c) {
        var s = String(c == null ? '' : c);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;      // stops spreadsheets treating text as a formula
        return '"' + s.replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');
    download('monthly-picture-' + stamp() + '.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
  }
  var pendingImport = null;
  function handleImport(file) {
    if (file.size > 5 * 1024 * 1024) { toast('That file is too large to be a backup from this app.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      MP.readBackup(String(reader.result)).then(openImportPreview, function (e) { toast(e.message, null, 10000); });
    };
    reader.onerror = function () { toast('That file couldn’t be read.'); };
    reader.readAsText(file);
  }
  function openImportPreview(res) {
    pendingImport = res;
    var t = totalsNow(res.data), n = res.data.income.length + res.data.expenses.length + res.data.subs.length;
    var fmtLabel = res.info.format === 'older' ? 'Older backup format (no checksum)' : (res.info.verified ? 'Current format, checksum verified' : 'Current format, checksum not checked');
    var rowsHtml = [
      ['File', fmtLabel], ['Made', res.info.exportedAt ? when(res.info.exportedAt) : 'Not recorded'], ['Entries', String(n)],
      ['Income', fmt(t.inc) + ' a month'], ['Allocated', fmt(t.out) + ' a month'], ['Unallocated', fmt(t.left) + ' a month']
    ];
    if (t.issues) rowsHtml.push(['Needs fixing', t.issues + ' amount' + (t.issues === 1 ? '' : 's') + ' won’t be counted']);
    $('#imSummary').innerHTML = rowsHtml.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('');
    $('#imNote').textContent = readOnly && readOnlyReason === 'newer'
      ? 'This page is read-only because your saved numbers come from a newer version of the app, so it can’t restore over them.'
      : 'Your current numbers will be replaced. A copy of them is kept under Earlier versions, and you can undo straight afterwards.';
    $('#imConfirm').disabled = readOnly && readOnlyReason === 'newer';
    $('#importDlg').showModal();
  }
  function confirmImport() {
    if (!pendingImport) return;
    var data = pendingImport.data; pendingImport = null;
    settle('#importDlg', '#imConfirm'); closeIf('#recoverDlg');
    data.sample = false;
    replaceState(data, 'Before restoring a backup', 'Backup restored.');
  }
  function closeIf(sel) { var d = $(sel); if (d && d.open) d.close(); }
  function clearAll() { if (!replaceState(blankState(cur()), 'Before clearing everything', 'Cleared. Add your own numbers below.')) return; $('#entry').scrollIntoView({ behavior: 'smooth' }); }

  /* ---------- earlier versions ---------- */
  function openSnapshots() {
    var snaps = loadSnaps(), list = $('#snapList');
    var raws = [K.unreadable, K.oldUnreadable].filter(function (k) { return lsGet(k) !== null; });
    if (!snaps.length && !raws.length) {
      list.innerHTML = '<p class="empty-msg">No earlier versions yet. A copy is kept automatically each day you use the app, and before anything replaces your numbers.</p>';
    } else {
      list.innerHTML = snaps.map(function (s) {
        return '<div class="snap"><div><b>' + esc(when(s.at)) + '</b><div class="mu">' + esc(s.reason || 'Saved copy') + '. ' +
          esc(fmt(s.inc || 0)) + ' in, ' + esc(fmt(s.out || 0)) + ' allocated a month</div></div><div class="snap-actions">' +
          '<button class="btn" type="button" data-snap-dl="' + esc(s.id) + '">Download</button>' +
          '<button class="btn" type="button" data-snap-restore="' + esc(s.id) + '"' + (readOnly && readOnlyReason === 'newer' ? ' disabled' : '') + '>Restore</button></div></div>';
      }).join('') + raws.map(function (k) {
        return '<div class="snap"><div><b>Unreadable saved data</b><div class="mu">Kept exactly as found, in case it can be repaired.</div></div><div class="snap-actions"><button class="btn" type="button" data-raw-dl="' + esc(k) + '">Download</button></div></div>';
      }).join('');
    }
    var d = $('#snapDlg'); if (!d.open) d.showModal();
  }
  function snapById(id) { return loadSnaps().filter(function (s) { return s.id === id; })[0]; }
  function restoreSnapshot(id) {
    var s = snapById(id); if (!s) return;
    closeIf('#snapDlg'); closeIf('#recoverDlg');
    replaceState(s.state, 'Before restoring an earlier version', 'Restored the copy from ' + when(s.at) + '.');
  }

  /* ---------- unreadable data ---------- */
  function openRecovery(raw, source) {
    var keep = lsJSON(K.unreadable);
    if (!keep || keep.raw !== raw) lsSet(K.unreadable, JSON.stringify({ at: new Date().toISOString(), source: source, raw: raw }));
    var latest = loadSnaps()[0];
    var b = $('#rcSnapshot');
    b.hidden = !latest;
    if (latest) { b.textContent = 'Restore the copy from ' + when(latest.at); b.setAttribute('data-snap-restore', latest.id); }
    $('#recoverDlg').showModal();
  }

  /* ---------- conflict and older-version prompts ---------- */
  var ASK = {
    device: { title: 'Two versions to choose from', lead: 'This device and the cloud copy each have changes the other hasn’t seen. Which one do you want to keep? The other is saved under Earlier versions.', a: 'This device', b: 'Cloud copy', local: 'Keep this device’s version', cloud: 'Use the cloud version' },
    legacy: { title: 'Your previous cloud data is different', lead: 'The cloud copy saved by the previous version of the app doesn’t match this device. Which should become your synced data? The other is saved under Earlier versions.', a: 'This device', b: 'Previous version’s cloud copy', local: 'Keep this device’s version', cloud: 'Use the previous cloud copy' },
    'legacy-change': { title: 'An older copy of the app saved changes', lead: 'A device still running an older version of this page saved changes to the old cloud file. Those changes aren’t in your current data. Update that device’s page, then choose what to keep.', a: 'Current data', b: 'Older app’s changes', local: 'Keep current data', cloud: 'Use the older app’s changes' },
    'legacy-local': { title: 'An older copy of this page saved changes', lead: 'An older version of this page, opened in this browser, saved changes after the upgrade. Those changes aren’t in your current data. Choose what to keep.', a: 'Current data', b: 'Older page’s changes', local: 'Keep current data', cloud: 'Use the older page’s changes' }
  };
  function describe(st) {
    var t = totalsNow(MP.normState(MP.clone(st)));
    return fmt(t.inc) + ' in and ' + fmt(t.out) + ' allocated each month. Last edited ' + when(st.updatedAt) + ' (by that device’s clock).';
  }
  function ask(localState, otherState, kind) {
    var c = ASK[kind] || ASK.device, d = $('#conflictDlg');
    $('#cfTitle').textContent = c.title; $('#cfLead').textContent = c.lead;
    $('#cmpLocalH').textContent = c.a; $('#cmpCloudH').textContent = c.b;
    $('#cmpLocal').textContent = describe(localState); $('#cmpCloud').textContent = describe(otherState);
    $('#cfLocal').textContent = c.local; $('#cfCloud').textContent = c.cloud;
    return new Promise(function (resolve) {
      function done(v) {
        d.oncancel = null; if (d.open) d.close();
        if (v === 'local' && state.sample && (kind === 'device' || kind === 'legacy')) { keepSample(); writeData(); renderAll(); }   // choosing them makes them real
        resolve(v);
      }
      $('#cfLocal').onclick = function () { done('local'); };
      $('#cfCloud').onclick = function () { done('cloud'); };
      $('#cfLater').onclick = function () { done('later'); };
      d.oncancel = function (e) { e.preventDefault(); done('later'); };
      if (!d.open) d.showModal();
    });
  }
  var legacyQueue = [];                 // one entry per kind; reviewed one at a time
  function showLegacyBanner(kind, otherState, ack) {
    legacyQueue = legacyQueue.filter(function (q) { return q.kind !== kind; });
    legacyQueue.push({ kind: kind, state: otherState, ack: ack });
    updateLegacyBanner();
  }
  function updateLegacyBanner() {
    var p = legacyQueue[0];
    $('#legacyBanner').hidden = !p;
    if (!p) return;
    $('#legacyText').textContent = (p.kind === 'legacy-change'
      ? 'A device still running an older version of this page saved changes to your old cloud file. Update that device, then review the changes.'
      : 'An older version of this page saved changes in this browser after the upgrade. Review them before they’re forgotten.') +
      (legacyQueue.length > 1 ? ' (1 of ' + legacyQueue.length + ')' : '');
  }
  function reviewLegacy() {
    var p = legacyQueue[0];
    if (!p) return;
    ask(state, p.state, p.kind).then(function (choice) {
      if (choice === 'later') return;
      if (choice === 'cloud') {
        var next = MP.clone(p.state); next.sample = false;
        replaceState(next, 'Before bringing in changes from an older version', 'Brought in the older version’s changes.');
      }
      p.ack();
      legacyQueue.shift(); updateLegacyBanner();
    });
  }
  function checkLocalLegacy() {
    var mig = lsJSON(K.mig), raw1 = lsGet(K.legacy);
    if (!mig || raw1 === null || raw1 === mig.legacyRaw) return;
    var o; try { o = JSON.parse(raw1); } catch (e) { return; }
    if (!MP.hasLists(o)) return;
    showLegacyBanner('legacy-local', MP.normState(o), function () { mig.legacyRaw = raw1; lsSet(K.mig, JSON.stringify(mig)); });
  }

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

  /* ---------- wiring ---------- */
  /* ---------- batch 4: payment dates, goals, net worth ---------- */
  function liveList(list) { var t = todayISO(); return list.filter(function (i) { return MP.live(i, t); }); }
  function totalsNow(st) { return MP.totals(st || state, todayISO()); }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function utcDate(iso) { var o = MP.parseISO(iso); return o ? new Date(Date.UTC(o.y, o.m - 1, o.d)) : null; }
  function fmtDay(iso, year) { var d = utcDate(iso); return d ? d.toLocaleDateString('en-GB', year ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''; }
  function fmtMonth(iso) { var d = utcDate(iso); return d ? d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''; }
  function setSyms() { Array.prototype.forEach.call(document.querySelectorAll('.js-sym'), function (e) { e.textContent = SYMBOLS[cur()]; }); }
  var KIND_LABEL = { income: 'Income', expenses: 'Bill', subs: 'Subscription' };

  /* Turn sample figures into the user's own. The sample's made-up past months go, so history only ever holds real ones. */
  function keepSample() {
    var had = state.history.length;
    state.history = state.history.filter(function (h) { return !h.sample; });
    state.sample = false; state.sampleEdited = false; state.returnTo = '';
    return had !== state.history.length;
  }
  function renderUpcoming() {
    var host = $('#upcoming'), sumEl = $('#upSum');
    var any = MP.KINDS.some(function (k) { return state[k].some(function (i) { return MP.parseISO(i.due); }); });
    var list = MP.upcoming(state, todayISO(), 30);
    sumEl.innerHTML = ''; $('#upMore').textContent = ''; $('#upCap').textContent = 'Next 30 days';
    if (!any) { host.innerHTML = '<p class="empty-msg">Add a payment date to a bill, subscription or income in your Plan and upcoming payments will show here.</p>'; return; }
    if (!list.length) { host.innerHTML = '<p class="empty-msg">Nothing due in the next 30 days.</p>'; return; }
    var out = sum(list.filter(function (x) { return x.kind !== 'income'; }).map(function (x) { return x.pence; }));
    var inn = sum(list.filter(function (x) { return x.kind === 'income'; }).map(function (x) { return x.net; }));
    sumEl.innerHTML = '<b>' + esc(fmt(out)) + '</b> going out'; if (inn) $('#upCap').innerHTML = 'Next 30 days, <b>' + esc(fmt(inn)) + '</b> coming in';
    host.innerHTML = '<ul class="up-list">' + list.slice(0, 2).map(function (x) {
      var o = MP.parseISO(x.date), renew = x.kind === 'subs' || x.item.freq === 'yearly', inc = x.kind === 'income';
      var away = x.inDays === 0 ? 'Today' : x.inDays === 1 ? 'Tomorrow' : 'In ' + x.inDays + ' days';
      return '<li class="up"><span class="up-date"><b>' + o.d + '</b>' + esc(fmtDay(x.date).replace(/^\d+\s/, '')) + '</span><span class="up-main"><span class="up-name">' + esc(x.item.name || 'Untitled') +
        '</span><span class="up-sub">' + esc(KIND_LABEL[x.kind] + (renew && !inc ? ' renewal' : '')) + ', ' + away.toLowerCase() + '</span></span><span class="up-v' + (inc ? ' pos' : '') + '">' + (inc ? '+' : '−') + esc(fmt(inc ? x.net : x.pence)) + '</span></li>';
    }).join('') + '</ul>'; if (list.length > 2) $('#upMore').textContent = 'And ' + (list.length - 2) + ' more';
  }
  function goalCard(g, compact) {
    var s = MP.goalStatus(g, state, todayISO()), pct = Math.round(s.pct * 100);
    var badge = s.done ? '<span class="badge badge-gold">Reached</span>' : s.check ? '<span class="badge badge-gold">Check balance</span>' : (s.onTrack === false ? '<span class="badge badge-warn">Behind</span>' : (s.onTrack ? '<span class="badge">On track</span>' : ''));
    var head = '<div class="goal-h"><h3>' + esc(g.name || 'Untitled goal') + '</h3>' + badge + '</div>';
    var bar = '<div class="meter gold goal-bar" role="img" aria-label="' + pct + '% saved"><i style="width:' + (s.pct * 100).toFixed(1) + '%"></i></div>';
    var meta = '<div class="goal-meta"><span>' + esc(fmt(s.saved)) + ' of ' + esc(fmt(s.target)) + '</span><span>' + (s.done ? 'Target reached' : s.check ? 'Should be reached' : pct + '%' + (s.eta ? ', ' + esc(fmtMonth(s.eta)) : '')) + '</span></div>';
    if (compact) return '<div class="goal-row">' + head + bar + meta + '</div>';
    var facts = [
      ['Saved so far', fmt(s.saved) + (s.savedFromAccount ? (s.sharedAccount ? ' (share of balance)' : ' (account balance)') : s.estimated ? ' (estimated)' : '')],
      ['Still to save', s.done ? 'Nothing, target reached' : fmt(s.remaining)],
      ['Monthly contribution', s.monthly ? fmt(s.monthly) + (s.monthlyFromPlan ? (s.sharedPlan ? ' (share of your plan)' : ' (from your plan)') : '') : 'Not set'],
      ['Estimated completion', s.done ? 'Reached' : s.check ? 'Should be reached by now' : (s.eta ? fmtMonth(s.eta) + ', ' + s.months + ' month' + (s.months === 1 ? '' : 's') : 'Add a monthly contribution to estimate')]
    ];
    if (MP.parseISO(g.targetDate)) facts.push(['Target date', fmtMonth(g.targetDate) + (s.done || s.check ? '' : (s.onTrack ? ', on track' : ', needs ' + fmt(s.need) + ' a month'))]);
    return '<article class="card goal">' + head + '<div class="goal-fig">' + moneyHTML(s.saved) + '<span>of ' + esc(fmt(s.target)) + '</span></div>' + bar +
      '<div class="goal-meta"><span>' + pct + '% saved</span><span>' + (s.done ? 'Target reached' : esc(fmt(s.remaining)) + ' to go') + '</span></div>' +
      '<dl class="facts">' + facts.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' +
      (s.estimated ? '<p class="goal-note">You recorded ' + esc(fmt(s.recorded)) + ' on ' + esc(fmtDay(s.asOf, true)) + '. Planned contributions since then are assumed. Edit the goal to enter the real figure.</p>' : '') +
      (s.sharedAccount ? '<p class="goal-note">This account is linked to more than one goal. Its balance fills them in the order shown here.</p>' : '') +
      (s.brokenLink ? '<p class="goal-warn">A linked account or plan item was removed, so it isn’t counted. Edit the goal to fix it.</p>' : '') +
      '<div class="goal-actions"><button class="btn" type="button" data-goal-edit="' + esc(g.id) + '"' + (readOnly ? ' disabled' : '') + '>Edit goal</button></div></article>';
  }
  function renderGoals() {
    var gs = state.goals;
    $('#goalList').innerHTML = gs.length ? gs.map(function (g) { return goalCard(g, false); }).join('')
      : '<div class="card"><p class="empty-msg">No savings goals yet. Add one to track progress towards a target, with an estimated finish date.</p></div>';
    $('#ovGoals').innerHTML = gs.length ? gs.slice(0, 3).map(function (g) { return goalCard(g, true); }).join('') + (gs.length > 3 ? '<p class="up-more">And ' + (gs.length - 3) + ' more.</p>' : '')
      : '<p class="empty-msg">Set a savings goal to see your progress here.</p><button class="btn" type="button" data-new-goal>Create a goal</button>';
  }

  function acctHistory(a) {
    return a.balances.map(function (b, i) { return { i: i, date: b.date, p: MP.parseBalance(b.amount) }; })
      .filter(function (x) { return x.p.state === 'ok' && MP.parseISO(x.date); })
      .sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : x.i - y.i; });
  }
  function typeLabel(t) { return MP.ACCOUNT_TYPES[t] ? MP.ACCOUNT_TYPES[t][0] : 'Other'; }
  function renderNetWorth() {
    var accts = state.accounts, today = todayISO(), n = MP.netWorth(state, today);
    var dates = accts.map(function (a) { return (MP.balanceAt(a, today) || {}).date; }).filter(Boolean).sort();
    $('#nwSum').innerHTML = !accts.length ? '<div class="nw-k">Net worth</div><p class="empty-msg">Add your accounts, savings, investments and debts to see your net worth.</p>'
      : '<div class="nw-k">Net worth</div><div class="nw-v' + (n.net < 0 ? ' neg' : '') + '">' + moneyHTML(n.net) + '</div>' +
        '<div class="nw-split"><div><span>Assets</span><b>' + esc(fmt(n.assets)) + '</b></div><div><span>Liabilities</span><b>' + esc(fmt(n.liabilities)) + '</b></div></div>' +
        '<p class="nw-note">' + (dates.length ? 'From your latest recorded balances, ' + esc(fmtDay(dates[0], true)) + (dates[0] !== dates[dates.length - 1] ? ' to ' + esc(fmtDay(dates[dates.length - 1], true)) : '') + '.' : 'No balances recorded yet.') + '</p>';
    renderNwChart(MP.netWorthSeries(state, today));
    $('#nwAccounts').innerHTML = !accts.length ? '<p class="empty-msg">No accounts yet. Add one to start tracking.</p>' : [['asset', 'Assets'], ['liability', 'Liabilities']].map(function (grp) {
      var list = accts.filter(function (a) { return MP.acctKind(a) === grp[0]; });
      if (!list.length) return '';
      return '<div class="acct-group">' + grp[1] + '</div>' + list.map(function (a) {
        var h = acctHistory(a).filter(function (x) { return x.date <= today; }), last = h[h.length - 1], prev = null;
        for (var i = h.length - 2; i >= 0 && last; i--) if (h[i].date < last.date) { prev = h[i]; break; }
        var ch = last && prev ? last.p.pence - prev.p.pence : 0, good = grp[0] === 'asset' ? ch > 0 : ch < 0;
        return '<button type="button" class="acct" data-acct="' + esc(a.id) + '"' + (readOnly ? ' disabled' : '') + '><span class="acct-main"><span class="acct-name">' + esc(a.name || 'Untitled') + '</span><span class="acct-sub">' +
          esc(typeLabel(a.type)) + (last ? ', ' + esc(fmtDay(last.date, true)) : ', no balance yet') + '</span></span><span class="acct-v">' + (last ? esc(fmt(last.p.pence)) : '') +
          (ch ? '<small class="' + (good ? 'pos' : 'neg') + '">' + (ch > 0 ? '+' : '−') + esc(fmt(Math.abs(ch))) + ' since ' + esc(fmtDay(prev.date)) + '</small>' : '') + '</span></button>';
      }).join('');
    }).join('');
  }
  function renderNwChart(series) {
    var host = $('#nwChart');
    if (series.length < 2) { host.innerHTML = '<p class="empty-msg">Your trend appears once you’ve recorded balances on two different dates. Use “Update balances” now and then, for example once a month.</p>'; return; }
    var W = Math.max(280, Math.round(host.clientWidth || 560)), H = 230, l = 56, r = 18, top = 20, bot = 32, ih = H - top - bot;
    var ts = series.map(function (p) { return utcDate(p.date).getTime(); }), t0 = ts[0], t1 = ts[ts.length - 1];
    var vals = series.map(function (p) { return p.net; }), lo = Math.min.apply(null, [0].concat(vals)), hi = Math.max.apply(null, [0].concat(vals));
    if (hi === lo) hi = lo + 10000;
    var ticks = niceTicks(lo, hi, 4); lo = ticks[0]; hi = ticks[ticks.length - 1];
    var y = function (v) { return top + ih * (hi - v) / (hi - lo); }, x = function (i) { return l + (W - l - r) * (ts[i] - t0) / (t1 - t0); };
    var g = '<defs><linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#65D6A0" stop-opacity=".38"/><stop offset=".6" stop-color="#27875A" stop-opacity=".12"/><stop offset="1" stop-color="#20543B" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="nwLine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#27875A"/><stop offset="1" stop-color="#65D6A0"/></linearGradient></defs>';
    ticks.forEach(function (v) { var yy = y(v).toFixed(1); g += '<line class="gl" x1="' + l + '" x2="' + (W - r) + '" y1="' + yy + '" y2="' + yy + '"/><text class="ax" x="' + (l - 10) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + esc(fmtK(v)) + '</text>'; });
    var pts = vals.map(function (v, i) { return x(i).toFixed(1) + ',' + y(v).toFixed(1); });
    g += '<path d="M' + x(0).toFixed(1) + ',' + y(0).toFixed(1) + ' L' + pts.join(' L') + ' L' + x(vals.length - 1).toFixed(1) + ',' + y(0).toFixed(1) + ' Z" fill="url(#nwFill)"/>';
    g += '<line class="zl" x1="' + l + '" x2="' + (W - r) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>';
    g += '<path d="M' + pts.join(' L') + '" fill="none" stroke="url(#nwLine)" stroke-width="2.5" stroke-linejoin="round"/>';
    var step = Math.max(1, Math.ceil(series.length / Math.floor((W - l - r) / 70)));
    series.forEach(function (p, i) {
      g += '<circle class="pt" cx="' + x(i).toFixed(1) + '" cy="' + y(p.net).toFixed(1) + '" r="4" stroke="#65D6A0" tabindex="0" role="img" aria-label="' + esc(fmtDay(p.date, true) + ': net worth ' + fmt(p.net)) +
        '" data-tip="' + esc(fmtDay(p.date, true)) + '|' + esc(fmt(p.net)) + '|Assets ' + esc(fmt(p.assets)) + ', liabilities ' + esc(fmt(p.liabilities)) + '"/>';
      if (i === 0 || i === series.length - 1 || (i % step === 0 && i < series.length - step / 2)) g += '<text class="ax" x="' + x(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="' + (i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle') + '">' + esc(fmtMonth(p.date)) + '</text>';
    });
    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="group" aria-label="Net worth on each date you recorded balances">' + g + '</svg>';
  }

  var goalEditing = null, acctEditing = null;
  function openGoal(id) {
    var g = id ? state.goals.filter(function (x) { return x.id === id; })[0] : null;
    goalEditing = g ? g.id : null; setSyms();
    $('#gTitle').textContent = g ? 'Edit goal' : 'Add a goal';
    $('#gName').value = g ? g.name : ''; $('#gTarget').value = g && g.target !== '' ? String(g.target) : '';
    fillSelect($('#gSavedFrom'), [['', 'I’ll enter it myself']].concat(state.accounts.filter(function (a) { return MP.acctKind(a) === 'asset'; }).map(function (a) { return [a.id, 'Use the balance of ' + (a.name || 'an untitled account')]; })), g ? g.account : '', 'Removed account');
    $('#gSaved').value = g && g.saved !== '' ? String(g.saved) : '';
    fillSelect($('#gMonthlyFrom'), [['', 'I’ll enter it myself']].concat(state.expenses.filter(function (e) { return MP.groupOf(e) === 'Savings'; }).map(function (e) { return [e.id, 'From my plan: ' + (e.name || 'untitled') + ', ' + fmt(MP.line(e).monthly) + ' a month']; })), g ? g.planItem : '', 'Removed plan item');
    $('#gMonthly').value = g && g.monthly !== '' ? String(g.monthly) : '';
    $('#gSavedDate').value = g && MP.parseISO(g.savedAt) ? g.savedAt : todayISO(); $('#gSavedDate').max = todayISO();
    $('#gDate').value = g && MP.parseISO(g.targetDate) ? g.targetDate : '';
    $('#gErr').textContent = ''; $('#gDelete').hidden = !g; syncGoalFields();
    $('#goalDlg').showModal(); if (!g) $('#gName').focus();
  }
  function syncGoalFields() { $('#gSavedWrap').hidden = !!$('#gSavedFrom').value; $('#gMonthlyWrap').hidden = !!$('#gMonthlyFrom').value; }
  function saveGoal() {
    var name = $('#gName').value.trim(), t = MP.parseAmount($('#gTarget').value), sv = MP.parseAmount($('#gSaved').value), mo = MP.parseAmount($('#gMonthly').value), d = $('#gDate').value;
    var err = !name ? 'Give the goal a name.' : (t.state !== 'ok' || t.pence <= 0) ? 'Enter a target amount, like 5000.' : (!$('#gSavedFrom').value && sv.state === 'invalid') ? 'Saved so far: ' + sv.error
      : (!$('#gMonthlyFrom').value && mo.state === 'invalid') ? 'Monthly contribution: ' + mo.error : (d && !MP.parseISO(d)) ? 'Enter a valid target date.' : (!$('#gSavedFrom').value && sv.state === 'ok' && (!MP.parseISO($('#gSavedDate').value) || $('#gSavedDate').value > todayISO())) ? 'Enter when you had saved that much. It can’t be in the future.' : '';
    if (err) { $('#gErr').textContent = err; return; }
    var g = goalEditing ? state.goals.filter(function (x) { return x.id === goalEditing; })[0] : null, isNew = !g;
    if (!g) { g = MP.normGoal({}); state.goals.push(g); }
    g.name = name.slice(0, MP.MAX_NAME); g.target = t.pence / 100; g.account = $('#gSavedFrom').value; g.saved = sv.state === 'ok' ? sv.pence / 100 : '';
    g.planItem = $('#gMonthlyFrom').value; g.monthly = mo.state === 'ok' ? mo.pence / 100 : ''; g.targetDate = d || '';
    g.savedAt = !g.account && sv.state === 'ok' ? $('#gSavedDate').value : '';
    settle('#goalDlg', '#gSave'); save(); renderOutputs(); toast(isNew ? 'Goal added.' : 'Goal updated.');
  }
  function deleteGoal() {
    var idx = -1; state.goals.forEach(function (x, i) { if (x.id === goalEditing) idx = i; });
    if (idx < 0) return;
    var g = state.goals[idx]; $('#goalDlg').close(); state.goals.splice(idx, 1); save(); renderOutputs();
    toast('Removed the goal “' + (g.name || 'Untitled') + '”.', function () { state.goals.splice(Math.min(idx, state.goals.length), 0, g); save(); renderOutputs(); });
  }
  function openAcct(id) {
    var a = id ? state.accounts.filter(function (x) { return x.id === id; })[0] : null;
    acctEditing = a ? a.id : null; setSyms();
    $('#aTitle').textContent = a ? 'Edit account' : 'Add an account';
    $('#aName').value = a ? a.name : '';
    fillSelect($('#aType'), Object.keys(MP.ACCOUNT_TYPES).map(function (k) { return [k, MP.ACCOUNT_TYPES[k][0] + (MP.ACCOUNT_TYPES[k][1] === 'liability' ? ' (money owed)' : '')]; }), a ? a.type : 'savings', 'Other');
    $('#aNew').hidden = !!a; $('#aBal').value = ''; $('#aDate').value = todayISO(); $('#aDate').max = todayISO(); acctGone = {}; balKeys();
    $('#aHist').hidden = !a; if (a) renderAcctHistory(a);
    $('#aErr').textContent = ''; $('#aDelete').hidden = !a;
    $('#acctDlg').showModal(); if (!a) $('#aName').focus();
  }
  var acctGone = {};                    // balances marked for removal; nothing changes until Save
  function readBal(type, raw) { return type === 'current' ? MP.parseBalance(raw) : MP.parseAmount(raw); }
  function balKeys() { var c = $('#aType').value === 'current'; $('#aBal').inputMode = c ? 'text' : 'decimal'; $('#aBalHint').textContent = c ? 'If it’s overdrawn, put a minus in front, like -250.' : 'For debts, enter the amount you owe.'; }
  function renderAcctHistory(a) {
    var h = acctHistory(a).reverse();
    $('#aHistList').innerHTML = h.length ? h.map(function (x) { var gone = acctGone[x.i]; return '<li' + (gone ? ' class="gone"' : '') + '><span>' + esc(fmtDay(x.date, true)) + (x.date > todayISO() ? ', not counted yet' : '') + '</span><b>' + esc(fmt(x.p.pence)) + '</b><button class="btn ghost sm" type="button" data-bal-del="' + x.i + '" aria-label="' + (gone ? 'Keep' : 'Remove') + ' the balance from ' + esc(fmtDay(x.date, true)) + '">' + (gone ? 'Undo' : 'Remove') + '</button></li>'; }).join('')
      : '<li><span class="mu">No balances recorded yet. Use “Update balances” to add one.</span></li>';
    var n = Object.keys(acctGone).length; $('#aHistNote').textContent = n ? n + (n === 1 ? ' balance' : ' balances') + ' will be removed when you save.' : '';
  }
  function saveAcct() {
    var name = $('#aName').value.trim(), type = $('#aType').value;
    if (!name) { $('#aErr').textContent = 'Give the account a name.'; return; }
    var a = acctEditing ? state.accounts.filter(function (x) { return x.id === acctEditing; })[0] : null, isNew = !a;
    if (!a) {
      var b = readBal(type, $('#aBal').value), d = $('#aDate').value;
      if (b.state === 'invalid') { $('#aErr').textContent = 'Balance: ' + b.error; return; }
      if (b.state === 'ok' && !MP.parseISO(d)) { $('#aErr').textContent = 'Enter the date of that balance.'; return; }
      if (b.state === 'ok' && d > todayISO()) { $('#aErr').textContent = 'The balance date can’t be in the future.'; return; }
      state.accounts.push(MP.normAccount({ name: name.slice(0, MP.MAX_NAME), type: type, balances: b.state === 'ok' ? [{ date: d, amount: b.pence / 100 }] : [] }));
    } else { a.name = name.slice(0, MP.MAX_NAME); a.type = type; a.balances = a.balances.filter(function (x, i) { return !acctGone[i]; }); }
    settle('#acctDlg', '#aSave'); save(); renderOutputs(); toast(isNew ? 'Account added.' : 'Account updated.');
  }
  function deleteAcct() {
    var idx = -1; state.accounts.forEach(function (x, i) { if (x.id === acctEditing) idx = i; });
    if (idx < 0) return;
    var a = state.accounts[idx];
    confirmBox({ title: 'Remove ' + (a.name || 'this account') + '?', body: 'Its balance history will be removed from your net worth, and any goal using its balance will show a warning. A copy is kept under Earlier versions.', ok: 'Remove account', danger: true })
      .then(function (yes) {
        if (!yes) return;
        takeSnapshot('Before removing an account', state);
        $('#acctDlg').close(); state.accounts.splice(idx, 1); save(); renderOutputs();
        toast('Removed “' + (a.name || 'Untitled') + '”.', function () { state.accounts.splice(Math.min(idx, state.accounts.length), 0, a); save(); renderOutputs(); });
      });
  }
  function openBal() {
    if (!state.accounts.length) { openAcct(null); return; }
    setSyms(); $('#bDate').value = todayISO(); $('#bDate').max = todayISO(); $('#bErr').textContent = ''; $('#bConfirm').checked = false; $('#bList').innerHTML = '';
    fillBal(); $('#balDlg').showModal();
  }
  /* Shows what each account held on the chosen date. Anything already typed is left alone. */
  function fillBal() {
    var d = $('#bDate').value, typed = {}; if (!MP.parseISO(d)) return;
    Array.prototype.forEach.call(document.querySelectorAll('#bList [data-bal]'), function (i) { if (i.value !== i.getAttribute('data-was')) typed[i.getAttribute('data-bal')] = i.value; });
    $('#bList').innerHTML = state.accounts.map(function (a) {
      var b = MP.balanceAt(a, d), was = b ? (b.pence / 100).toFixed(2) : '', c = a.type === 'current';
      return '<div class="bal-row"><span><b>' + esc(a.name || 'Untitled') + '</b><small>' + esc(typeLabel(a.type)) + (b ? ', ' + esc(fmt(b.pence)) + (b.date === d ? ' recorded for this date' : ' on ' + esc(fmtDay(b.date, true))) : ', nothing recorded by this date') + '</small></span>' +
        '<div class="money"><span class="sym">' + esc(SYMBOLS[cur()]) + '</span><input type="text" inputmode="' + (c ? 'text' : 'decimal') + '" autocomplete="off" data-bal="' + esc(a.id) + '" data-was="' + was + '" value="' + esc(a.id in typed ? typed[a.id] : was) + '" aria-label="' + esc((a.name || 'Untitled') + ' balance') + '"></div></div>';
    }).join('');
  }
  function saveBal() {
    var d = $('#bDate').value, err = $('#bErr'); if (!MP.parseISO(d)) { err.textContent = 'Enter a valid date.'; return; }
    if (d > todayISO()) { err.textContent = 'The date can’t be in the future.'; return; }
    var inputs = Array.prototype.slice.call(document.querySelectorAll('#bList [data-bal]')), entries = [], all = $('#bConfirm').checked;
    for (var i = 0; i < inputs.length; i++) {
      var id = inputs[i].getAttribute('data-bal'), ac = state.accounts.filter(function (x) { return x.id === id; })[0]; if (!ac) continue;
      var p = readBal(ac.type, inputs[i].value), was = MP.parseBalance(inputs[i].getAttribute('data-was'));
      if (p.state === 'invalid') { err.textContent = inputs[i].getAttribute('aria-label') + ': ' + p.error; inputs[i].focus(); return; }
      if (p.state === 'ok' && (all || was.state !== 'ok' || p.pence !== was.pence)) entries.push([ac, p.pence / 100]);
    }
    if (!entries.length) { err.textContent = 'Nothing has changed. Edit a balance, or tick the box to confirm them all.'; return; }
    entries.forEach(function (e) { e[0].balances = e[0].balances.filter(function (b) { return b.date !== d; }); e[0].balances.push({ date: d, amount: e[1] }); });
    settle('#balDlg', '#bSave'); save(); renderOutputs(); toast((entries.length === 1 ? '1 balance' : entries.length + ' balances') + ' recorded for ' + fmtDay(d, true) + '.');
  }

  /* ---------- batch 5: pay deductions ---------- */
  var LISTS = ['income', 'deductions', 'expenses', 'subs'];
  var PAYROLL = /\b(income tax|tax|paye|national insurance|ni|nic|pension|student loan|season ticket|salary sacrifice|cycle to work|payroll)\b/i;
  var NOT_PAYROLL = /\b(council|road|car|vehicle|tv|licen[cs]e|water|stamp)\b/i;
  function looksPayroll(e) { return PAYROLL.test(e.name || '') && !NOT_PAYROLL.test(e.name || ''); }
  function dedCatFor(name) { return /pension/i.test(name) ? 'Pension' : /student/i.test(name) ? 'Student loan' : /tax|paye|national insurance|\bnic?\b/i.test(name) ? 'Tax and National Insurance' : 'Other deduction'; }
  function grossTarget() {
    var named = state.income.filter(function (i) { return /salary|pay|wage/i.test(i.name || ''); });
    if (named.length) return named;
    var best = null; state.income.forEach(function (i) { if (!best || MP.line(i).monthly > MP.line(best).monthly) best = i; });
    return best ? [best] : [];
  }
  function renderDeductions(t) {
    var cand = state.expenses.filter(looksPayroll);
    $('#dedMove').hidden = !cand.length || readOnly;
    if (cand.length) $('#dedMoveText').textContent = (cand.length === 1 ? '“' + (cand[0].name || 'One item') + '” in your bills looks like it comes out of your pay.' : cand.length + ' items in your bills look like they come out of your pay (' + cand.map(function (e) { return e.name; }).slice(0, 3).join(', ') + (cand.length > 3 ? ', and more' : '') + ').') + ' Moving them here keeps your spending figures accurate.';
    var s = $('#dedSum');
    if (!t.ded) { s.innerHTML = ''; return; }
    if (t.dedApplied) s.innerHTML = 'Pay before deductions <b>' + esc(fmt(t.gross + t.net)) + '</b>, minus <b>' + esc(fmt(t.ded)) + '</b> taken from it, gives take-home pay of <b>' + esc(fmt(t.inc)) + '</b> a month.' + (t.dedOver ? ' <span class="neg">Deductions are larger than the pay marked as before deductions. Check the amounts.</span>' : '');
    else s.innerHTML = 'Your income is entered as take-home pay, so these <b>' + esc(fmt(t.ded)) + '</b> aren’t subtracted again. They show what your pay covers before it reaches you, about <b>' + esc(fmt(t.payBefore)) + '</b> a month in total.' +
      (readOnly ? '' : '<br><button class="btn sm" type="button" id="markGross">My income figure is before deductions</button>');
  }
  function openMove() {
    var cand = state.expenses.filter(looksPayroll); if (!cand.length) return;
    var t = totalsNow(state), total = sum(cand.map(function (e) { return MP.line(e).monthly; })), gross = t.gross > 0, targets = grossTarget();
    $('#mvList').innerHTML = cand.map(function (e) { return '<li><span>' + esc(e.name || 'Untitled') + ' → ' + esc(dedCatFor(e.name || '')) + '</span><b>' + esc(fmt(MP.line(e).monthly)) + '</b></li>'; }).join('');
    $('#mvBody').textContent = gross ? 'Your income is marked as before deductions, so your take-home pay and unallocated amount stay the same. These just stop counting as spending.'
      : 'Your income is entered as take-home pay. If that figure is really your pay before these come out, choose the first option' + (targets.length ? ' and “' + targets.map(function (i) { return i.name || 'Untitled'; }).join('”, “') + '” will be marked as before deductions' : '') + '. Your totals stay the same. If it’s already take-home, these stop being subtracted and your unallocated amount goes up by ' + fmt(total) + ' a month.';
    $('#mvActions').innerHTML = gross ? '<button class="btn primary" type="button" data-move="keep">Move them</button><button class="btn" type="button" data-move="cancel">Cancel</button>'
      : '<button class="btn primary" type="button" data-move="gross">My income is before these come out</button><button class="btn" type="button" data-move="net">My income is already take-home</button><button class="btn ghost" type="button" data-move="cancel">Cancel</button>';
    $('#moveDlg').showModal();
  }
  function doMove(mode) {
    $('#moveDlg').close();
    if (mode === 'cancel') return;
    var next = MP.clone(state), ids = {};
    next.expenses.filter(looksPayroll).forEach(function (e) { ids[e.id] = 1; });
    next.expenses = next.expenses.filter(function (e) {
      if (!ids[e.id]) return true;
      var d = MP.clone(e); d.cat = dedCatFor(e.name || ''); next.deductions.push(d); return false;
    });
    if (mode === 'gross') { var tg = {}; grossTarget().forEach(function (i) { tg[i.id] = 1; }); next.income.forEach(function (i) { if (tg[i.id]) i.basis = 'gross'; }); }
    replaceState(next, 'Before moving pay deductions', 'Moved ' + Object.keys(ids).length + ' item' + (Object.keys(ids).length === 1 ? '' : 's') + ' to Taken from your pay.');
  }

  /* ---------- batch 5: insights ---------- */
  var GR = { gold: ['#92702F', '#E5CA85'], em: ['#27875A', '#65D6A0'], sage: ['#4E8A6A', '#8CC5A3'], rose: ['#A85A55', '#E47C7C'] };
  function monthLabel(m, year) { var o = MP.parseISO(m + '-01'); return o ? new Date(Date.UTC(o.y, o.m - 1, 1)).toLocaleDateString('en-GB', year ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { month: 'short', timeZone: 'UTC' }) : m; }
  function columnChart(host, id, cols, opt) {
    opt = opt || {};
    var hw = Math.round(host.clientWidth || 560), side = !!(opt.legend && hw >= 640), W = Math.max(280, hw - (side ? 184 : 0)), H = opt.h || 240, l = 56, r = 14, top = 18, bot = 30, ih = H - top - bot;
    var vals = [0];
    cols.forEach(function (c) { var p = 0, n = 0; c.segs.forEach(function (s) { if (s.v >= 0) p += s.v; else n += s.v; }); vals.push(p, n); if (c.line != null) vals.push(c.line); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals); if (hi === lo) hi = lo + 10000;
    var ticks = niceTicks(lo, hi, 4); lo = ticks[0]; hi = ticks[ticks.length - 1];
    var y = function (v) { return top + ih * (hi - v) / (hi - lo); }, step = (W - l - r) / cols.length, bw = Math.min(step * 0.62, 40);
    var g = '<defs>' + Object.keys(GR).map(function (k) { return '<linearGradient id="' + id + k + '" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="' + GR[k][0] + '"/><stop offset="1" stop-color="' + GR[k][1] + '"/></linearGradient>'; }).join('') + '</defs>';
    ticks.forEach(function (v) { var yy = y(v).toFixed(1); g += '<line class="gl" x1="' + l + '" x2="' + (W - r) + '" y1="' + yy + '" y2="' + yy + '"/><text class="ax" x="' + (l - 10) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + esc(fmtK(v)) + '</text>'; });
    g += '<line class="zl" x1="' + l + '" x2="' + (W - r) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>';
    var every = Math.max(1, Math.ceil(cols.length * 44 / (W - l - r))), linePts = [];
    cols.forEach(function (c, i) {
      var x = l + i * step + (step - bw) / 2, p = 0, n = 0;
      c.segs.forEach(function (s) {
        if (!s.v) return;
        var a, b; if (s.v >= 0) { a = p; p += s.v; b = p; } else { a = n; n += s.v; b = n; }
        var y1 = y(Math.max(a, b)), y2 = y(Math.min(a, b));
        g += '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, y2 - y1).toFixed(1) + '" fill="url(#' + id + s.fill + ')" tabindex="0" role="img" aria-label="' + esc(s.aria || s.tip.replace(/\|/g, ', ')) + '" data-tip="' + esc(s.tip) + '"/>';
      });
      if (c.line != null) linePts.push((x + bw / 2).toFixed(1) + ',' + y(c.line).toFixed(1));
      if (i % every === 0 || i === cols.length - 1) g += '<text class="ax" x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + esc(c.label) + '</text>';
    });
    if (linePts.length > 1) g += '<path d="M' + linePts.join(' L') + '" fill="none" stroke="#E5CA85" stroke-width="2" stroke-dasharray="6 4"/>' + linePts.map(function (pt) { var q = pt.split(','); return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3" fill="#E5CA85"/>'; }).join('');
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="group" aria-label="' + esc(opt.label || 'Chart') + '">' + g + '</svg>';
    host.innerHTML = side ? '<div class="chart-side"><div class="chart-plot">' + svg + '</div><div class="chart-legend col">' + opt.legend + '</div></div>' : svg + (opt.legend ? '<div class="chart-legend">' + opt.legend + '</div>' : '');
  }
  function cashCols(cf) {
    var label = cf.start === null ? 'Running total ' : 'Projected balance ';
    return cf.map(function (b, i) {
      return { label: monthLabel(b.month, i === 0 || b.month.slice(5) === '01'), line: b.cum,
        segs: [{ v: b.net, fill: b.net >= 0 ? 'em' : 'rose', tip: (i === 0 ? 'Rest of ' : '') + monthLabel(b.month, true) + '|Net ' + fmt(b.net) + '|In ' + fmt(b.inn) + ', out ' + fmt(b.out) + '|' + label + fmt(b.cum) }] };
    });
  }
  function cfLegend(cf) { return '<span><i class="lg-bar"></i>Cash flow (money in minus out)</span><span><i></i>' + (cf.start === null ? 'Running total from today' : 'Projected current account balance') + '</span><span class="hint">Add payment dates in your plan for exact timing.</span>'; }
  /* What the money in the current account is heading for before the next main payday. */
  function lowText() {
    var l = MP.lowPoint(state, todayISO()); if (!l) return '';
    return '<span class="' + (l.low < 0 ? 'neg' : '') + '">' + (l.low < 0 ? 'You could go overdrawn: ' : 'Lowest point ') + (l.payday ? 'before payday on ' + esc(fmtDay(l.payday)) : 'in the next 45 days') + (l.low < 0 ? ', reaching ' : ': ') + '<b>' + esc(fmt(l.low)) + '</b> on ' + esc(fmtDay(l.date)) + '.</span>' +
      ' Starts from the ' + esc(fmt(l.start)) + ' current account balance you recorded on ' + esc(fmtDay(l.asOf, l.ageDays > 330)) + (l.ageDays > 7 ? ', which is ' + l.ageDays + ' days old. Update it for a reliable figure.' : '.');
  }
  function renderProjection() {
    var host = $('#proj'), cap = $('#projCap'), t = totalsNow(state);
    if (!(t.inc > 0 || t.out > 0)) { cap.textContent = 'Money in and out over the coming year.'; host.innerHTML = '<p class="empty-msg">Add your income and outgoings to see your cash flow.</p>'; return; }
    var cf = MP.cashflow(state, todayISO(), 12), last = cf[cf.length - 1], low = cf.reduce(function (a, b) { return b.net < a.net ? b : a; }, cf[0]);
    columnChart(host, 'ov', cashCols(cf), { h: 272, label: 'Forecast cash flow for the next 12 months', legend: cfLegend(cf) });
    if (cf.start !== null) { cap.innerHTML = lowText(); return; }
    cap.innerHTML = '<b>' + esc(fmt(last.cum)) + '</b> forecast by ' + esc(monthLabel(last.month, true)) + (low.net < 0 ? '. Tightest month: ' + esc(monthLabel(low.month, true)) + ', with ' + esc(fmt(-low.net)) + ' more going out than coming in.' : '.') + ' Record a current account balance in Net worth to see your lowest point before payday.';
  }
  function renderHistory() {
    var h = state.history.slice().sort(function (a, b) { return a.month < b.month ? -1 : 1; }), host = $('#histChart');
    if (!h.length) { host.innerHTML = '<p class="empty-msg">No months recorded yet. A record is kept automatically for each month you use the app.</p>'; $('#histTable').innerHTML = ''; return; }
    $('#histCap').textContent = h.length === 1 ? 'Your first record is ' + monthLabel(h[0].month, true) + '. Comparisons appear from next month. Months you don’t open the app are left blank, never estimated.' : 'Your plan as it stood in each month you used the app. Gaps are months with no record.';
    columnChart(host, 'hi', h.slice(-12).map(function (r) {
      var segs = [{ v: r.spend || 0, fill: 'sage', tip: monthLabel(r.month, true) + '|Spending commitments ' + fmt(r.spend || 0) }, { v: r.savings || 0, fill: 'em', tip: monthLabel(r.month, true) + '|Planned savings ' + fmt(r.savings || 0) }];
      segs.push((r.left || 0) >= 0 ? { v: r.left || 0, fill: 'gold', tip: monthLabel(r.month, true) + '|Unallocated ' + fmt(r.left || 0) } : { v: r.left, fill: 'rose', tip: monthLabel(r.month, true) + '|Overcommitted ' + fmt(-r.left) });
      return { label: monthLabel(r.month, true), segs: segs };
    }), { h: 220, label: 'Recorded monthly plan' });
    var rows = h.slice(-6).reverse(), out = '<span class="h">Month</span><span class="h">Income</span><span class="h">Allocated</span><span class="h">Unallocated</span><span class="h">Change</span>';
    rows.forEach(function (r, i) {
      var prev = rows[i + 1], ch = prev ? (r.left || 0) - (prev.left || 0) : null;
      out += '<span>' + esc(monthLabel(r.month, true)) + '</span><span>' + esc(fmt(r.inc || 0)) + '</span><span>' + esc(fmt((r.spend || 0) + (r.savings || 0))) + '</span><span class="gold">' + esc(fmt(r.left || 0)) + '</span><span class="' + (ch > 0 ? 'pos' : ch < 0 ? 'neg' : '') + '">' + (ch === null ? '' : (ch > 0 ? '+' : ch < 0 ? '−' : '') + esc(fmt(Math.abs(ch)))) + '</span>';
    });
    $('#histTable').innerHTML = '<div class="htable">' + out + '</div>';
  }
  function renderTargets(t) {
    var tg = state.targets || {}, base = t.inc;
    var defs = [['spend', 'Spending commitments', t.spend, 'sage', 'max'], ['save', 'Planned savings', t.savings, 'emerald', 'min'], ['left', 'Unallocated', Math.max(0, t.left), 'gold', 'min']];
    if (!['spend', 'save', 'left'].some(function (k) { return tg[k] !== ''; })) { $('#targets').innerHTML = '<p class="empty-msg">No targets set. Choose a share of take-home pay for spending, savings or unallocated money and see how your plan compares.</p>'; return; }
    $('#targets').innerHTML = defs.map(function (d) {
      var pct = base > 0 ? d[2] / base * 100 : 0, target = tg[d[0]], has = target !== '';
      var gap = has ? Math.round(pct) - target : 0, good = !has ? null : d[4] === 'max' ? pct <= target + 0.5 : pct >= target - 0.5;
      var status = !has ? 'No target set' : good ? 'On target' : (d[4] === 'max' ? gap + ' points over your target' : Math.abs(gap) + ' points under your target');
      return '<div class="tgt"><div class="tgt-h"><span>' + d[1] + '</span><b>' + Math.round(pct) + '%' + (has ? ' <span class="mu">of ' + target + '% ' + (d[4] === 'max' ? 'maximum' : 'minimum') + '</span>' : '') + '</b></div>' +
        '<div class="meter ' + d[3] + '"><i style="width:' + Math.min(100, pct).toFixed(1) + '%"></i>' + (has ? '<span class="tmark" style="left:calc(' + target + '% - 1px)" aria-hidden="true"></span>' : '') + '</div>' +
        '<p class="tgt-s ' + (good === null ? '' : good ? 'ok' : 'bad') + '">' + status + '</p></div>';
    }).join('');
  }
  function renderCashflow() {
    var host = $('#cfChart'), t = totalsNow(state);
    if (!(t.inc > 0 || t.out > 0)) { host.innerHTML = '<p class="empty-msg">Add your income and outgoings to see your cash flow.</p>'; $('#cfNote').innerHTML = ''; return; }
    var cf = MP.cashflow(state, todayISO(), 12);
    columnChart(host, 'cf', cashCols(cf), { h: 260, label: 'Forecast cash flow by month', legend: cfLegend(cf) });
    var dated = []; cf.forEach(function (b) { b.dated.forEach(function (d) { if (d.kind !== 'income') dated.push(d); }); });
    dated.sort(function (a, b) { return b.pence - a.pence; });
    var neg = cf.filter(function (b) { return b.net < 0; });
    var notes = [], low = lowText(); if (low) notes.push('<div><b>Before payday</b>' + low + '</div>');
    notes.push('<div><b>Largest dated payments</b>' + (dated.length ? dated.slice(0, 3).map(function (d) { return esc(d.name || 'Untitled') + ', ' + esc(fmt(d.pence)) + ' on ' + esc(fmtDay(d.date)); }).join('<br>') : 'None yet. Add payment dates to yearly and quarterly bills to see when they land.') + '</div>');
    notes.push('<div><b>Months that go negative</b>' + (neg.length ? neg.map(function (b) { return esc(monthLabel(b.month, true)) + ' (' + esc(fmt(b.net)) + ')'; }).join(', ') : 'None. Every month brings in more than goes out.') + '</div>');
    notes.push('<div><b>Over the year</b>About ' + esc(fmt(cf[cf.length - 1].cum - (cf.start || 0))) + ' left over by the end of ' + esc(monthLabel(cf[cf.length - 1].month, true)) + ', starting from the rest of this month.</div>');
    $('#cfNote').innerHTML = '<div class="cf-note">' + notes.join('') + '</div>';
  }
  var wi = { pct: 0, off: {} };
  function renderWhatIf() {
    var items = liveList(state.expenses.concat(state.subs)).filter(function (i) { return MP.line(i).counted; });
    $('#wiList').innerHTML = items.length ? items.map(function (i) {
      return '<label class="chk"><input type="checkbox" data-wi="' + esc(i.id) + '"' + (wi.off[i.id] ? ' checked' : '') + '><span>' + esc(i.name || 'Untitled') + ' <em>' + esc(fmt(MP.line(i).monthly)) + '</em></span></label>';
    }).join('') : '<p class="empty-msg">Add bills or subscriptions to try leaving them out.</p>';
    updateWhatIf();
  }
  function updateWhatIf() {
    var now = totalsNow(state), s = MP.clone(state);
    s.expenses = s.expenses.filter(function (e) { return !wi.off[e.id]; }); s.subs = s.subs.filter(function (e) { return !wi.off[e.id]; });
    var t = totalsNow(s), left = t.left + Math.round(t.inc * wi.pct / 100), d = left - now.left;
    $('#wiIncOut').textContent = (wi.pct > 0 ? '+' : '') + wi.pct + '%';
    $('#wiResult').innerHTML = '<div class="live-k' + (left < 0 ? ' neg' : '') + '">' + (left < 0 ? 'Overcommitted' : 'Unallocated') + ' each month</div><div class="live-v' + (left < 0 ? ' neg' : '') + '">' + moneyHTML(Math.abs(left)) + '</div>' +
      '<p class="wi-delta">' + (d === 0 ? 'Same as your plan now.' : '<b class="' + (d > 0 ? 'wi-up' : 'wi-down') + '">' + (d > 0 ? '+' : '−') + esc(fmt(Math.abs(d))) + '</b> a month compared with your plan, <b>' + (d > 0 ? '+' : '−') + esc(fmt(Math.abs(d) * 12)) + '</b> over a year.') + '</p>';
  }
  function renderInsights(t) { renderHistory(); renderTargets(t); renderCashflow(); renderWhatIf(); }
  function openTargets() {
    var tg = state.targets || {};
    $('#tSpend').value = tg.spend === '' || tg.spend == null ? '' : tg.spend; $('#tSave').value = tg.save === '' || tg.save == null ? '' : tg.save; $('#tLeft').value = tg.left === '' || tg.left == null ? '' : tg.left;
    $('#tErr').textContent = ''; $('#tgtDlg').showModal();
  }
  function saveTargets() {
    var v = {}, err = '';
    [['spend', '#tSpend'], ['save', '#tSave'], ['left', '#tLeft']].forEach(function (p) {
      var raw = $(p[1]).value.trim(); if (raw === '') { v[p[0]] = ''; return; }
      var n = Number(raw); if (!isFinite(n) || n < 0 || n > 100 || Math.round(n) !== n) err = 'Use whole numbers from 0 to 100.'; else v[p[0]] = n;
    });
    if (err) { $('#tErr').textContent = err; return; }
    state.targets = MP.normTargets(Object.assign({}, state.targets, v));
    settle('#tgtDlg', '#tSaveBtn'); save(); renderOutputs(); toast('Targets saved.');
  }

  /* ---------- dialogs: lock the page behind them and stay clear of the on-screen keyboard ---------- */
  var scrollLock = { n: 0, y: 0, fixed: false };
  function lockPage() {
    if (scrollLock.n++ > 0) return;
    var touch = window.matchMedia && window.matchMedia('(max-width: 1000px), (pointer: coarse)').matches, de = document.documentElement;
    scrollLock.y = window.pageYOffset || de.scrollTop || 0; scrollLock.fixed = touch;
    if (touch) { var b = document.body.style; b.position = 'fixed'; b.top = (-scrollLock.y) + 'px'; b.left = '0'; b.right = '0'; b.width = '100%'; }
    else de.style.overflow = 'hidden';
  }
  function unlockPage() {
    if (scrollLock.n === 0 || --scrollLock.n > 0) return;
    var de = document.documentElement, b = document.body.style;
    if (scrollLock.fixed) { b.position = ''; b.top = ''; b.left = ''; b.right = ''; b.width = ''; de.style.scrollBehavior = 'auto'; window.scrollTo(0, scrollLock.y); de.style.scrollBehavior = ''; }
    else de.style.overflow = '';
  }
  function wireViewport() {
    var orig = HTMLDialogElement.prototype.showModal, origin = null, originAt = 0;
    document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('button, a, .crow, .acct'); if (t) { origin = t; originAt = Date.now(); } }, true);
    HTMLDialogElement.prototype.showModal = function () {
      var wasOpen = this.open, r = orig.apply(this, arguments);
      if (!wasOpen) { lockPage(); this.addEventListener('close', unlockPage, { once: true }); openMotion(this, Date.now() - originAt < 900 ? origin : null); }
      return r;
    };
    var vv = window.visualViewport, root = document.documentElement;
    function apply(reveal) {
      if (!vv) return;
      var open = !!document.querySelector('dialog[open]'), kb = open && (window.innerHeight - vv.height > 120);
      root.classList.toggle('kb-open', kb);
      root.style.setProperty('--vv-top', vv.offsetTop + 'px'); root.style.setProperty('--vv-h', vv.height + 'px');
      if (kb && reveal) {
        var a = document.activeElement;
        if (a && a.closest && a.closest('dialog[open]') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) a.scrollIntoView({ block: 'center' });
      }
    }
    if (vv) { vv.addEventListener('resize', function () { apply(true); }); vv.addEventListener('scroll', function () { apply(false); }); }
    document.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('dialog')) setTimeout(function () { apply(true); }, 350); });
    document.addEventListener('focusout', function () { setTimeout(function () { apply(false); }, 200); });
    document.addEventListener('close', function () { setTimeout(function () { apply(false); }, 0); }, true);
  }

  /* ---------- motion ---------- */
  var reducedMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(reducedMq && reducedMq.matches); }
  var EASE = 'cubic-bezier(.2,.7,.2,1)';

  /* Tab glide: the leading edge moves first and the trailing edge catches up */
  function placeInd(box, animate) {
    if (!box) return;
    var ind = box.querySelector('.nav-ind'), act = box.querySelector('a.active');
    if (!ind) return;
    if (!act || !act.offsetWidth) { ind.style.opacity = '0'; ind._pos = null; return; }
    var vert = box.classList.contains('nav'), pS = vert ? 'top' : 'left', pE = vert ? 'bottom' : 'right', st, en;
    if (vert) { st = act.offsetTop; en = box.clientHeight - act.offsetTop - act.offsetHeight; }
    else { st = act.offsetLeft; en = box.clientWidth - act.offsetLeft - act.offsetWidth; ind.style.top = act.offsetTop + 'px'; ind.style.bottom = (box.clientHeight - act.offsetTop - act.offsetHeight) + 'px'; }
    var prev = ind._pos, glide = !!(animate && prev && !reduced() && st !== prev.st);
    if (glide) {
      var leadIsStart = !(st > prev.st);
      ind.style.transitionProperty = pS + ', ' + pE + ', opacity';
      ind.style.transitionTimingFunction = 'cubic-bezier(.3,.9,.3,1)';
      ind.style.transitionDuration = (leadIsStart ? '170ms, 300ms' : '300ms, 170ms') + ', 160ms';
      ind.style.transitionDelay = (leadIsStart ? '0ms, 80ms' : '80ms, 0ms') + ', 0ms';
    } else ind.style.transition = 'none';
    ind.style[pS] = st + 'px'; ind.style[pE] = en + 'px'; ind.style.opacity = '1';
    if (!glide) { void ind.offsetWidth; ind.style.transition = ''; }
    ind._pos = { st: st, en: en };
  }
  function placeInds(animate) { placeInd($('.nav'), animate); placeInd($('.tabbar'), animate); }

  /* Pulse to confirm */
  function pulse(btn, danger) {
    if (!btn || reduced()) return;
    btn.classList.remove('pulse', 'pulse-danger'); void btn.offsetWidth;
    btn.classList.add(danger || btn.classList.contains('danger') ? 'pulse-danger' : 'pulse');
    setTimeout(function () { btn.classList.remove('pulse', 'pulse-danger'); }, 560);
  }
  function settle(dlgSel, btnSel) {
    var b = btnSel && $(btnSel);
    if (!b || reduced()) { closeIf(dlgSel); return; }
    pulse(b); setTimeout(function () { closeIf(dlgSel); }, 200);
  }

  /* Button to progress bar and back */
  function withProgress(btn, work, ok) {
    if (!btn || !work || !work.then || btn.classList.contains('is-progress')) return;
    var t0 = Date.now(); btn.style.minWidth = btn.offsetWidth + 'px'; btn.classList.add('is-progress'); btn.setAttribute('aria-busy', 'true');
    function finish() {
      setTimeout(function () {
        btn.classList.remove('is-progress'); btn.removeAttribute('aria-busy');
        setTimeout(function () { btn.style.minWidth = ''; if (ok && ok()) pulse(btn); }, reduced() ? 0 : 300);
      }, reduced() ? 0 : Math.max(0, 360 - (Date.now() - t0)));
    }
    work.then(finish, finish);
  }

  /* Expand the same element: a desktop dialog grows out of the button or card that opened it */
  function openMotion(dlg, origin) {
    if (reduced() || !dlg.animate) return;
    var sheet = dlg.classList.contains('sheet') && window.matchMedia('(max-width: 720px)').matches;
    if (sheet) { dlg.animate([{ transform: 'translateY(48px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: EASE }); return; }
    var D = dlg.getBoundingClientRect(); if (!D.width) return;
    var S = origin && origin.isConnected ? origin.getBoundingClientRect() : null;
    if (!S || !S.width) { dlg.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE }); return; }
    var cl = function (v, lo, hi) { return Math.min(Math.max(v, lo), hi); };
    var x1 = cl(S.left, D.left, D.right), x2 = cl(S.right, D.left, D.right), y1 = cl(S.top, D.top, D.bottom), y2 = cl(S.bottom, D.top, D.bottom);
    dlg.animate([{ clipPath: 'inset(' + (y1 - D.top) + 'px ' + (D.right - x2) + 'px ' + (D.bottom - y2) + 'px ' + (x1 - D.left) + 'px round 8px)', opacity: .25 },
      { clipPath: 'inset(0px 0px 0px 0px round 16px)', opacity: 1 }], { duration: 320, easing: EASE });
  }

  /* Rubber band: sheets follow your finger down, and resist like elastic when pulled up past their rest position */
  function rubber(x) { return 56 * (1 - 1 / (x * 0.5 / 56 + 1)); }
  function sheetOffset(dy) { return dy >= 0 ? dy : -rubber(-dy); }
  function wireSheets() {
    Array.prototype.forEach.call(document.querySelectorAll('dialog.sheet'), function (dlg) {
      var g = document.createElement('div'); g.className = 'grab'; g.setAttribute('aria-hidden', 'true'); dlg.insertBefore(g, dlg.firstChild);
      var drag = null, handles = [g, dlg.querySelector('h2')];
      function down(e) {
        if (!window.matchMedia('(max-width: 720px)').matches || (e.pointerType === 'mouse' && e.button !== 0)) return;
        drag = { y: e.clientY, t: Date.now(), dy: 0, id: e.pointerId, el: e.currentTarget };
        try { drag.el.setPointerCapture(e.pointerId); } catch (x) {}
      }
      function move(e) { if (!drag || e.pointerId !== drag.id) return; drag.dy = e.clientY - drag.y; dlg.style.transform = 'translateY(' + sheetOffset(drag.dy) + 'px)'; }
      function up(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var dy = drag.dy, v = dy / Math.max(1, Date.now() - drag.t), at = sheetOffset(dy); drag = null;
        if (dy > 110 || v > 0.7) {
          var h = dlg.getBoundingClientRect().height;
          if (!dlg.animate || reduced()) { dlg.style.transform = ''; dlg.close(); return; }
          var out = dlg.animate([{ transform: 'translateY(' + at + 'px)' }, { transform: 'translateY(' + (h + 60) + 'px)' }], { duration: 190, easing: 'ease-in', fill: 'forwards' });
          out.onfinish = function () { dlg.style.transform = ''; dlg.close(); out.cancel(); };
        } else {
          dlg.style.transform = '';
          if (dlg.animate && !reduced() && at) dlg.animate([{ transform: 'translateY(' + at + 'px)' }, { transform: 'translateY(0)' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.3,1)' });
        }
      }
      handles.forEach(function (el) { if (!el) return; el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
    });
  }
  function wireMotion() {
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { placeInds(false); });
    if (reducedMq) { var f = function () { placeInds(false); }; if (reducedMq.addEventListener) reducedMq.addEventListener('change', f); }
  }

  /* ---------- batch 7: ending soon, cash runway, ISA allowance ---------- */
  function renderEnding() {
    var host = $('#endingSoon'), list = MP.endingSoon(state, todayISO(), 120);
    if (!list.length) { host.innerHTML = '<p class="empty-msg">Nothing ends in the next 4 months. Add an end date to a loan, contract or trial in your Plan and it will show here.</p>'; return; }
    var net = sum(list.map(function (x) { return x.effect; }));
    host.innerHTML = '<ul class="up-list">' + list.slice(0, 3).map(function (x) {
      var o = MP.parseISO(x.end), pos = x.effect > 0, away = x.inDays === 0 ? 'today' : x.inDays === 1 ? 'tomorrow' : 'in ' + x.inDays + ' days';
      return '<li class="up"><span class="up-date"><b>' + o.d + '</b>' + esc(fmtDay(x.end).replace(/^\d+\s/, '')) + '</span><span class="up-main"><span class="up-name">' + esc(x.item.name || 'Untitled') +
        '</span><span class="up-sub">' + (x.kind === 'income' ? 'Income ends' : x.kind === 'deductions' ? 'Pay deduction ends' : 'Last payment') + ' ' + away + '</span></span><span class="up-v ' + (pos ? 'pos' : 'neg') + '">' + (pos ? '+' : '−') + esc(fmt(Math.abs(x.effect))) + '<small>a month</small></span></li>';
    }).join('') + '</ul><p class="up-more">' + (list.length > 3 ? 'And ' + (list.length - 3) + ' more. ' : '') + (net >= 0 ? 'Once they’ve all ended you’ll have <b>' + esc(fmt(net)) + '</b> a month more unallocated.' : 'Once they’ve all ended you’ll have <b>' + esc(fmt(-net)) + '</b> a month less unallocated.') + '</p>';
  }
  function monthsText(m) { var v = Math.round(m * 10) / 10; return (v >= 10 ? String(Math.round(v)) : String(v)); }
  function runwayHTML(full) {
    var r = MP.cashRunway(state, todayISO());
    if (!r.accounts.length) return '<p class="empty-msg">Add a current, savings or Cash ISA account in Net worth and record its balance to see how long your cash would last.</p>';
    if (!(r.spend > 0)) return '<p class="empty-msg">Add your bills and subscriptions in Plan to see how many months your cash would cover.</p>';
    var months = Math.max(0, r.months), pct = Math.min(1, months / 6), mt = monthsText(months), unit = mt === '1' ? 'month' : 'months';
    var meter = '<div class="meter emerald run-meter" role="img" aria-label="' + esc(mt + ' months, the bar fills at 6') + '"><i style="width:' + (pct * 100).toFixed(1) + '%"></i></div>';
    var warns = (r.cash < 0 ? '<p class="warn-line">Your cash accounts add up to less than zero.</p>' : '') + (r.stale ? '<p class="warn-line">Some balances were recorded over 6 weeks ago (the oldest is ' + esc(fmtDay(r.oldest, true)) + '). Record fresh ones for a reliable figure.</p>' : '');
    if (!full) return '<div class="rw-top"><div class="big-fig gold">' + esc(mt) + '<small>' + unit + '</small></div><span class="pill">' + esc(mt) + ' / 6 months</span></div>' +
      '<p class="run-note"><b>' + esc(fmt(r.cash)) + '</b> cash covers <b>' + esc(fmt(r.spend)) + '</b> a month.</p><p class="run-sub">From your current, savings and Cash ISA balances.</p>' + meter + warns;
    return '<div class="big-fig gold">' + esc(mt) + '<small>' + unit + ' of spending</small></div>' + meter +
      '<p class="run-note"><b>' + esc(fmt(r.cash)) + '</b> in cash covers <b>' + esc(fmt(r.spend)) + '</b> a month of bills, expenses and subscriptions. Savings contributions aren’t counted as spending. The bar fills at 6 months.</p>' + warns +
      '<ul class="run-list">' + r.accounts.map(function (a) { return '<li><span>' + esc(a.name || 'Untitled') + ', ' + esc(fmtDay(a.date, true)) + '</span><b>' + esc(fmt(a.pence)) + '</b></li>'; }).join('') + '</ul>';
  }
  function isaHTML(full) {
    var r = MP.isaStatus(state, todayISO());
    if (!r.any) return '<p class="empty-msg">Open the options on a savings item in Plan and choose which ISA it counts towards, then add what you’ve already paid in this tax year.</p>' +
      (full ? '<button class="btn" type="button" data-isa-set>Update ISA figures</button>' : '');
    var scale = Math.max(r.limit, r.total) || 1, w = function (v) { return (v / scale * 100).toFixed(2) + '%'; };
    var bar = '<div class="isa-bar" role="img" aria-label="' + esc('Used ' + fmt(r.total) + ' of ' + fmt(r.limit)) + '"><i style="width:' + w(r.paidTotal) + ';background:var(--g-emerald)"></i><i style="width:' + w(r.plannedTotal) + ';background:var(--g-gold-soft)"></i>' +
      (r.total > r.limit ? '<span class="lim" style="left:' + w(r.limit) + '"></span>' : '') + '</div>' +
      '<div class="isa-key"><span><i style="background:var(--g-emerald)"></i>Paid in ' + esc(fmt(r.paidTotal)) + '</span><span><i style="background:var(--g-gold-soft)"></i>Planned ' + esc(fmt(r.plannedTotal)) + '</span></div>';
    var head = '<div class="isa-top"><div class="big-fig' + (r.over ? ' neg' : ' gold') + '">' + moneyHTML(r.total) + '<small>of ' + esc(fmt(r.limit)) + '</small></div>' + (full ? '<button class="btn" type="button" data-isa-set>Update ISA figures</button>' : '') + '</div>';
    if (!full) return head + bar + (r.over ? '<p class="warn-line">Your plan is <b>' + esc(fmt(r.total - r.limit)) + '</b> over this year’s allowance.</p>' : '<p class="isa-rem"><b>' + esc(fmt(r.remaining)) + '</b> remaining</p>');
    var note = r.over ? '<p class="warn-line">Your plan puts <b>' + esc(fmt(r.total - r.limit)) + '</b> over this year’s allowance. Reduce a payment or move it to a date after 5 April.</p>'
      : '<p class="run-note"><b>' + esc(fmt(r.remaining)) + '</b> would be left unused by ' + esc(fmtDay(r.end, true)) + '. Unused allowance doesn’t carry over. ' + r.daysLeft + ' days left in ' + esc(r.label) + '.</p>';
    if (r.asOf) note += '<p class="run-note">Paid in is what you confirmed on ' + esc(fmtDay(r.asOf, true)) + (r.sinceTotal ? ', plus <b>' + esc(fmt(r.sinceTotal)) + '</b> of planned payments since.' : '.') + '</p>';
    else if (r.sinceTotal) note += '<p class="run-note">Paid in assumes the dated payments in your plan have gone out since 6 April. Update your ISA figures to confirm the real amount.</p>';
    if (r.startYear === 2026) note += '<p class="run-note">From 6 April 2027 you can pay £12,000 a year into cash ISAs if you’re under 65. That limit is applied here automatically, and you can change it then.</p>';
    var facts = '<dl class="facts">' + MP.ISA_KEYS.map(function (k) {
      var x = r.rows[k]; if (!x.total) return '';
      return '<div><dt>' + esc(MP.ISA_LABEL[k]) + '</dt><dd>' + esc(fmt(x.paid)) + ' paid + ' + esc(fmt(x.planned)) + ' planned = ' + esc(fmt(x.total)) + '</dd></div>';
    }).join('') +
      (r.rows.lisa.total ? '<div><dt>Lifetime ISA limit</dt><dd class="' + (r.lisaOver ? 'neg' : '') + '">' + esc(fmt(r.rows.lisa.total)) + ' of ' + esc(fmt(r.lisaLimit)) + (r.lisaOver ? ', over the limit' : '') + '</dd></div>' +
        '<div><dt>Estimated government bonus (25%)</dt><dd>' + esc(fmt(r.lisaBonus)) + '</dd></div>' : '') +
      (r.cashLimit !== null ? '<div><dt>Cash ISA limit</dt><dd class="' + (r.cashOver ? 'neg' : '') + '">' + esc(fmt(r.rows.cash.total)) + ' of ' + esc(fmt(r.cashLimit)) + (r.cashOver ? ', over the limit' : '') + '</dd></div>' : '') + '</dl>' +
      '<p class="dlg-hint">Payments with a date land on their real dates. Others are spread evenly. These are your plan’s amounts, not figures from your accounts.</p>';
    return head + bar + note + facts;
  }
  /* Before a payment that counts towards an ISA is removed, bank what it has already paid so the total doesn't drop. */
  function settleIsa(item) {
    if (!item.isa) return;
    var r = MP.isaStatus(state, todayISO()); if (!r || !r.sinceTotal) return;
    var p = { asOf: todayISO() }; MP.ISA_KEYS.forEach(function (k) { p[k] = r.rows[k].paid ? r.rows[k].paid / 100 : ''; });
    state.isa.paid[String(r.startYear)] = p;
  }
  function renderOvCards() {
    $('#ovRunway').innerHTML = runwayHTML(false); $('#ovIsa').innerHTML = isaHTML(false);
    var ty = MP.taxYear(todayISO()); $('#ovIsaTitle').textContent = 'ISA allowance' + (ty ? ' ' + ty.label : '');
  }
  function renderIsaCard() {
    var ty = MP.taxYear(todayISO());
    $('#isaCard').innerHTML = '<div class="card-h"><div><h2>ISA allowance' + (ty ? ' ' + esc(ty.label) : '') + '</h2><p class="cap">How much of this tax year’s tax-free allowance your payments will use, based on the savings items you’ve marked in Plan.</p></div></div>' + isaHTML(true);
  }
  function renderNwRunway() { $('#nwRunway').innerHTML = runwayHTML(true); }
  function openIsa() {
    var r = MP.isaStatus(state, todayISO()), isa = MP.isaLimits(state.isa, r.startYear), entry = state.isa.paid[String(r.startYear)], paid = {}; setSyms();
    MP.ISA_KEYS.forEach(function (k) { paid[k] = r.rows[k].paid || (entry && entry[k] !== '') ? r.rows[k].paid / 100 : ''; });
    $('#isaYear').textContent = r.label;
    $('#iLimit').value = String(isa.limit); $('#iLisa').value = String(isa.lisaLimit); $('#iCash').value = isa.cashLimit === '' ? '' : String(isa.cashLimit);
    $('#iPaidCash').value = paid.cash === undefined || paid.cash === '' ? '' : String(paid.cash); $('#iPaidSs').value = paid.ss === undefined || paid.ss === '' ? '' : String(paid.ss); $('#iPaidLisa').value = paid.lisa === undefined || paid.lisa === '' ? '' : String(paid.lisa);
    $('#iErr').textContent = ''; $('#isaDlg').showModal();
  }
  function saveIsa() {
    var fields = [['#iLimit', 'Overall allowance', true], ['#iLisa', 'Lifetime ISA limit', true], ['#iCash', 'Cash ISA limit', false], ['#iPaidCash', 'Paid into Cash ISAs', false], ['#iPaidSs', 'Paid into Stocks and shares ISAs', false], ['#iPaidLisa', 'Paid into your Lifetime ISA', false]], v = {};
    for (var i = 0; i < fields.length; i++) {
      var p = MP.parseAmount($(fields[i][0]).value);
      if (p.state === 'invalid') { $('#iErr').textContent = fields[i][1] + ': ' + p.error; $(fields[i][0]).focus(); return; }
      if (p.state === 'empty' && fields[i][2]) { $('#iErr').textContent = fields[i][1] + ': enter an amount.'; $(fields[i][0]).focus(); return; }
      v[fields[i][0]] = p.state === 'ok' ? p.pence / 100 : '';
    }
    var year = String(MP.isaStatus(state, todayISO()).startYear), paid = Object.assign({}, state.isa.paid);
    if (paid[year] || ['#iPaidCash', '#iPaidSs', '#iPaidLisa'].some(function (k) { return v[k] !== ''; })) paid[year] = { cash: v['#iPaidCash'], ss: v['#iPaidSs'], lisa: v['#iPaidLisa'], asOf: todayISO() };
    var limits = Object.assign({}, state.isa.limits); limits[year] = { limit: v['#iLimit'], lisaLimit: v['#iLisa'], cashLimit: v['#iCash'] };
    state.isa = MP.normIsa(Object.assign({}, state.isa, { limits: limits, paid: paid }));
    settle('#isaDlg', '#iSave'); save(); renderOutputs(); toast('ISA figures saved.');
  }

  /* ---------- views ---------- */
  var VIEWS = ['overview', 'plan', 'goals', 'networth', 'insights', 'preferences'];
  function showView(v, focus) {
    if (v === 'settings') v = 'preferences';      // links saved before the rename still work
    if (VIEWS.indexOf(v) < 0) v = 'overview';
    VIEWS.forEach(function (x) { $('#view-' + x).hidden = x !== v; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (a) {
      var on = a.getAttribute('data-view') === v;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    placeInds(!!focus);
    renderOutputs();
    window.scrollTo(0, 0);
    if (focus) { var h = $('#view-' + v + ' h1'); if (h) h.focus({ preventScroll: true }); }
  }
  function go(v) { if (location.hash !== '#' + v) location.hash = v; else showView(v, true); }
  function setTheme(t) { document.documentElement.dataset.theme = t; lsSet(K.theme, t); renderSettings(); renderOutputs(); }

  /* ---------- styled confirmation ---------- */
  function confirmBox(o) {
    var d = $('#confirmDlg'), ok = $('#cdOk');
    $('#cdTitle').textContent = o.title; $('#cdBody').textContent = o.body; ok.textContent = o.ok; ok.className = 'btn ' + (o.danger ? 'danger' : 'primary');
    return new Promise(function (resolve) {
      function done(v) { d.oncancel = null; if (d.open) d.close(); resolve(v); }
      ok.onclick = function () { pulse(ok, o.danger); setTimeout(function () { done(true); }, reduced() ? 0 : 200); }; $('#cdCancel').onclick = function () { done(false); };
      d.oncancel = function (e) { e.preventDefault(); done(false); };
      d.showModal(); $('#cdCancel').focus();
    });
  }

  /* ---------- phone editing: compact rows and an edit sheet ---------- */
  var compactMq = window.matchMedia ? window.matchMedia('(max-width: 720px)') : null;
  function isCompact() { return !!(compactMq && compactMq.matches); }
  var editing = null, NOUN = { income: 'income', deductions: 'pay deduction', expenses: 'expense', subs: 'subscription' };
  function makeCompactRow(kind, item) {
    var b = document.createElement('button'), l = MP.line(item), p = MP.parseAmount(item.amount);
    b.type = 'button'; b.className = 'crow' + (l.issue ? ' has-err' : '');
    var amt = p.state === 'ok' ? fmt(p.pence) : (p.state === 'invalid' ? String(item.amount) : 'No amount');
    var nd = MP.nextDue(item, todayISO());
    var sub = l.issue ? 'Needs fixing, not counted' : amt + ', ' + (FREQ[item.freq] ? FREQ[item.freq].label.toLowerCase() : item.freq) + (kind === 'expenses' ? ', ' + MP.groupOf(item) : kind === 'deductions' ? ', ' + item.cat : kind === 'income' && item.basis === 'gross' ? ', before deductions' : '') + (nd ? ', next ' + fmtDay(nd) : '') + (MP.parseISO(item.end) ? ', ends ' + fmtDay(item.end, true) : '') + (item.isa && MP.ISA_LABEL[item.isa] ? ', ' + MP.ISA_LABEL[item.isa] : '');
    if (MP.phase(item, todayISO()) === 'future') { sub = amt + ', starts ' + fmtDay(item.start, true) + ', not counted yet'; b.classList.add('is-ended'); }
    else if (!MP.live(item, todayISO())) { sub = 'Ended ' + fmtDay(item.end, true) + ', not counted'; b.classList.add('is-ended'); }
    b.innerHTML = '<span class="crow-main"><span class="crow-name">' + esc(item.name || 'Untitled') + '</span><span class="crow-sub">' + esc(sub) + '</span></span>' +
      '<span class="crow-v">' + (l.counted && MP.live(item, todayISO()) ? esc(fmt(l.monthly)) + '<small>a month</small>' : '') + '</span>';
    b.setAttribute('aria-label', 'Edit ' + (item.name || 'untitled ' + NOUN[kind]) + (l.counted ? ', ' + fmt(l.monthly) + ' a month' : ''));
    if (readOnly) b.disabled = true;
    b.addEventListener('click', function () { openEditor(kind, item, false); });
    return b;
  }
  function fillSelect(sel, options, value, unknownLabel) {
    sel.innerHTML = '';
    if (value && !options.some(function (o) { return o[0] === value; })) options = options.concat([[value, unknownLabel]]);
    options.forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op); });
    sel.value = value;
  }
  function openEditor(kind, item, isNew) {
    editing = { kind: kind, item: item };
    $('#edTitle').textContent = (isNew ? 'Add ' : 'Edit ') + NOUN[kind];
    $('#edName').value = item.name || ''; $('#edAmt').value = item.amount === '' ? '' : String(item.amount); $('#edSym').textContent = SYMBOLS[cur()];
    fillSelect($('#edFreq'), Object.keys(FREQ).map(function (k) { return [k, FREQ[k].label]; }), item.freq, 'Unrecognised (not counted)');
    $('#edDue').value = MP.parseISO(item.due) ? item.due : '';
    $('#edStart').value = MP.parseISO(item.start) ? item.start : '';
    $('#edEnd').value = MP.parseISO(item.end) ? item.end : '';
    $('#edIsaWrap').hidden = !(kind === 'expenses' && item.cat === 'Savings');
    fillSelect($('#edIsa'), [['', 'Not an ISA']].concat(MP.ISA_KEYS.map(function (k) { return [k, MP.ISA_LABEL[k]]; })), item.isa || '', item.isa);
    $('#edCatWrap').hidden = kind === 'subs';
    $('#edCatLabel').textContent = kind === 'income' ? 'Pay is' : kind === 'deductions' ? 'Type' : 'Group';
    if (kind === 'expenses') fillSelect($('#edCat'), EXP_CATS.map(function (c) { return [c, c]; }), item.cat, item.cat + ' (shown as Other)');
    else if (kind === 'deductions') fillSelect($('#edCat'), MP.DED_CATS.map(function (c) { return [c, c]; }), item.cat, item.cat);
    else if (kind === 'income') fillSelect($('#edCat'), [['', 'Take-home'], ['gross', 'Before deductions']], item.basis || '', item.basis);
    updateEditor(); $('#editDlg').showModal();
    if (isNew) $('#edName').focus();
  }
  function updateEditor() {
    var it = editing.item, l = MP.line(it), bad = MP.parseAmount(it.amount).state === 'invalid';
    $('#edErr').hidden = !l.issue; $('#edErr').textContent = l.issue ? l.issue + ' Not counted until fixed.' : '';
    $('#edAmt').classList.toggle('invalid', bad); $('#edAmt').setAttribute('aria-invalid', bad ? 'true' : 'false');
    var nd = MP.nextDue(it, todayISO());
    $('#edMon').textContent = (l.counted ? fmt(l.monthly) + ' a month on average, ' + fmt(l.annual) + ' a year.' : '') + (nd ? ' Next payment ' + fmtDay(nd, true) + '.' : '') + (MP.phase(it, todayISO()) === 'future' ? ' Not counted until ' + fmtDay(it.start, true) + '.' : '') + (MP.parseISO(it.end) ? (MP.phase(it, todayISO()) !== 'ended' ? ' Counted until ' : ' Ended on ') + fmtDay(it.end, true) + '.' : '');
  }
  function closeEditor() {
    if (!editing) return;
    var k = editing.kind, it = editing.item; editing = null;
    if (!String(it.name || '').trim() && MP.parseAmount(it.amount).state === 'empty') { var i = state[k].indexOf(it); if (i > -1) { state[k].splice(i, 1); save(); } }
    renderList(k); renderOutputs();
  }

  function wireTips() {
    var tip = $('#tip'), active = null;
    function place(x0, y0) {
      var x = x0 + 14, y = y0 + 14, w = tip.offsetWidth, h = tip.offsetHeight;
      if (x + w > window.innerWidth - 8) x = x0 - w - 14;
      if (y + h > window.innerHeight - 8) y = y0 - h - 14;
      tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
    }
    function show(el, x, y) {
      var p = el.getAttribute('data-tip').split('|');
      tip.innerHTML = '<b>' + esc(p[0]) + '</b>' + p.slice(1).map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('');
      tip.classList.add('show'); active = el; place(x, y);
    }
    function showAt(el) { var r = el.getBoundingClientRect(); show(el, r.left + r.width / 2, r.top + r.height / 2); }
    function hide() { tip.classList.remove('show'); active = null; }
    document.addEventListener('mouseover', function (e) {
      var el = e.target.closest && e.target.closest('[data-tip]');
      if (!el) { if (active && document.activeElement !== active) hide(); return; }
      show(el, e.clientX, e.clientY);
    });
    document.addEventListener('mousemove', function (e) { if (tip.classList.contains('show') && active && document.activeElement !== active) place(e.clientX, e.clientY); });
    document.addEventListener('focusin', function (e) { var el = e.target.closest && e.target.closest('[data-tip]'); if (el) showAt(el); else hide(); });
    document.addEventListener('focusout', function (e) { if (e.target === active) hide(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    document.addEventListener('click', function (e) {          // tap support on touch screens
      var el = e.target.closest && e.target.closest('[data-tip]');
      if (el) showAt(el); else hide();
    });
    window.addEventListener('scroll', hide, { passive: true });
  }

  function wire() {
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target : null; if (!t) return;
      var a = t.closest('[data-add]'); if (a && !a.disabled) addItem(a.getAttribute('data-add'));
      var r = t.closest('[data-snap-restore]'); if (r && !r.disabled) restoreSnapshot(r.getAttribute('data-snap-restore'));
      var dl = t.closest('[data-snap-dl]');
      if (dl) { var s = snapById(dl.getAttribute('data-snap-dl')); if (s) download('monthly-picture-copy-' + s.at.slice(0, 10) + '.json', JSON.stringify(s, null, 2), 'application/json'); }
      var raw = t.closest('[data-raw-dl]');
      if (raw) download('monthly-picture-unreadable-data.txt', lsGet(raw.getAttribute('data-raw-dl')) || '', 'text/plain');
    });
    function on(id, ev, fn) { $(id).addEventListener(ev, fn); }
    on('#exportJson', 'click', exportJson); on('#nudgeBackup', 'click', exportJson); on('#exportCsv', 'click', exportCsv);
    on('#importJson', 'click', function () { $('#fileInput').value = ''; $('#fileInput').click(); });
    on('#openRecovery', 'click', openSnapshots); on('#setSyncBtn', 'click', openSyncDlg);
    on('#loadSample', 'click', function () {
      confirmBox({ title: 'Load the sample data?', body: 'Your numbers will be replaced with made-up figures, including balances, goals and past months. A copy is kept under Earlier versions, and you can go back to it at any time.' + (syncOn() ? ' Sync pauses while the sample is showing.' : ''), ok: 'Load sample data', danger: true })
        .then(function (yes) {
          if (!yes) return;
          var s = sampleState(), own = !state.sample && !MP.isPristine(state), back = state.returnTo; s.currency = cur();
          if (!replaceState(s, 'Before loading sample data', 'Sample data loaded.')) return;
          state.returnTo = own ? (loadSnaps()[0] || {}).id || '' : back || ''; writeData(); renderBanners();
        });
    });
    on('#clearAll', 'click', function () {
      confirmBox({ title: 'Clear everything?', body: 'This removes your income, pay deductions, bills, subscriptions, accounts and balances, goals, targets, ISA figures and monthly history.' + (syncOn() ? ' Sync is on, so your other devices will be cleared too, although past months may stay in the synced history.' : '') + ' A copy is kept under Earlier versions, and you can undo straight afterwards.', ok: 'Clear everything', danger: true })
        .then(function (yes) { if (yes) { clearAll(); go('plan'); } });
    });
    on('#fileInput', 'change', function (e) { if (e.target.files[0]) handleImport(e.target.files[0]); });
    on('#imConfirm', 'click', confirmImport);
    on('#imCancel', 'click', function () { pendingImport = null; $('#importDlg').close(); });
    on('#snapClose', 'click', function () { $('#snapDlg').close(); });
    on('#rcBackup', 'click', function () { $('#fileInput').value = ''; $('#fileInput').click(); });
    on('#rcDownload', 'click', function () { var k = lsJSON(K.unreadable); download('monthly-picture-unreadable-data.txt', k ? k.raw : '', 'text/plain'); });
    on('#rcFresh', 'click', function () {
      confirmBox({ title: 'Start with an empty page?', body: 'The damaged data stays saved under Earlier versions so it can still be downloaded.', ok: 'Start empty', danger: true }).then(function (yes) {
        if (!yes) return;
        closeIf('#recoverDlg'); readOnly = false; readOnlyReason = ''; state = blankState('GBP'); rev = 0; save(); renderAll(); startSync();
      });
    });
    on('#recoverDlg', 'cancel', function (e) { e.preventDefault(); });
    on('#readOnlyAction', 'click', function () { var k = lsJSON(K.unreadable); openRecovery(k ? k.raw : '', 'current'); });
    on('#legacyReview', 'click', reviewLegacy);
    on('#bannerClear', 'click', function () { clearAll(); go('plan'); });
    on('#bannerReturn', 'click', function () {
      var s = snapById(state.returnTo); if (!s) { renderBanners(); return; }
      replaceState(s.state, 'Sample figures you had changed', 'Your own numbers are back.');
    });
    on('#bannerKeep', 'click', function () {
      (syncOn() ? confirmBox({ title: 'Keep these as your numbers?', body: 'Sync is on, so these figures will replace your synced numbers on every device.', ok: 'Keep these', danger: true }) : Promise.resolve(true)).then(function (yes) { if (yes) keep(); });
    });
    function keep() {
      var removed = keepSample(); save(); renderAll();
      if (removed) toast('Kept. The sample’s made-up past months were removed, so your history will only ever hold real months.');
    }
    on('#jumpEntry', 'click', function () { go('plan'); });
    on('#currency', 'change', function (e) { state.currency = e.target.value; save(); renderAll(); });
    on('#themeDark', 'click', function () { setTheme('dark'); });
    on('#themeLight', 'click', function () { setTheme('light'); });
    window.addEventListener('hashchange', function () { var v = location.hash.slice(1); if (v !== 'selftest') showView(v, true); });
    Array.prototype.forEach.call(document.querySelectorAll('.js-status'), function (c) {
      c.addEventListener('click', function () { if (syncOn() && !currentPass()) openPassDlg(); else openSyncDlg(); });
    });
    $('#syCancel').addEventListener('click', function () { $('#syncDlg').close(); });
    $('#syClose').addEventListener('click', function () { $('#syncDlg').close(); });
    $('#syConnect').addEventListener('click', function () { withProgress($('#syConnect'), connect(), function () { return syncOn() && !engine.lastError(); }); });
    $('#syPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') connect(); });
    $('#syDisconnect').addEventListener('click', function () { disconnect(false); });
    $('#sySyncNow').addEventListener('click', function () {
      if (!currentPass()) { closeIf('#syncDlg'); openPassDlg(); return; }
      syMsg('Syncing…');
      var p = engine.run(true).then(function () { var e = engine.lastError(); if (e) syMsg(e.message, 'bad'); else if (state.sample) syMsg('Sync is paused while sample figures are showing.', ''); else syMsg('All synced.', 'ok'); });
      withProgress($('#sySyncNow'), p, function () { return !engine.lastError(); });
    });
    $('#syPassToggle').addEventListener('click', function () {
      if (cfg.pass) { var p = cfg.pass; setPass(p, false); }
      else if (currentPass()) setPass(currentPass(), true);
      else { closeIf('#syncDlg'); openPassDlg(); return; }
      showSyncState();
    });
    $('#pdUnlock').addEventListener('click', function () { withProgress($('#pdUnlock'), unlock(), function () { return !engine.lastError(); }); });
    $('#pdPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') withProgress($('#pdUnlock'), unlock(), function () { return !engine.lastError(); }); });
    $('#pdCancel').addEventListener('click', function () { $('#passDlg').close(); });


    on('#edName', 'input', function () { if (editing) { editing.item.name = this.value.slice(0, MP.MAX_NAME); changed(); } });
    on('#edAmt', 'input', function () {
      if (!editing) return;
      var raw = this.value, p = MP.parseAmount(raw);
      editing.item.amount = p.state === 'empty' ? '' : (p.state === 'ok' ? p.pence / 100 : raw);
      updateEditor(); changed();
    });
    on('#edFreq', 'change', function () { if (editing) { editing.item.freq = this.value; updateEditor(); changed(); } });
    on('#edCat', 'change', function () { if (!editing) return; if (editing.kind === 'income') { if (this.value) editing.item.basis = this.value; else delete editing.item.basis; } else { editing.item.cat = this.value; if (editing.kind === 'expenses') { var sv = this.value === 'Savings'; $('#edIsaWrap').hidden = !sv; if (!sv && editing.item.isa) { delete editing.item.isa; $('#edIsa').value = ''; } } } changed(); });
    on('#edName', 'keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('#edAmt').focus(); } });
    on('#edAmt', 'keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); settle('#editDlg', '#edDone'); } });
    on('#edDone', 'click', function () { settle('#editDlg', '#edDone'); });
    on('#editDlg', 'close', closeEditor);
    on('#edDel', 'click', function () {
      var k = editing.kind, it = editing.item, list = state[k], idx = list.indexOf(it);
      editing = null; $('#editDlg').close();
      if (idx < 0) return;
      settleIsa(it); list.splice(idx, 1); renderList(k); changed();
      toast('Removed ' + (it.name ? '“' + it.name + '”' : 'the entry') + '.', function () { state[k].splice(Math.min(idx, state[k].length), 0, it); renderList(k); changed(); });
    });
    on('#addGoal', 'click', function () { openGoal(null); });
    document.addEventListener('click', function (e) { var t = e.target.closest ? e.target.closest('[data-new-goal]') : null; if (t && !readOnly) openGoal(null); });
    on('#gSavedFrom', 'change', syncGoalFields); on('#gMonthlyFrom', 'change', syncGoalFields);
    on('#gSave', 'click', saveGoal); on('#gCancel', 'click', function () { $('#goalDlg').close(); }); on('#gDelete', 'click', deleteGoal);
    on('#addAcct', 'click', function () { openAcct(null); }); on('#updBal', 'click', openBal);
    on('#bDate', 'change', fillBal); on('#aType', 'change', balKeys); on('#gSaved', 'input', function () { $('#gSavedDate').value = todayISO(); });
    on('#aSave', 'click', saveAcct); on('#aCancel', 'click', function () { $('#acctDlg').close(); }); on('#aDelete', 'click', deleteAcct);
    on('#bSave', 'click', saveBal); on('#bCancel', 'click', function () { $('#balDlg').close(); });
    on('#edStart', 'change', function () { if (editing) { editing.item.start = MP.parseISO(this.value) ? this.value : ''; updateEditor(); changed(); } });
    on('#edEnd', 'change', function () { if (editing) { editing.item.end = MP.parseISO(this.value) ? this.value : ''; updateEditor(); changed(); } });
    on('#edIsa', 'change', function () { if (editing) { if (this.value) editing.item.isa = this.value; else delete editing.item.isa; changed(); } });
    on('#edDue', 'change', function () { if (editing) { editing.item.due = MP.parseISO(this.value) ? this.value : ''; updateEditor(); changed(); } });
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target : null; if (!t) return;
      var g = t.closest('[data-goal-edit]'); if (g && !g.disabled) openGoal(g.getAttribute('data-goal-edit'));
      var a = t.closest('[data-acct]'); if (a && !a.disabled) openAcct(a.getAttribute('data-acct'));
      var bd = t.closest('[data-bal-del]');
      if (bd) {
        var ac = state.accounts.filter(function (x) { return x.id === acctEditing; })[0], bi = bd.getAttribute('data-bal-del');
        if (ac) {
          if (acctGone[bi]) delete acctGone[bi]; else acctGone[bi] = 1;
          renderAcctHistory(ac); var again = $('#aHistList [data-bal-del="' + bi + '"]'); if (again) again.focus();
        }
      }
    });
    on('#dedMoveBtn', 'click', openMove);
    on('#setTargets', 'click', openTargets); on('#tSaveBtn', 'click', saveTargets); on('#tCancel', 'click', function () { $('#tgtDlg').close(); });
    on('#wiInc', 'input', function () { wi.pct = +this.value; updateWhatIf(); });
    on('#wiReset', 'click', function () { wi = { pct: 0, off: {} }; $('#wiInc').value = 0; renderWhatIf(); });
    document.addEventListener('change', function (e) { var c = e.target.closest && e.target.closest('[data-wi]'); if (c) { if (c.checked) wi.off[c.getAttribute('data-wi')] = 1; else delete wi.off[c.getAttribute('data-wi')]; updateWhatIf(); } });
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target : null; if (!t) return;
      var m = t.closest('[data-move]');
      if (m) { var md = m.getAttribute('data-move'); if (md === 'cancel') doMove(md); else { pulse(m); setTimeout(function () { doMove(md); }, reduced() ? 0 : 200); } }
      if (t.closest('#markGross')) { var next = MP.clone(state), tg = {}; grossTarget().forEach(function (i) { tg[i.id] = 1; }); next.income.forEach(function (i) { if (tg[i.id]) i.basis = 'gross'; }); replaceState(next, 'Before marking pay as before deductions', 'Your income is now treated as pay before deductions.'); }
    });
    on('#iSave', 'click', saveIsa); on('#iCancel', 'click', function () { $('#isaDlg').close(); });
    document.addEventListener('click', function (e) { var t = e.target.closest ? e.target.closest('[data-isa-set]') : null; if (t && !readOnly) openIsa(); });
    if (compactMq) { if (compactMq.addEventListener) compactMq.addEventListener('change', renderPanels); else if (compactMq.addListener) compactMq.addListener(renderPanels); }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (syncOn() && engine.hasPendingWork() && !engine.isRunning()) engine.run(false); }
      else if (syncOn() && currentPass() && !readOnly) engine.run(false);
    });
    window.addEventListener('online', function () { if (syncOn() && currentPass() && !readOnly) engine.run(false); });
    window.addEventListener('storage', function (e) {
      if (e.storageArea !== localStorage) return;
      if (e.key === K.data && e.newValue) {
        try {
          var w = JSON.parse(e.newValue);
          if (isObj(w) && MP.hasLists(w.state) && typeof w.rev === 'number' && w.rev !== rev && !MP.isNewer(w)) { state = MP.normState(w.state); rev = w.rev; renderAll(); }
        } catch (x) {}
      }
      if (e.key === K.sync) { loadCfg(); setStatus(syncOn() ? 'pending' : 'local'); }
    });
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { renderOutputs(); placeInds(false); }, 150); });
    wireTips(); wireViewport(); wireSheets(); wireMotion();
  }

  /* ---------- start ---------- */
  function boot() {
    testStorage();
    var res = loadLocal();
    if (res.kind === 'ok') { state = res.state; rev = res.rev; }
    else if (res.kind === 'migrate') {
      state = res.state; rev = 1;
      var prior = MP.normState(JSON.parse(res.raw));
      if (!prior.sample) takeSnapshot('Copy from before the storage upgrade', prior);
      writeData();
      lsSet(K.mig, JSON.stringify({ at: new Date().toISOString(), from: K.legacy, legacyRaw: res.raw }));
    } else if (res.kind === 'newer') { state = res.state; rev = res.rev; readOnly = true; readOnlyReason = 'newer'; }
    else if (res.kind === 'unreadable') { state = MP.normState({ income: [], expenses: [], subs: [] }); readOnly = true; readOnlyReason = 'unreadable'; }
    else state = sampleState();

    loadCfg(); makeEngine();
    initMySpace(); initRecoveryStatus(); initPaymentFeed();
    wire(); renderAll(); showView(location.hash.slice(1), false);
    if (!storageOk) setStatus('bad', 'Not saving');
    else if (readOnly) setStatus('readonly');
    else setStatus('local');

    if (res.kind === 'unreadable') openRecovery(res.raw, res.source);
    if (res.kind === 'migrate') toast('Your saved numbers were moved to the new storage format. A copy from before the upgrade is under Earlier versions.', null, 9000);
    if (res.kind === 'ok') { dailySnapshot(); checkLocalLegacy(); }
    if (!readOnly && storageOk && !state.sample && MP.recordHistory(MP.clone(state), todayISO())) save();
    startSync();
  }
  boot();
})();
