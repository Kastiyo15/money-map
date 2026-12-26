  /* ---------- encryption (PBKDF2-SHA256 -> AES-GCM 256) ---------- */
  function bytesToB64(buf) {
    var b = new Uint8Array(buf), s = '', i;
    for (i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64ToBytes(str) {
    var s = atob(String(str).replace(/\s/g, '')), b = new Uint8Array(s.length), i;
    for (i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  var keyCache = {};
  function deriveKey(pass, salt, iter) {
    var id = iter + '|' + bytesToB64(salt) + '|' + pass;
    if (!keyCache[id]) {
      keyCache[id] = crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
        .then(function (km) {
          return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' },
            km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        });
      keyCache[id].catch(function () { delete keyCache[id]; });
    }
    return keyCache[id];
  }
  function cryptoError(code, msg) { var e = new Error(msg); e.code = code; return e; }
  function encrypt(obj, pass, opts) {
    var iter = opts.iter, salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveKey(pass, salt, iter).then(function (k) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    }).then(function (ct) {
      return { salt: salt, text: JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: iter, salt: bytesToB64(salt), iv: bytesToB64(iv), data: bytesToB64(ct) }, null, 2) };
    });
  }
  function decrypt(text, pass, opts) {
    var p, minIter = (opts && opts.minIter) || 100000;
    try { p = JSON.parse(text); } catch (e) { return Promise.reject(cryptoError('format', 'The cloud file couldn’t be read. Nothing has been changed.')); }
    if (!isObj(p) || !p.salt || !p.iv || !p.data) return Promise.reject(cryptoError('format', 'The cloud file isn’t in a format this app understands. Nothing has been changed.'));
    var iter = parseInt(p.iter, 10) || 250000;
    if (iter < minIter || iter > 5000000) return Promise.reject(cryptoError('format', 'The cloud file uses unexpected encryption settings. Nothing has been changed.'));
    var salt;
    try { salt = b64ToBytes(p.salt); } catch (e) { return Promise.reject(cryptoError('format', 'The cloud file is damaged. Nothing has been changed.')); }
    return deriveKey(pass, salt, iter).then(function (k) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(p.iv) }, k, b64ToBytes(p.data));
    }).then(function (buf) {
      var data;
      try { data = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { throw cryptoError('format', 'The cloud file is damaged. Nothing has been changed.'); }
      return { data: data, salt: salt, iter: iter };
    }, function (e) {
      if (e && e.code) throw e;
      throw cryptoError('wrongpass', 'The passphrase doesn’t match the one used for the cloud copy.');
    });
  }

