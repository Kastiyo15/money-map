
  'use strict';
  if (location.hash === '#selftest') return;          // the self-test runs instead of the app

  var K = {
    data: 'monthlyPicture.v2.data', legacy: 'monthlyPicture.v1', snaps: 'monthlyPicture.v2.snapshots',
    meta: 'monthlyPicture.v2.syncMeta', mig: 'monthlyPicture.v2.migration', sync: 'monthlyPicture.sync',
    theme: 'monthlyPicture.theme', pass: 'monthlyPicture.v2.pass', lock: 'monthlyPicture.v2.syncLock',
    unreadable: 'monthlyPicture.v2.unreadable', oldUnreadable: 'monthlyPicture.v1.unreadable'
  };
  var SYMBOLS = { GBP: '£', EUR: '€', USD: '$' };
  var FREQ = MP.FREQ, EXP_CATS = MP.EXP_CATS;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  var isObj = MP.isObj;

  var state, rev = 0, storageOk = true, readOnly = false, readOnlyReason = '', memPass = null, cfg = null, engine = null;
  var tabId = MP.newId(), myspace = null, paymentFeed = null;
  function refreshMySpace() { if (myspace) myspace.refresh(); if(paymentFeed)paymentFeed.refresh(); }
  function initMySpace() {
    myspace = MoneyMapMySpace.createMySpace({appId:'money-map',widgets:['next-reminder'],dataKey:K.data,configKey:K.sync,accountId:function(){try{var c=JSON.parse(localStorage.getItem(K.sync)||'{}');return JSON.stringify([c.repo||'',!!c.token]);}catch{return ''; }},readContents:function(){
      var saved = loadLocal();
      if (saved.kind !== 'ok' || saved.state.sample) return null;
      return MoneyMapMySpace.reminderContents(MP.upcoming(saved.state,todayISO(),7));
    }});
  }

  function paintPaymentFeed(result) {
    if(!paymentFeed)return;
    var box=$('#calendar-feed-share'),detail=$('#calendar-feed-detail'),note=$('#calendar-feed-status');
    box.checked=paymentFeed.enabled();box.disabled=!paymentFeed.supported&&!box.checked;
    detail.checked=paymentFeed.detailEnabled();detail.disabled=!box.checked||(!paymentFeed.supported&&!detail.checked);
    note.textContent=result&&!result.ok?'Calendar feed unavailable ('+result.reason+'). No new events published.':
      !box.checked?'Sharing is off.':result?.reason==='no-data'?'Sharing is enabled, but there is no eligible saved data.':result?.reason==='detail-unavailable'?'Payment days shared, but details are unavailable.':detail.checked?'Sharing payment days and optional details on this device.':'Sharing scheduled payment days on this device.';
  }
  function revokePaymentFeed(){if(paymentFeed)paymentFeed.change(false);}
  function initPaymentFeed(){
    var hosted=location.protocol==='https:'||(location.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname));
    paymentFeed=MoneyMapEventFeed.createPaymentPublisher({hosted,today:todayISO,readSchedule:function(date,withDetails){
      var saved=loadLocal();
      if(readOnly||saved.kind!=='ok'||saved.state.sample)return null;
      return MoneyMapEventFeed.paymentSchedule(MP,saved.state,date,withDetails);
    },onStatus:paintPaymentFeed});
    var box=$('#calendar-feed-share');
    box.addEventListener('change',function(){var value=box.checked;box.disabled=true;$('#calendar-feed-detail').disabled=true;paymentFeed.change(value);});
    $('#calendar-feed-detail').addEventListener('change',function(){var detail=this;detail.disabled=true;paymentFeed.changeDetail(detail.checked);});
    window.addEventListener('focus',function(){paymentFeed.refresh();});
    document.addEventListener('visibilitychange',function(){if(!document.hidden)paymentFeed.refresh();});
    window.addEventListener('storage',function(e){
      if(e.key===K.sync){revokePaymentFeed();return;}
      if(e.key===null||e.key===K.data||e.key===MoneyMapEventFeed.PAYMENT_FEED_PREF||e.key===MoneyMapEventFeed.PAYMENT_DETAIL_PREF)paymentFeed.refresh();
    });
    if(hosted)window.setInterval(function(){if(!document.hidden)paymentFeed.refresh();},300000);
    paintPaymentFeed();if(hosted)paymentFeed.refresh();
    else $('#calendar-feed-status').textContent='Calendar sharing requires the hosted app on the same origin.';
  }

  /* ---------- formatting (all money is held in pence) ---------- */
  function cur() { return SYMBOLS[state && state.currency] ? state.currency : 'GBP'; }
  function fmt(p) {
    try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur(), minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p / 100); }
    catch (e) { return SYMBOLS[cur()] + (p / 100).toFixed(2); }
  }
  function fmtK(p) {
    var n = p / 100, a = Math.abs(n), s = SYMBOLS[cur()];
    if (a >= 1000) return (n < 0 ? '-' : '') + s + (a >= 10000 ? Math.round(a / 1000) : (a / 1000).toFixed(1).replace(/\.0$/, '')) + 'k';
    return (n < 0 ? '-' : '') + s + Math.round(a);
  }
  function pctS(x) { if (!isFinite(x)) return ''; var p = x * 100; return p > 0 && p < 1 ? '<1%' : Math.round(p) + '%'; }
  function when(iso) {
    if (!iso) return 'an unknown time';
    var d = new Date(iso);
    return isNaN(d) ? 'an unknown time' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }


  var statusReporter = null, reportSync = 'unknown';
  function recoveryMetadata() {
    var exported = state && !state.sample && state.lastBackup;
    var date = exported && Number.isFinite(Date.parse(exported)) ? new Date(exported).toISOString() : null;
    return {sync:reportSync,recovery:!storageOk||readOnly?'error':loadSnaps().length?'available':'none',exportRequestedAt:date};
  }
  function paintRecoverySharing(result) {
    if(!statusReporter)return;
    var box=$('#recovery-share'),note=$('#recovery-share-status');
    if(!box||!note)return;
    box.checked=statusReporter.enabled();box.disabled=!statusReporter.supported&&!box.checked;
    note.textContent=result&&!result.ok?'Status sharing unavailable. Check browser storage and Web Locks.':box.checked?'Status sharing enabled on this device.':'Status sharing is off.';
  }
  function refreshRecoveryStatus() {
    if(statusReporter) statusReporter.refresh(recoveryMetadata).then(paintRecoverySharing);
  }
  function initRecoveryStatus() {
    if(location.protocol==='file:')return;
    statusReporter=MySpaceRecoveryStatus.reporter('money-map');
    var box=$('#recovery-share');
    box.addEventListener('change',function(){statusReporter.change(box.checked,recoveryMetadata).then(paintRecoverySharing);});
    window.addEventListener('focus',refreshRecoveryStatus);
    window.addEventListener('storage',function(e){if(e.key===null||e.key===MySpaceRecoveryStatus.pref('money-map')){paintRecoverySharing();refreshRecoveryStatus();}});
    paintRecoverySharing();
  }
