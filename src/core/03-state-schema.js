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

