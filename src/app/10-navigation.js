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

