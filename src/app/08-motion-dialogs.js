  /* ---------- dialogs: lock the page behind them and stay clear of the on-screen keyboard ---------- */
  var scrollLock = { n: 0, y: 0, fixed: false };
  function lockPage() {
    if (scrollLock.n++ > 0) return;
    var touch = window.matchMedia && window.matchMedia('(max-width: 1000px), (pointer: coarse)').matches, de = document.documentElement;
    scrollLock.y = window.pageYOffset || de.scrollTop || 0; scrollLock.fixed = touch;
    if (touch) { var b = document.body.style; b.position = 'fixed'; b.top = (-scrollLock.y) + 'px'; b.left = '0'; b.right = '0'; b.width = '100%'; }
    else de.style.overflow = 'hidden';
  }
  function unlockPage() {
    if (scrollLock.n === 0 || --scrollLock.n > 0) return;
    var de = document.documentElement, b = document.body.style;
    if (scrollLock.fixed) { b.position = ''; b.top = ''; b.left = ''; b.right = ''; b.width = ''; de.style.scrollBehavior = 'auto'; window.scrollTo(0, scrollLock.y); de.style.scrollBehavior = ''; }
    else de.style.overflow = '';
  }
  function wireViewport() {
    var orig = HTMLDialogElement.prototype.showModal, origin = null, originAt = 0;
    document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('button, a, .crow, .acct'); if (t) { origin = t; originAt = Date.now(); } }, true);
    HTMLDialogElement.prototype.showModal = function () {
      var wasOpen = this.open, r = orig.apply(this, arguments);
      if (!wasOpen) { lockPage(); this.addEventListener('close', unlockPage, { once: true }); openMotion(this, Date.now() - originAt < 900 ? origin : null); }
      return r;
    };
    var vv = window.visualViewport, root = document.documentElement;
    function apply(reveal) {
      if (!vv) return;
      var open = !!document.querySelector('dialog[open]'), kb = open && (window.innerHeight - vv.height > 120);
      root.classList.toggle('kb-open', kb);
      root.style.setProperty('--vv-top', vv.offsetTop + 'px'); root.style.setProperty('--vv-h', vv.height + 'px');
      if (kb && reveal) {
        var a = document.activeElement;
        if (a && a.closest && a.closest('dialog[open]') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) a.scrollIntoView({ block: 'center' });
      }
    }
    if (vv) { vv.addEventListener('resize', function () { apply(true); }); vv.addEventListener('scroll', function () { apply(false); }); }
    document.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('dialog')) setTimeout(function () { apply(true); }, 350); });
    document.addEventListener('focusout', function () { setTimeout(function () { apply(false); }, 200); });
    document.addEventListener('close', function () { setTimeout(function () { apply(false); }, 0); }, true);
  }

  /* ---------- motion ---------- */
  var reducedMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(reducedMq && reducedMq.matches); }
  var EASE = 'cubic-bezier(.2,.7,.2,1)';

  /* Tab glide: the leading edge moves first and the trailing edge catches up */
  function placeInd(box, animate) {
    if (!box) return;
    var ind = box.querySelector('.nav-ind'), act = box.querySelector('a.active');
    if (!ind) return;
    if (!act || !act.offsetWidth) { ind.style.opacity = '0'; ind._pos = null; return; }
    var vert = box.classList.contains('nav'), pS = vert ? 'top' : 'left', pE = vert ? 'bottom' : 'right', st, en;
    if (vert) { st = act.offsetTop; en = box.clientHeight - act.offsetTop - act.offsetHeight; }
    else { st = act.offsetLeft; en = box.clientWidth - act.offsetLeft - act.offsetWidth; ind.style.top = act.offsetTop + 'px'; ind.style.bottom = (box.clientHeight - act.offsetTop - act.offsetHeight) + 'px'; }
    var prev = ind._pos, glide = !!(animate && prev && !reduced() && st !== prev.st);
    if (glide) {
      var leadIsStart = !(st > prev.st);
      ind.style.transitionProperty = pS + ', ' + pE + ', opacity';
      ind.style.transitionTimingFunction = 'cubic-bezier(.3,.9,.3,1)';
      ind.style.transitionDuration = (leadIsStart ? '170ms, 300ms' : '300ms, 170ms') + ', 160ms';
      ind.style.transitionDelay = (leadIsStart ? '0ms, 80ms' : '80ms, 0ms') + ', 0ms';
    } else ind.style.transition = 'none';
    ind.style[pS] = st + 'px'; ind.style[pE] = en + 'px'; ind.style.opacity = '1';
    if (!glide) { void ind.offsetWidth; ind.style.transition = ''; }
    ind._pos = { st: st, en: en };
  }
  function placeInds(animate) { placeInd($('.nav'), animate); placeInd($('.tabbar'), animate); }

  /* Pulse to confirm */
  function pulse(btn, danger) {
    if (!btn || reduced()) return;
    btn.classList.remove('pulse', 'pulse-danger'); void btn.offsetWidth;
    btn.classList.add(danger || btn.classList.contains('danger') ? 'pulse-danger' : 'pulse');
    setTimeout(function () { btn.classList.remove('pulse', 'pulse-danger'); }, 560);
  }
  function settle(dlgSel, btnSel) {
    var b = btnSel && $(btnSel);
    if (!b || reduced()) { closeIf(dlgSel); return; }
    pulse(b); setTimeout(function () { closeIf(dlgSel); }, 200);
  }

  /* Button to progress bar and back */
  function withProgress(btn, work, ok) {
    if (!btn || !work || !work.then || btn.classList.contains('is-progress')) return;
    var t0 = Date.now(); btn.style.minWidth = btn.offsetWidth + 'px'; btn.classList.add('is-progress'); btn.setAttribute('aria-busy', 'true');
    function finish() {
      setTimeout(function () {
        btn.classList.remove('is-progress'); btn.removeAttribute('aria-busy');
        setTimeout(function () { btn.style.minWidth = ''; if (ok && ok()) pulse(btn); }, reduced() ? 0 : 300);
      }, reduced() ? 0 : Math.max(0, 360 - (Date.now() - t0)));
    }
    work.then(finish, finish);
  }

  /* Expand the same element: a desktop dialog grows out of the button or card that opened it */
  function openMotion(dlg, origin) {
    if (reduced() || !dlg.animate) return;
    var sheet = dlg.classList.contains('sheet') && window.matchMedia('(max-width: 720px)').matches;
    if (sheet) { dlg.animate([{ transform: 'translateY(48px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: EASE }); return; }
    var D = dlg.getBoundingClientRect(); if (!D.width) return;
    var S = origin && origin.isConnected ? origin.getBoundingClientRect() : null;
    if (!S || !S.width) { dlg.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE }); return; }
    var cl = function (v, lo, hi) { return Math.min(Math.max(v, lo), hi); };
    var x1 = cl(S.left, D.left, D.right), x2 = cl(S.right, D.left, D.right), y1 = cl(S.top, D.top, D.bottom), y2 = cl(S.bottom, D.top, D.bottom);
    dlg.animate([{ clipPath: 'inset(' + (y1 - D.top) + 'px ' + (D.right - x2) + 'px ' + (D.bottom - y2) + 'px ' + (x1 - D.left) + 'px round 8px)', opacity: .25 },
      { clipPath: 'inset(0px 0px 0px 0px round 16px)', opacity: 1 }], { duration: 320, easing: EASE });
  }

  /* Rubber band: sheets follow your finger down, and resist like elastic when pulled up past their rest position */
  function rubber(x) { return 56 * (1 - 1 / (x * 0.5 / 56 + 1)); }
  function sheetOffset(dy) { return dy >= 0 ? dy : -rubber(-dy); }
  function wireSheets() {
    Array.prototype.forEach.call(document.querySelectorAll('dialog.sheet'), function (dlg) {
      var g = document.createElement('div'); g.className = 'grab'; g.setAttribute('aria-hidden', 'true'); dlg.insertBefore(g, dlg.firstChild);
      var drag = null, handles = [g, dlg.querySelector('h2')];
      function down(e) {
        if (!window.matchMedia('(max-width: 720px)').matches || (e.pointerType === 'mouse' && e.button !== 0)) return;
        drag = { y: e.clientY, t: Date.now(), dy: 0, id: e.pointerId, el: e.currentTarget };
        try { drag.el.setPointerCapture(e.pointerId); } catch (x) {}
      }
      function move(e) { if (!drag || e.pointerId !== drag.id) return; drag.dy = e.clientY - drag.y; dlg.style.transform = 'translateY(' + sheetOffset(drag.dy) + 'px)'; }
      function up(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var dy = drag.dy, v = dy / Math.max(1, Date.now() - drag.t), at = sheetOffset(dy); drag = null;
        if (dy > 110 || v > 0.7) {
          var h = dlg.getBoundingClientRect().height;
          if (!dlg.animate || reduced()) { dlg.style.transform = ''; dlg.close(); return; }
          var out = dlg.animate([{ transform: 'translateY(' + at + 'px)' }, { transform: 'translateY(' + (h + 60) + 'px)' }], { duration: 190, easing: 'ease-in', fill: 'forwards' });
          out.onfinish = function () { dlg.style.transform = ''; dlg.close(); out.cancel(); };
        } else {
          dlg.style.transform = '';
          if (dlg.animate && !reduced() && at) dlg.animate([{ transform: 'translateY(' + at + 'px)' }, { transform: 'translateY(0)' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.3,1)' });
        }
      }
      handles.forEach(function (el) { if (!el) return; el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
    });
  }
  function wireMotion() {
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { placeInds(false); });
    if (reducedMq) { var f = function () { placeInds(false); }; if (reducedMq.addEventListener) reducedMq.addEventListener('change', f); }
  }

