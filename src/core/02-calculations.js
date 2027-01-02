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

