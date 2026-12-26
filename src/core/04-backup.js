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

