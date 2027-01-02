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

