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

