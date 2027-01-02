
  'use strict';

  var SCHEMA = 2;                       // data format version written by this page
  var VERSION = '1.3.0, January 2027';
  var APP_ID = 'monthly-picture';
  var MAX_AMOUNT_PENCE = 1000000000;    // 10,000,000.00
  var MAX_NAME = 80;
  var KINDS = ['income', 'expenses', 'subs'];
  var EXP_CATS = ['Housing', 'Transport', 'Insurance', 'Bills', 'Debt', 'Savings', 'Other'];
  var DED_CATS = ['Tax and National Insurance', 'Pension', 'Student loan', 'Other deduction'];
  var FREQ = {
    weekly:      { label: 'Weekly',         perYear: 52 },
    fortnightly: { label: 'Every 2 weeks',  perYear: 26 },
    fourweekly:  { label: 'Every 4 weeks',  perYear: 13 },
    monthly:     { label: 'Monthly',        perYear: 12 },
    quarterly:   { label: 'Quarterly',      perYear: 4 },
    yearly:      { label: 'Yearly',         perYear: 1 }
  };
  var LOCAL_ONLY = ['sample', 'sampleEdited', 'returnTo', 'lastBackup'];                         // never leave this device
  var COMPARE_SKIP = ['sample', 'sampleEdited', 'returnTo', 'lastBackup', 'updatedAt', 'schemaVersion', 'history'];   // history is merged by month, never compared

  /* ---------- small helpers ---------- */
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function canonical(x) {
    if (Array.isArray(x)) return '[' + x.map(function (v) { return v === undefined ? 'null' : canonical(v); }).join(',') + ']';
    if (isObj(x)) {
      return '{' + Object.keys(x).filter(function (k) { return x[k] !== undefined && typeof x[k] !== 'function'; })
        .sort().map(function (k) { return JSON.stringify(k) + ':' + canonical(x[k]); }).join(',') + '}';
    }
    if (typeof x === 'number' && !isFinite(x)) return 'null';
    return JSON.stringify(x === undefined ? null : x);
  }
  function strip(st, keys) {
    var o = {};
    Object.keys(st).forEach(function (k) { if (keys.indexOf(k) < 0) o[k] = st[k]; });
    return clone(o);
  }
  function compareKey(st) { return canonical(strip(st, COMPARE_SKIP)); }
  function hasLists(o) {
    return isObj(o) && KINDS.some(function (k) { return Array.isArray(o[k]); }) &&
      KINDS.every(function (k) { return o[k] === undefined || Array.isArray(o[k]); });
  }
  function isNewer(o) { return isObj(o) && typeof o.schemaVersion === 'number' && o.schemaVersion > SCHEMA; }
  function newId() {
    var a = new Uint8Array(8);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

