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
