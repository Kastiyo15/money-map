// Generated from src/core; npm run build.
var MP = (function () {
  'use strict';

  var SCHEMA = 2;                       // data format version written by this page
  var VERSION = '1.3.0, January 2027';
  var APP_ID = 'monthly-picture';
  var MAX_AMOUNT_PENCE = 1000000000;    // 10,000,000.00
  var MAX_NAME = 80;
  var KINDS = ['income', 'expenses', 'subs'];
  var EXP_CATS = ['Housing', 'Transport', 'Insurance', 'Bills', 'Debt', 'Savings', 'Other'];
  var DED_CATS = ['Tax and National Insurance', 'Pension', 'Student loan', 'Other deduction'];
  var FREQ = {
    weekly:      { label: 'Weekly',         perYear: 52 },
    fortnightly: { label: 'Every 2 weeks',  perYear: 26 },
    fourweekly:  { label: 'Every 4 weeks',  perYear: 13 },
    monthly:     { label: 'Monthly',        perYear: 12 },
    quarterly:   { label: 'Quarterly',      perYear: 4 },
    yearly:      { label: 'Yearly',         perYear: 1 }
  };
  var LOCAL_ONLY = ['sample', 'sampleEdited', 'returnTo', 'lastBackup'];                         // never leave this device
  var COMPARE_SKIP = ['sample', 'sampleEdited', 'returnTo', 'lastBackup', 'updatedAt', 'schemaVersion', 'history'];   // history is merged by month, never compared

  /* ---------- small helpers ---------- */
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function canonical(x) {
    if (Array.isArray(x)) return '[' + x.map(function (v) { return v === undefined ? 'null' : canonical(v); }).join(',') + ']';
    if (isObj(x)) {
      return '{' + Object.keys(x).filter(function (k) { return x[k] !== undefined && typeof x[k] !== 'function'; })
        .sort().map(function (k) { return JSON.stringify(k) + ':' + canonical(x[k]); }).join(',') + '}';
    }
    if (typeof x === 'number' && !isFinite(x)) return 'null';
    return JSON.stringify(x === undefined ? null : x);
  }
  function strip(st, keys) {
    var o = {};
    Object.keys(st).forEach(function (k) { if (keys.indexOf(k) < 0) o[k] = st[k]; });
    return clone(o);
  }
  function compareKey(st) { return canonical(strip(st, COMPARE_SKIP)); }
  function hasLists(o) {
    return isObj(o) && KINDS.some(function (k) { return Array.isArray(o[k]); }) &&
      KINDS.every(function (k) { return o[k] === undefined || Array.isArray(o[k]); });
  }
  function isNewer(o) { return isObj(o) && typeof o.schemaVersion === 'number' && o.schemaVersion > SCHEMA; }
  function newId() {
    var a = new Uint8Array(8);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  /* ---------- money: amounts are parsed to whole pence, never floats ---------- */
  function bad(msg) { return { state: 'invalid', error: msg }; }
  function parseAmount(raw) {
    if (raw === '' || raw === null || raw === undefined) return { state: 'empty' };
    if (typeof raw === 'number' && !isFinite(raw)) return bad('Enter a number.');
    if (typeof raw !== 'number' && typeof raw !== 'string') return bad('Enter a number.');
    var s = String(raw).trim().replace(/,/g, '');
    if (s === '') return { state: 'empty' };
    if (/^-/.test(s)) return bad('Amounts can’t be negative.');
    if (/^\./.test(s)) s = '0' + s;
    if (/\.$/.test(s)) s = s.slice(0, -1);
    if (!/^\d+(\.\d+)?$/.test(s)) return bad('Enter an amount like 12.99.');
    var parts = s.split('.');
    if (parts[1] && parts[1].length > 2) return bad('Use pounds and pence, with no more than 2 decimal places.');
    var whole = parts[0].replace(/^0+(?=\d)/, '');
    if (whole.length > 9) return bad('Amounts over 10,000,000 aren’t supported.');
    var pence = Number(whole) * 100 + (parts[1] ? Number((parts[1] + '0').slice(0, 2)) : 0);
    if (pence > MAX_AMOUNT_PENCE) return bad('Amounts over 10,000,000 aren’t supported.');
    return { state: 'ok', pence: pence };
  }
  /* Account balances can be overdrawn, so a leading minus is allowed here and nowhere else. */
  function parseBalance(raw) {
    var s = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : raw;
    if (typeof s !== 'string' || !/^[-\u2212]/.test(s)) return parseAmount(raw);
    var p = parseAmount(s.slice(1));
    if (p.state === 'empty') return bad('Enter an amount like -250.00.');
    return p.state === 'ok' ? { state: 'ok', pence: p.pence ? -p.pence : 0 } : p;
  }
  /* Rounding policy: the yearly amount is exact (amount x payments per year).
     The monthly figure is yearly / 12, rounded once per line to the nearest
     penny (halves round up). Every total is the sum of the line figures, so
     what is shown always adds up. Entered amounts are never changed. */
  function line(item) {
    var a = parseAmount(item.amount);
    var f = FREQ[item.freq];
    if (a.state === 'invalid') return { counted: false, annual: 0, monthly: 0, issue: a.error };
    if (a.state === 'empty') return { counted: false, annual: 0, monthly: 0, issue: null };
    if (!f) return { counted: false, annual: 0, monthly: 0, issue: 'This payment frequency isn’t recognised, so it isn’t counted.' };
    var annual = a.pence * f.perYear;
    return { counted: true, annual: annual, monthly: Math.round(annual / 12), issue: null };
  }
  function groupOf(e) { return EXP_CATS.indexOf(e.cat) > -1 ? e.cat : 'Other'; }
  /* Income marked "before deductions" has payroll deductions taken off to give take-home pay.
     If all income is entered as take-home, deductions are shown for reference and never subtracted again. */
  /* An item counts from its start date, if it has one, up to and including its end date. */
  function phase(i, todayISO) {
    if (!todayISO || !parseISO(todayISO)) return 'live';
    var s = parseISO(i.start), e = parseISO(i.end);
    return s && toISO(s) > todayISO ? 'future' : e && toISO(e) < todayISO ? 'ended' : 'live';
  }
  function live(i, todayISO) { return phase(i, todayISO) === 'live'; }
  /* The part of a payment of gross pay that is taken by the payroll deductions in force on that date. */
  function dedShare(st, iso, p) {
    var g = 0, d = 0;
    st.income.forEach(function (i) { if (i.basis === 'gross' && live(i, iso)) g += line(i).monthly; });
    (st.deductions || []).forEach(function (x) { if (live(x, iso)) d += line(x).monthly; });
    return g > 0 ? p * d / g : 0;
  }
  function totals(st, todayISO) {
    var t = { inc: 0, incA: 0, exp: 0, expA: 0, sub: 0, subA: 0, savings: 0, savingsA: 0, byCat: {}, byCatA: {}, issues: 0,
      net: 0, netA: 0, gross: 0, grossA: 0, ded: 0, dedA: 0, pension: 0, pensionA: 0, dedApplied: false, dedOver: false };
    EXP_CATS.forEach(function (c) { t.byCat[c] = 0; t.byCatA[c] = 0; });
    st.income.forEach(function (i) {
      if (!live(i, todayISO)) return;
      var l = line(i);
      if (i.basis === 'gross') { t.gross += l.monthly; t.grossA += l.annual; } else { t.net += l.monthly; t.netA += l.annual; }
      if (l.issue) t.issues++;
    });
    (st.deductions || []).forEach(function (d) {
      if (!live(d, todayISO)) return;
      var l = line(d); t.ded += l.monthly; t.dedA += l.annual;
      if (d.cat === 'Pension') { t.pension += l.monthly; t.pensionA += l.annual; }
      if (l.issue) t.issues++;
    });
    t.dedApplied = t.gross > 0;
    if (t.dedApplied && t.ded > t.gross) { t.dedOver = true; t.issues++; }
    t.inc = t.net + (t.dedApplied ? t.gross - t.ded : 0); t.incA = t.netA + (t.dedApplied ? t.grossA - t.dedA : 0);
    t.payBefore = t.net + t.gross + (t.dedApplied ? 0 : t.ded); t.payBeforeA = t.netA + t.grossA + (t.dedApplied ? 0 : t.dedA);
    st.expenses.forEach(function (e) {
      if (!live(e, todayISO)) return;
      var l = line(e), c = groupOf(e);
      t.exp += l.monthly; t.expA += l.annual; t.byCat[c] += l.monthly; t.byCatA[c] += l.annual;
      if (l.issue) t.issues++;
    });
    st.subs.forEach(function (s) { if (!live(s, todayISO)) return; var l = line(s); t.sub += l.monthly; t.subA += l.annual; if (l.issue) t.issues++; });
    t.savings = t.byCat.Savings; t.savingsA = t.byCatA.Savings;
    t.out = t.exp + t.sub; t.outA = t.expA + t.subA;
    t.spend = t.out - t.savings; t.spendA = t.outA - t.savingsA;
    t.left = t.inc - t.out; t.leftA = t.incA - t.outA;
    return t;
  }

  /* ---------- dates: ISO yyyy-mm-dd, calendar maths in UTC so time zones never shift a day ---------- */
  function daysIn(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }
  function toISO(o) { return o.y + '-' + ('0' + o.m).slice(-2) + '-' + ('0' + o.d).slice(-2); }
  function dayNum(o) { return Math.round(Date.UTC(o.y, o.m - 1, o.d) / 864e5); }
  function fromDayNum(n) { var t = new Date(n * 864e5); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function addMonths(o, n, day) { var i = o.y * 12 + (o.m - 1) + n, y = Math.floor(i / 12), m = i % 12 + 1; return { y: y, m: m, d: Math.min(day || o.d, daysIn(y, m)) }; }
  var STEP = { weekly: { days: 7 }, fortnightly: { days: 14 }, fourweekly: { days: 28 }, monthly: { months: 1 }, quarterly: { months: 3 }, yearly: { months: 12 } };
  /* The payment date is any known date it's paid; later dates repeat from it. A 31st falls on the
     last day of shorter months and returns to the 31st afterwards. */
  function occurrence(a, st, k) { return st.days ? fromDayNum(dayNum(a) + k * st.days) : addMonths(a, k * st.months, a.d); }
  function nextDue(item, todayISO) {
    var a = parseISO(item.due), t = parseISO(todayISO), st = STEP[item.freq], begin = parseISO(item.start);
    if (!a || !t || !st) return null;
    if (begin && dayNum(begin) > dayNum(t)) t = begin;
    var tn = dayNum(t), k;
    if (st.days) k = Math.max(0, Math.ceil((tn - dayNum(a)) / st.days));
    else { k = Math.max(0, Math.floor(((t.y - a.y) * 12 + (t.m - a.m)) / st.months) - 1); while (dayNum(occurrence(a, st, k)) < tn) k++; }
    var res = toISO(occurrence(a, st, k)), ee = parseISO(item.end);
    if (ee && res > toISO(ee)) return null;
    return res;
  }
  function upcoming(st, todayISO, days) {
    var t = parseISO(todayISO); if (!t) return [];
    var end = dayNum(t) + days, out = [];
    KINDS.forEach(function (kind) {
      st[kind].forEach(function (item) {
        var p = parseAmount(item.amount), first = nextDue(item, todayISO);
        if (p.state !== 'ok' || !first) return;
        var a = parseISO(item.due), s = STEP[item.freq], d = parseISO(first), k = 0, base = 0, ee = parseISO(item.end), endISO = ee ? toISO(ee) : '';
        if (s.days) base = Math.round((dayNum(d) - dayNum(a)) / s.days);
        else { while (toISO(occurrence(a, s, base)) !== first) base++; }
        for (k = base; k < base + 60; k++) {
          var o = occurrence(a, s, k), n = dayNum(o);
          if (n > end || (endISO && toISO(o) > endISO)) break;
          out.push({ kind: kind, item: item, date: toISO(o), pence: p.pence, net: kind === 'income' && item.basis === 'gross' ? p.pence - Math.round(dedShare(st, toISO(o), p.pence)) : p.pence, inDays: n - dayNum(t) });
        }
      });
    });
    return out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  }

  /* ---------- net worth: simple dated balance records ---------- */
  var ACCOUNT_TYPES = {
    current: ['Current account', 'asset'], savings: ['Savings account', 'asset'], isa: ['Cash ISA', 'asset'], ssisa: ['Stocks and shares ISA', 'asset'],
    lisa: ['Lifetime ISA', 'asset'], pension: ['Pension', 'asset'], investment: ['Other investments', 'asset'], property: ['Property', 'asset'], otherasset: ['Other asset', 'asset'],
    credit: ['Credit card', 'liability'], loan: ['Loan', 'liability'], mortgage: ['Mortgage', 'liability'], otherdebt: ['Other debt', 'liability']
  };
  function acctKind(a) { var t = ACCOUNT_TYPES[a.type]; return t ? t[1] : 'asset'; }
  function balanceAt(a, iso) {
    var best = null;
    a.balances.forEach(function (b) {
      var p = parseBalance(b.amount);
      if (p.state !== 'ok' || !parseISO(b.date) || (iso && b.date > iso)) return;
      if (!best || b.date >= best.date) best = { date: b.date, pence: p.pence };
    });
    return best;
  }
  function netWorth(st, iso) {
    var r = { assets: 0, liabilities: 0, net: 0, counted: 0 };
    st.accounts.forEach(function (a) {
      var b = balanceAt(a, iso); if (!b) return;
      r.counted++; if (acctKind(a) === 'liability') r.liabilities += b.pence; else if (b.pence < 0) r.liabilities -= b.pence; else r.assets += b.pence;   // an overdraft is money owed
    });
    r.net = r.assets - r.liabilities;
    return r;
  }
  /* One point per date you actually recorded a balance. Accounts count from their first record. */
  function netWorthSeries(st, todayISO) {
    var dates = {};
    st.accounts.forEach(function (a) { a.balances.forEach(function (b) { if (parseISO(b.date) && !(todayISO && b.date > todayISO) && parseBalance(b.amount).state === 'ok') dates[b.date] = 1; }); });
    return Object.keys(dates).sort().map(function (d) { var n = netWorth(st, d); return { date: d, net: n.net, assets: n.assets, liabilities: n.liabilities }; });
  }

  /* ---------- savings goals ---------- */
  /* Goals linked to the same account share its balance: it fills them in the order they're listed. Goals linked to the same
     plan payment split it equally until they're reached. Nothing is counted twice. */
  function goalRecorded(g, st, todayISO) {
    if (!g.account) return Math.max(0, pence(g.saved));
    var acct = st.accounts.filter(function (a) { return a.id === g.account; })[0], b = acct ? balanceAt(acct, todayISO) : null, left = b ? Math.max(0, b.pence) : 0;
    var at = st.goals.indexOf(g);
    for (var i = 0; i < at; i++) if (st.goals[i].account === g.account) left = Math.max(0, left - pence(st.goals[i].target));
    var later = at > -1 && st.goals.slice(at + 1).some(function (x) { return x.account === g.account; });
    return later ? Math.min(left, pence(g.target)) : left;
  }
  /* A typed "saved so far" has a date. Whole months since then are assumed to have been saved as planned, so progress moves on
     and the finish date holds still. An estimate never marks a goal as reached; it asks you to check instead. */
  function goalStatus(g, st, todayISO) {
    var target = pence(g.target), t = parseISO(todayISO);
    var acct = g.account ? st.accounts.filter(function (a) { return a.id === g.account; })[0] : null;
    var link = g.planItem ? st.expenses.filter(function (e) { return e.id === g.planItem; })[0] : null;
    var recorded = goalRecorded(g, st, todayISO), done = target > 0 && recorded >= target, monthly, sharers = 1;
    if (g.planItem) {
      monthly = (link && live(link, todayISO)) ? line(link).monthly : 0;
      if (!done && st.goals.indexOf(g) > -1) sharers = st.goals.filter(function (x) { return x.planItem === g.planItem && !(pence(x.target) > 0 && goalRecorded(x, st, todayISO) >= pence(x.target)); }).length || 1;
      monthly = Math.floor(monthly / sharers);
    } else monthly = pence(g.monthly);
    var b = acct ? balanceAt(acct, todayISO) : null, base = parseISO(g.account ? (b ? b.date : '') : g.savedAt) || t;
    if (base && t && dayNum(base) > dayNum(t)) base = t;
    var gone = base && t ? Math.max(0, (t.y - base.y) * 12 + t.m - base.m - (t.d < Math.min(base.d, daysIn(t.y, t.m)) ? 1 : 0)) : 0;
    var expected = done ? recorded : Math.max(recorded, Math.min(target, recorded + monthly * gone));
    var saved = g.account ? recorded : expected, check = !done && target > 0 && !g.account && expected >= target;
    var remaining = Math.max(0, target - saved), months = done || check ? 0 : null, eta = null;
    if (t && !done && !check && monthly > 0) {
      var n = Math.ceil((target - recorded) / monthly), e = addMonths({ y: base.y, m: base.m, d: 1 }, n, 1);
      months = Math.max(0, (e.y - t.y) * 12 + e.m - t.m); eta = toISO(addMonths({ y: t.y, m: t.m, d: 1 }, months, 1));
    } else if (t && (done || check)) eta = toISO({ y: t.y, m: t.m, d: 1 });
    var td = parseISO(g.targetDate), need = null, onTrack = null;
    if (td && t && !done && !check) {
      var left = (td.y - t.y) * 12 + (td.m - t.m), short = Math.max(0, target - expected);
      need = left > 0 ? Math.ceil(short / left) : short;
      onTrack = left > 0 && monthly >= need;
    }
    return { target: target, saved: saved, recorded: recorded, estimated: saved > recorded, check: check, asOf: g.account ? (b ? b.date : null) : (parseISO(g.savedAt) ? g.savedAt : null),
      monthly: monthly, savedFromAccount: !!acct, monthlyFromPlan: !!link, sharedPlan: sharers > 1,
      sharedAccount: !!acct && st.goals.filter(function (x) { return x.account === g.account; }).length > 1,
      remaining: remaining, done: done, months: months, eta: eta, need: need, onTrack: onTrack, pct: target > 0 ? Math.min(1, saved / target) : 0,
      brokenLink: !!((g.account && !acct) || (g.planItem && !link)), validTarget: target > 0 };
  }
  function normGoal(raw) {
    var o = isObj(raw) ? Object.assign({}, raw) : {};
    if (typeof o.id !== 'string' || !o.id) o.id = newId();
    o.name = o.name == null ? '' : String(o.name);
    ['target', 'saved', 'monthly'].forEach(function (k) { if (typeof o[k] !== 'number' && typeof o[k] !== 'string') o[k] = ''; });
    ['account', 'planItem', 'targetDate', 'savedAt'].forEach(function (k) { if (typeof o[k] !== 'string') o[k] = ''; });
    return o;
  }
  function normAccount(raw) {
    var o = isObj(raw) ? Object.assign({}, raw) : {};
    if (typeof o.id !== 'string' || !o.id) o.id = newId();
    o.name = o.name == null ? '' : String(o.name);
    if (typeof o.type !== 'string') o.type = 'otherasset';
    o.balances = (Array.isArray(o.balances) ? o.balances : []).filter(isObj).map(function (b) {
      var c = Object.assign({}, b);
      if (typeof c.date !== 'string') c.date = '';
      if (typeof c.amount !== 'number' && typeof c.amount !== 'string') c.amount = '';
      return c;
    });
    return o;
  }

  /* ---------- batch 5: targets, monthly history, cash flow ---------- */
  function normTargets(x) {
    var o = isObj(x) ? Object.assign({}, x) : {};
    ['spend', 'save', 'left'].forEach(function (k) { var n = Number(o[k]); o[k] = (o[k] === '' || o[k] == null || !isFinite(n) || n < 0 || n > 100) ? '' : Math.round(n); });
    return o;
  }
  /* One record per calendar month you use the app. Only the current month's record is ever updated;
     past months are never changed, and months you didn't use the app are simply absent. */
  /* Combine two monthly histories without losing any month. Where both have a month, the first wins. */
  function mergeHistory(primary, secondary) {
    var by = {};
    (secondary || []).forEach(function (h) { if (isObj(h) && h.month) by[h.month] = h; });
    (primary || []).forEach(function (h) { if (isObj(h) && h.month) by[h.month] = h; });
    return Object.keys(by).sort().map(function (k) { return clone(by[k]); });
  }
  function recordHistory(st, todayISO) {
    if (st.sample || isPristine(st) || !parseISO(todayISO)) return false;
    var t = totals(st, todayISO), month = todayISO.slice(0, 7);
    var rec = { month: month, inc: t.inc, spend: t.spend, savings: t.savings, left: t.left, ded: t.ded, pension: t.pension, sub: t.sub, byCat: clone(t.byCat) };
    st.history = st.history || [];
    var i = -1; st.history.forEach(function (h, k) { if (h.month === month) i = k; });
    if (i < 0) { st.history.push(rec); st.history.sort(function (a, b) { return a.month < b.month ? -1 : 1; }); return true; }
    var cur = st.history[i], same = Object.keys(rec).every(function (k) { return canonical(cur[k]) === canonical(rec[k]); });
    if (same) return false;
    st.history[i] = Object.assign({}, cur, rec);
    return true;
  }
  /* The rest of this month plus the next months. Items with a payment date land on their real dates
     at their real amounts; items without one are spread evenly (this month in proportion to days left). */
  function cashflow(st, todayISO, months) {
    var t0 = parseISO(todayISO); if (!t0) return [];
    var out = [], k, opening = currentBalance(st, todayISO);
    for (k = 0; k < months; k++) {
      var m = addMonths({ y: t0.y, m: t0.m, d: 1 }, k, 1), ms = dayNum(m), me = dayNum(addMonths(m, 1, 1)) - 1;
      out.push({ month: toISO(m).slice(0, 7), start: k === 0 ? dayNum(t0) : ms, end: me, days: me - ms + 1, inn: 0, out: 0, dated: [] });
    }
    var last = out[out.length - 1].end;
    function bucket(n) { for (var i = 0; i < out.length; i++) if (n >= out[i].start && n <= out[i].end) return out[i]; return null; }
    function spread(item, monthly, b, also) {      // an undated amount spread evenly between its start and end dates
      var from = b.start, to = b.end;
      [item, also || {}].forEach(function (i) { var s = parseISO(i.start), e = parseISO(i.end); if (s) from = Math.max(from, dayNum(s)); if (e) to = Math.min(to, dayNum(e)); });
      if (to < from) return 0;
      if (also) { var g = 0; st.income.forEach(function (i) { if (i.basis === 'gross' && live(i, toISO(fromDayNum(from)))) g += line(i).monthly; }); monthly = g > 0 ? monthly * line(also).monthly / g : 0; }
      return Math.round(monthly * (to - from + 1) / b.days);
    }
    ['income', 'expenses', 'subs'].forEach(function (kind) {
      st[kind].forEach(function (item) {
        if (phase(item, todayISO) === 'ended') return;
        var l = line(item), gross = kind === 'income' && item.basis === 'gross'; if (!l.counted) return;
        var key = kind === 'income' ? 'inn' : 'out', a = parseISO(item.due), s = STEP[item.freq];
        if (a && s) {
          var first = nextDue(item, todayISO); if (!first) return;
          var p = parseAmount(item.amount).pence, fp = parseISO(first), j = 0, ee = parseISO(item.end), eN = ee ? dayNum(ee) : Infinity;
          while (j < 1000 && dayNum(occurrence(a, s, j)) < dayNum(fp)) j++;
          for (; j < 2000; j++) {
            var o = occurrence(a, s, j), n = dayNum(o); if (n > last || n > eN) break;
            var b = bucket(n); if (b) { b[key] += p - (gross ? Math.round(dedShare(st, toISO(o), p)) : 0); b.dated.push({ name: item.name, pence: p, date: toISO(o), kind: kind }); }
          }
        } else out.forEach(function (b) {
          b[key] += spread(item, l.monthly, b);
          if (gross) (st.deductions || []).forEach(function (d) { if (line(d).counted) b.inn -= spread(item, l.monthly, b, d); });
        });
      });
    });
    /* Starts from the money in your current accounts when a balance has been recorded; otherwise from zero. */
    var run = opening ? opening.pence : 0;
    out.start = opening ? opening.pence : null; out.startDate = opening ? opening.date : null;
    out.forEach(function (b) { b.net = b.inn - b.out; run += b.net; b.cum = run; });
    return out;
  }
  /* The latest recorded balance of every current account, added up. The date is the oldest of them. */
  function currentBalance(st, todayISO) {
    var r = null;
    st.accounts.forEach(function (a) {
      var b = a.type === 'current' ? balanceAt(a, todayISO) : null; if (!b) return;
      r = r || { pence: 0, date: b.date }; r.pence += b.pence; if (b.date < r.date) r.date = b.date;
    });
    return r;
  }
  /* The lowest your current accounts are expected to reach before your main pay next arrives. Dated payments land on
     their day; undated ones are spread evenly. With no pay date (or one far away) it looks 45 days ahead. */
  function lowPoint(st, todayISO) {
    var open = currentBalance(st, todayISO), t = parseISO(todayISO); if (!open || !t) return null;
    var tn = dayNum(t), best = null, drift = 0;
    st.income.forEach(function (i) {
      var l = line(i), d = l.counted ? nextDue(i, toISO(fromDayNum(tn + 1))) : null;
      if (d && (!best || l.monthly > best.monthly)) best = { monthly: l.monthly, date: d };
    });
    var near = best && dayNum(parseISO(best.date)) - tn <= 45, days = near ? dayNum(parseISO(best.date)) - tn - 1 : 45, by = {};
    upcoming(st, todayISO, days).forEach(function (u) { by[u.inDays] = (by[u.inDays] || 0) + (u.kind === 'income' ? u.net : -u.pence); });
    var low = open.pence, date = toISO(t), run = open.pence;
    for (var k = 0; k <= days; k++) {
      var iso = toISO(fromDayNum(tn + k));
      KINDS.forEach(function (kind) {
        st[kind].forEach(function (i) {
          if ((parseISO(i.due) && STEP[i.freq]) || !live(i, iso)) return;
          var day = line(i).annual / 365;
          drift += kind === 'income' ? day - (i.basis === 'gross' ? dedShare(st, iso, day) : 0) : -day;
        });
      });
      run += by[k] || 0;
      if (Math.round(run + drift) < low) { low = Math.round(run + drift); date = iso; }
    }
    return { start: open.pence, asOf: open.date, ageDays: tn - dayNum(parseISO(open.date)), low: low, date: date, payday: near ? best.date : null };
  }

  /* ---------- batch 7: end dates, ISA allowances, cash runway ---------- */
  var ISA_KEYS = ['cash', 'ss', 'lisa'], ISA_LABEL = { cash: 'Cash ISA', ss: 'Stocks and shares ISA', lisa: 'Lifetime ISA' };
  var LISA_BONUS = 0.25, CASH_TYPES = ['current', 'savings', 'isa'];
  function pence(v) { var p = parseAmount(v); return p.state === 'ok' ? p.pence : 0; }
  /* What a plan item pays after fromISO and up to and including toISO (whole pence).
     Dated items pay on their real dates; undated ones are spread evenly. Stops at the end date. */
  function plannedBetween(item, fromISO, toISO_) {
    var f = parseISO(fromISO), t = parseISO(toISO_); if (!f || !t) return 0;
    var l = line(item); if (!l.counted) return 0;
    var fromN = dayNum(f), toN = dayNum(t), e = parseISO(item.end), b = parseISO(item.start);
    if (b) fromN = Math.max(fromN, dayNum(b) - 1);
    if (e) toN = Math.min(toN, dayNum(e));
    if (toN <= fromN) return 0;
    var a = parseISO(item.due), s = STEP[item.freq];
    if (a && s) {
      var first = nextDue(item, toISO(fromDayNum(fromN + 1))); if (!first) return 0;
      var p = parseAmount(item.amount).pence, j = 0, total = 0;
      while (j < 5000 && toISO(occurrence(a, s, j)) < first) j++;
      for (; j < 5000; j++) { if (dayNum(occurrence(a, s, j)) > toN) break; total += p; }
      return total;
    }
    return Math.round(l.annual * (toN - fromN) / 365);
  }
  function taxYear(todayISO) {
    var t = parseISO(todayISO); if (!t) return null;
    var y = (t.m > 4 || (t.m === 4 && t.d >= 6)) ? t.y : t.y - 1, end = y + 1 + '-04-05';
    return { startYear: y, start: y + '-04-06', end: end, label: y + '/' + String(y + 1).slice(2), daysLeft: dayNum(parseISO(end)) - dayNum(t) };
  }
  function normIsa(x) {
    var o = isObj(x) ? Object.assign({}, x) : {};
    function num(v, def) { var n = Number(v); return (v === '' || v == null || typeof v === 'boolean' || !isFinite(n) || n < 0 || n > 10000000) ? def : Math.round(n * 100) / 100; }
    o.limit = num(o.limit, 20000); o.lisaLimit = num(o.lisaLimit, 4000); o.cashLimit = num(o.cashLimit, '');
    var paid = isObj(o.paid) ? o.paid : {}, np = {};
    Object.keys(paid).forEach(function (y) {
      if (!/^\d{4}$/.test(y) || !isObj(paid[y])) return;
      np[y] = { cash: num(paid[y].cash, ''), ss: num(paid[y].ss, ''), lisa: num(paid[y].lisa, '') };
      if (parseISO(paid[y].asOf)) np[y].asOf = paid[y].asOf;
    });
    o.paid = np;
    var lim = isObj(o.limits) ? o.limits : {}, nl = {};
    Object.keys(lim).forEach(function (y) {
      if (/^\d{4}$/.test(y) && isObj(lim[y])) nl[y] = { limit: num(lim[y].limit, 20000), lisaLimit: num(lim[y].lisaLimit, 4000), cashLimit: num(lim[y].cashLimit, '') };
    });
    o.limits = nl; return o;
  }
  /* Limits belong to a tax year. A year without its own carries on from the latest earlier one. From 6 April 2027 the
     cash ISA limit is 12,000 for people under 65; anyone it doesn't apply to can change or clear it for that year. */
  var CASH_CHANGE_YEAR = 2027, CASH_LIMIT_2027 = 12000;
  function isaLimits(isa, year) {
    var own = Object.keys(isa.limits || {}).filter(function (y) { return +y <= year; }).sort().pop(), from = own ? isa.limits[own] : isa;
    var fresh = year >= CASH_CHANGE_YEAR && !(own && +own >= CASH_CHANGE_YEAR);
    return { limit: from.limit, lisaLimit: from.lisaLimit, cashLimit: fresh ? CASH_LIMIT_2027 : from.cashLimit };
  }
  /* This tax year's ISA position. Paid in = the figure you last confirmed plus plan payments since that date; planned = what
     the plan will still pay by 5 April. With nothing confirmed, dated payments count from 6 April; undated ones aren't assumed
     until you confirm a figure, unless the app was already tracking ISAs in an earlier tax year. */
  function isaStatus(st, todayISO) {
    var ty = taxYear(todayISO); if (!ty) return null;
    var isa = st.isa || normIsa(), entry = isa.paid[String(ty.startYear)], paid = entry || {}, rows = {}, any = false;
    var lim = isaLimits(isa, ty.startYear), from = entry ? entry.asOf || todayISO : ty.startYear + '-04-05', known = !!entry || Object.keys(isa.paid).some(function (y) { return +y < ty.startYear; });
    ISA_KEYS.forEach(function (k) {
      var typed = pence(paid[k]), since = 0, pl = 0;
      st.expenses.forEach(function (e) {
        if (e.isa !== k) return;
        any = true; pl += plannedBetween(e, todayISO, ty.end);
        if (known || parseISO(e.due)) since += plannedBetween(e, from, todayISO);
      });
      if (typed) any = true;
      rows[k] = { entered: typed, since: since, paid: typed + since, planned: pl, total: typed + since + pl };
    });
    var limit = Math.round(lim.limit * 100), lisaLimit = Math.round(lim.lisaLimit * 100), cashLimit = lim.cashLimit === '' ? null : Math.round(lim.cashLimit * 100);
    var paidTotal = rows.cash.paid + rows.ss.paid + rows.lisa.paid, plannedTotal = rows.cash.planned + rows.ss.planned + rows.lisa.planned, total = paidTotal + plannedTotal;
    return { label: ty.label, startYear: ty.startYear, end: ty.end, daysLeft: ty.daysLeft, limit: limit, lisaLimit: lisaLimit, cashLimit: cashLimit, rows: rows, any: any, asOf: entry ? entry.asOf || null : null, sinceTotal: rows.cash.since + rows.ss.since + rows.lisa.since,
      paidTotal: paidTotal, plannedTotal: plannedTotal, total: total, remaining: limit - total, over: total > limit, lisaOver: rows.lisa.total > lisaLimit,
      cashOver: cashLimit !== null && rows.cash.total > cashLimit, lisaBonus: Math.round(Math.min(rows.lisa.total, lisaLimit) * LISA_BONUS) };
  }
  /* How many months of spending commitments your cash savings would cover. */
  function cashRunway(st, todayISO) {
    var accts = [], cash = 0, oldest = '';
    st.accounts.forEach(function (a) {
      if (CASH_TYPES.indexOf(a.type) < 0) return;
      var b = balanceAt(a, todayISO); if (!b) return;
      accts.push({ name: a.name, pence: b.pence, date: b.date, type: a.type }); cash += b.pence;
      if (!oldest || b.date < oldest) oldest = b.date;
    });
    var spend = totals(st, todayISO).spend, t = parseISO(todayISO), o = parseISO(oldest), age = (t && o) ? dayNum(t) - dayNum(o) : 0;
    return { cash: cash, spend: spend, months: (spend > 0 && accts.length) ? cash / spend : null, accounts: accts, oldest: oldest, ageDays: age, stale: age > 45 };
  }
  /* Items that stop within the next N days, and what that does to your monthly position. */
  function endingSoon(st, todayISO, days) {
    var t = parseISO(todayISO); if (!t) return [];
    var tn = dayNum(t), lim = tn + days, applied = totals(st, todayISO).dedApplied, out = [];
    ['income', 'expenses', 'subs', 'deductions'].forEach(function (kind) {
      (st[kind] || []).forEach(function (item) {
        var e = parseISO(item.end), l = line(item);
        if (!e || !l.counted || phase(item, todayISO) === 'future' || dayNum(e) < tn || dayNum(e) > lim) return;
        var effect = kind === 'income' ? -l.monthly : (kind === 'deductions' ? (applied ? l.monthly : 0) : l.monthly);
        if (!effect) return;
        out.push({ kind: kind, item: item, end: toISO(e), from: toISO(fromDayNum(dayNum(e) + 1)), monthly: l.monthly, effect: effect, inDays: dayNum(e) - tn });
      });
    });
    return out.sort(function (a, b) { return a.end < b.end ? -1 : a.end > b.end ? 1 : 0; });
  }

  /* ---------- data model: normalise without losing anything ---------- */
  function normItem(raw, kind) {
    var o = isObj(raw) ? Object.assign({}, raw) : {};
    if (typeof o.id !== 'string' || !o.id) o.id = newId();
    o.name = o.name == null ? '' : String(o.name);
    if (o.amount === undefined || o.amount === null || (typeof o.amount !== 'number' && typeof o.amount !== 'string')) o.amount = '';
    if (typeof o.freq !== 'string') o.freq = 'monthly';
    if (kind === 'expenses' && typeof o.cat !== 'string') o.cat = 'Other';
    if (kind === 'deductions' && typeof o.cat !== 'string') o.cat = 'Other deduction';
    if (o.basis !== undefined && typeof o.basis !== 'string') delete o.basis;
    if (o.due !== undefined && typeof o.due !== 'string') o.due = '';
    if (o.end !== undefined && typeof o.end !== 'string') o.end = '';
    if (o.start !== undefined && typeof o.start !== 'string') o.start = '';
    if (o.isa !== undefined && typeof o.isa !== 'string') delete o.isa;
    return o;
  }
  function normState(raw) {
    var s = isObj(raw) ? Object.assign({}, raw) : {};
    delete s.v;                                         // marker used by the first data format
    if (typeof s.schemaVersion !== 'number') s.schemaVersion = SCHEMA;
    if (typeof s.currency !== 'string') s.currency = 'GBP';
    s.sample = !!s.sample;
    s.sampleEdited = s.sample && !!s.sampleEdited;      // sample figures someone has typed over are treated as their work
    s.returnTo = s.sample && typeof s.returnTo === 'string' ? s.returnTo : '';   // saved copy to go back to after viewing the sample
    s.lastBackup = typeof s.lastBackup === 'string' ? s.lastBackup : null;
    s.updatedAt = typeof s.updatedAt === 'string' ? s.updatedAt : null;
    KINDS.forEach(function (k) { s[k] = (Array.isArray(s[k]) ? s[k] : []).map(function (i) { return normItem(i, k); }); });
    s.deductions = (Array.isArray(s.deductions) ? s.deductions : []).map(function (i) { return normItem(i, 'deductions'); });
    s.history = (Array.isArray(s.history) ? s.history : []).filter(function (h) { return isObj(h) && /^\d{4}-\d{2}$/.test(h.month); }).map(function (h) { return Object.assign({}, h); });
    s.targets = normTargets(s.targets);
    s.isa = normIsa(s.isa);
    s.goals = (Array.isArray(s.goals) ? s.goals : []).map(normGoal);
    s.accounts = (Array.isArray(s.accounts) ? s.accounts : []).map(normAccount);
    return s;
  }
  function isPristine(st) {
    return (!!st.sample && !st.sampleEdited) || (KINDS.every(function (k) {
      return st[k].every(function (i) { return !String(i.name || '').trim() && parseAmount(i.amount).state === 'empty'; });
    }) && !(st.goals && st.goals.length) && !(st.accounts && st.accounts.length) && !(st.deductions || []).some(function (i) { return String(i.name || '').trim() || parseAmount(i.amount).state !== 'empty'; }));
  }
  /* Figures entered before dates were recorded get one, from the last edit, so later payments can be counted from it.
     Both devices work out the same date because the last edit is part of the data they share. */
  function stampDates(st, todayISO) {
    var u = parseISO(String(st.updatedAt || '').slice(0, 10)), day = u && toISO(u) < todayISO ? toISO(u) : todayISO;
    Object.keys(st.isa.paid).forEach(function (y) {
      var p = st.isa.paid[y], end = (+y + 1) + '-04-05';
      if (!p.asOf && ISA_KEYS.some(function (k) { return p[k] !== ''; })) p.asOf = day < end ? day : end;
    });
    st.goals.forEach(function (g) { if (!g.account && !g.savedAt && parseAmount(g.saved).state === 'ok') g.savedAt = day; });
    return st;
  }
  function cloudPayload(st) { var p = strip(st, LOCAL_ONLY); p.schemaVersion = SCHEMA; return p; }

  /* ---------- backups ---------- */
  function sha256Hex(text) {
    if (!(typeof crypto !== 'undefined' && crypto.subtle)) return Promise.resolve(null);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  function makeBackup(st, nowIso) {
    var data = strip(st, LOCAL_ONLY); data.schemaVersion = SCHEMA;
    return sha256Hex(canonical(data)).then(function (sum) {
      return JSON.stringify({ app: APP_ID, format: 'backup', schemaVersion: SCHEMA, exportedAt: nowIso,
        checksum: sum ? 'sha256:' + sum : null, data: data }, null, 2);
    });
  }
  function readBackup(text) {
    return Promise.resolve().then(function () {
      var obj;
      try { obj = JSON.parse(text); } catch (e) { throw new Error('That file isn’t a readable backup. It isn’t valid JSON, so it may be damaged or not a backup at all.'); }
      if (isObj(obj) && obj.app === APP_ID && obj.format === 'backup') {
        if (isNewer(obj) || isNewer(obj.data)) throw new Error('This backup was made by a newer version of the app. Update this page, then restore it.');
        if (!hasLists(obj.data)) throw new Error('This backup is missing its data, so it can’t be restored.');
        var check = obj.checksum ? sha256Hex(canonical(obj.data)) : Promise.resolve(null);
        return check.then(function (sum) {
          if (obj.checksum && sum && obj.checksum !== 'sha256:' + sum) {
            throw new Error('This backup doesn’t match its checksum, so it may have been damaged or edited. It hasn’t been restored.');
          }
          return { data: normState(obj.data), info: { format: 'current', verified: !!(obj.checksum && sum), exportedAt: obj.exportedAt || null } };
        });
      }
      if (hasLists(obj)) {
        if (isNewer(obj)) throw new Error('This backup was made by a newer version of the app. Update this page, then restore it.');
        return { data: normState(obj), info: { format: 'older', verified: false, exportedAt: obj.lastBackup || null } };
      }
      throw new Error('That file doesn’t look like a backup from this app.');
    });
  }

  /* ---------- encryption (PBKDF2-SHA256 -> AES-GCM 256) ---------- */
  function bytesToB64(buf) {
    var b = new Uint8Array(buf), s = '', i;
    for (i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64ToBytes(str) {
    var s = atob(String(str).replace(/\s/g, '')), b = new Uint8Array(s.length), i;
    for (i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  var keyCache = {};
  function deriveKey(pass, salt, iter) {
    var id = iter + '|' + bytesToB64(salt) + '|' + pass;
    if (!keyCache[id]) {
      keyCache[id] = crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
        .then(function (km) {
          return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' },
            km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        });
      keyCache[id].catch(function () { delete keyCache[id]; });
    }
    return keyCache[id];
  }
  function cryptoError(code, msg) { var e = new Error(msg); e.code = code; return e; }
  function encrypt(obj, pass, opts) {
    var iter = opts.iter, salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveKey(pass, salt, iter).then(function (k) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    }).then(function (ct) {
      return { salt: salt, text: JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: iter, salt: bytesToB64(salt), iv: bytesToB64(iv), data: bytesToB64(ct) }, null, 2) };
    });
  }
  function decrypt(text, pass, opts) {
    var p, minIter = (opts && opts.minIter) || 100000;
    try { p = JSON.parse(text); } catch (e) { return Promise.reject(cryptoError('format', 'The cloud file couldn’t be read. Nothing has been changed.')); }
    if (!isObj(p) || !p.salt || !p.iv || !p.data) return Promise.reject(cryptoError('format', 'The cloud file isn’t in a format this app understands. Nothing has been changed.'));
    var iter = parseInt(p.iter, 10) || 250000;
    if (iter < minIter || iter > 5000000) return Promise.reject(cryptoError('format', 'The cloud file uses unexpected encryption settings. Nothing has been changed.'));
    var salt;
    try { salt = b64ToBytes(p.salt); } catch (e) { return Promise.reject(cryptoError('format', 'The cloud file is damaged. Nothing has been changed.')); }
    return deriveKey(pass, salt, iter).then(function (k) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(p.iv) }, k, b64ToBytes(p.data));
    }).then(function (buf) {
      var data;
      try { data = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { throw cryptoError('format', 'The cloud file is damaged. Nothing has been changed.'); }
      return { data: data, salt: salt, iter: iter };
    }, function (e) {
      if (e && e.code) throw e;
      throw cryptoError('wrongpass', 'The passphrase doesn’t match the one used for the cloud copy.');
    });
  }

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

  return {
    SCHEMA: SCHEMA, VERSION: VERSION, APP_ID: APP_ID, KINDS: KINDS, EXP_CATS: EXP_CATS, FREQ: FREQ, MAX_NAME: MAX_NAME, LOCAL_ONLY: LOCAL_ONLY,
    isObj: isObj, clone: clone, canonical: canonical, strip: strip, compareKey: compareKey, hasLists: hasLists, isNewer: isNewer, newId: newId,
    parseAmount: parseAmount, parseBalance: parseBalance, phase: phase, isaLimits: isaLimits, currentBalance: currentBalance, lowPoint: lowPoint, stampDates: stampDates, line: line, groupOf: groupOf, totals: totals,
    live: live, plannedBetween: plannedBetween, taxYear: taxYear, normIsa: normIsa, isaStatus: isaStatus, cashRunway: cashRunway, endingSoon: endingSoon,
    ISA_KEYS: ISA_KEYS, ISA_LABEL: ISA_LABEL, LISA_BONUS: LISA_BONUS, CASH_TYPES: CASH_TYPES, DED_CATS: DED_CATS, recordHistory: recordHistory, mergeHistory: mergeHistory, cashflow: cashflow, normTargets: normTargets,
    parseISO: parseISO, nextDue: nextDue, upcoming: upcoming, ACCOUNT_TYPES: ACCOUNT_TYPES, acctKind: acctKind, balanceAt: balanceAt,
    netWorth: netWorth, netWorthSeries: netWorthSeries, goalStatus: goalStatus, normGoal: normGoal, normAccount: normAccount,
    normItem: normItem, normState: normState, isPristine: isPristine, cloudPayload: cloudPayload,
    makeBackup: makeBackup, readBackup: readBackup, sha256Hex: sha256Hex,
    encrypt: encrypt, decrypt: decrypt, createSync: createSync
  };
})();
