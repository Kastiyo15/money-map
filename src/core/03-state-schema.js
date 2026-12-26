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
    if (o.isa !== undefined && typeof o.isa !== 'string') delete o.isa;
    return o;
  }
  function normState(raw) {
    var s = isObj(raw) ? Object.assign({}, raw) : {};
    delete s.v;                                         // marker used by the first data format
    if (typeof s.schemaVersion !== 'number') s.schemaVersion = SCHEMA;
    if (typeof s.currency !== 'string') s.currency = 'GBP';
    s.sample = !!s.sample;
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
    return !!st.sample || (KINDS.every(function (k) {
      return st[k].every(function (i) { return !String(i.name || '').trim() && parseAmount(i.amount).state === 'empty'; });
    }) && !(st.goals && st.goals.length) && !(st.accounts && st.accounts.length) && !(st.deductions || []).some(function (i) { return String(i.name || '').trim() || parseAmount(i.amount).state !== 'empty'; }));
  }
  function cloudPayload(st) { var p = strip(st, LOCAL_ONLY); p.schemaVersion = SCHEMA; return p; }

