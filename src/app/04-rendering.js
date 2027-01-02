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

