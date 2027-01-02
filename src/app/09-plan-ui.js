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

