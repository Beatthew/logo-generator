/* app.js — allapot, rajzolas, navigacio, export */
(function () {
  'use strict';

  var STORE = 'spiral-logo-builder/v1';

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var sheet = document.getElementById('sheet');
  var chips = document.getElementById('chips');
  var gridCats = document.getElementById('gridCats');
  var presetsBox = document.getElementById('presets');
  var browse = document.getElementById('browse');
  var editor = document.getElementById('editor');
  var edBody = document.getElementById('edBody');
  var edTitle = document.getElementById('edTitle');
  var toastEl = document.getElementById('toast');

  var P = Params.defaults();
  var cache = null;          // { paths, key }
  var undoStack = [];
  var editSnapshot = null;
  var editCat = null;
  var reserved = 0, reservedTarget = 0, animating = false;
  var exportOpts = { size: 1024, transparent: false };

  /* ------------------------------------------------------------- allapot */
  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return;
      var o = JSON.parse(raw);
      for (var k in P) if (P.hasOwnProperty(k) && o[k] !== undefined) P[k] = o[k];
    } catch (e) { /* elso indulas */ }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(P)); } catch (e) {}
  }
  function snapshot() { return JSON.parse(JSON.stringify(P)); }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 40) undoStack.shift();
    document.getElementById('btnUndo').disabled = false;
  }
  function applyAll(o) {
    for (var k in P) if (P.hasOwnProperty(k) && o[k] !== undefined) P[k] = o[k];
    cache = null;
    syncEditor();
    refreshAllTiles();
    draw();
    save();
  }

  /* -------------------------------------------------------------- rajzolas */
  function geomKey() {
    var s = '';
    for (var k in P) if (P.hasOwnProperty(k) && k !== 'bg' && k !== 'fg') s += k + ':' + P[k] + ';';
    return s;
  }

  function paths() {
    var key = geomKey();
    if (!cache || cache.key !== key) cache = { key: key, paths: Geometry.generate(P).paths };
    return cache.paths;
  }

  function sizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var w = window.innerWidth, h = window.innerHeight;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    cv._dpr = dpr; cv._w = w; cv._h = h;
  }

  function draw() {
    var w = cv._w, h = cv._h;
    var avail = Math.max(160, h - reserved);
    var side = Math.min(w * 0.9, avail * 0.86);
    var fit = side / Math.min(w, h);
    var offsetY = (avail / 2) - (h / 2);
    Render.drawCanvas(ctx, paths(), {
      width: w, height: h, dpr: cv._dpr,
      bg: P.bg, fg: P.fg, fit: fit, offsetY: offsetY
    });
    document.body.dataset.ui = Exporters.luminance(P.bg) > 0.55 ? 'light' : 'dark';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', P.bg);
  }

  var pending = false;
  function scheduleDraw() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; draw(); });
  }

  /* a lap magassaganak valtozasat simitva koveti a forma pozicioja */
  function setReserved(px) {
    reservedTarget = px;
    if (animating) return;
    animating = true;
    (function step() {
      reserved += (reservedTarget - reserved) * 0.22;
      if (Math.abs(reservedTarget - reserved) < 0.6) { reserved = reservedTarget; animating = false; }
      draw();
      if (animating) requestAnimationFrame(step);
    })();
  }

  function syncReserved() {
    var st = sheet.dataset.state;
    var top = sheet.offsetHeight;
    setReserved(st === 'open' ? Math.min(top, window.innerHeight * 0.5) : top);
  }

  /* ------------------------------------------------------------ navigacio */
  function setState(s) {
    sheet.dataset.state = s;
    if (s !== 'editor') {
      editor.hidden = true;
      browse.hidden = false;
      editCat = null;
    }
    setTimeout(syncReserved, 30);
    setTimeout(syncReserved, 420);
  }

  function openEditor(catId) {
    var cat = null;
    Params.CATEGORIES.forEach(function (c) { if (c.id === catId) cat = c; });
    if (!cat) return;

    editSnapshot = snapshot();
    editCat = cat;
    edTitle.textContent = cat.label;
    edBody.innerHTML = '';
    edBody._ctls = [];

    cat.params.forEach(function (key) {
      var c = UI.buildControl(key, P, onParamChange);
      edBody.appendChild(c);
      edBody._ctls.push(c);
    });

    if (cat.id === 'colour') edBody.appendChild(buildPalettes());

    browse.hidden = true;
    editor.hidden = false;

    // A meresek szinkron tortennek: az offsetHeight/scrollHeight olvasasa
    // maga kenyszeriti ki a layoutot, igy a lap egybol a vegleges magassagra
    // nyilik — nincs egy kepkockanyi ugras.
    edBody._ctls.forEach(function (c) { if (c._afterMount) c._afterMount(); });
    var head = editor.querySelector('.ed-head');
    // edBody flex:1, ezert a scrollHeight-ja a kiosztott helyet tukrozne;
    // a tenyleges tartalom a gyermekek magassaganak osszege.
    var contentH = 0;
    for (var i = 0; i < edBody.children.length; i++) contentH += edBody.children[i].offsetHeight;
    var wanted = 26 + head.offsetHeight +
                 Math.min(contentH + 22, window.innerHeight * 0.46);
    document.documentElement.style.setProperty('--editor-h', Math.round(wanted) + 'px');
    sheet.dataset.state = 'editor';
    setTimeout(syncReserved, 30);
    setTimeout(syncReserved, 420);
  }

  function closeEditor(revert) {
    if (editSnapshot) {
      if (revert) {
        for (var k in P) if (P.hasOwnProperty(k)) P[k] = editSnapshot[k];
        cache = null;
        draw();
      } else if (JSON.stringify(editSnapshot) !== JSON.stringify(P)) {
        // az editorban tortent valtoztatas egyetlen visszavonhato lepes
        undoStack.push(editSnapshot);
        if (undoStack.length > 40) undoStack.shift();
        document.getElementById('btnUndo').disabled = false;
      }
      save();
    }
    editSnapshot = null;
    refreshAllTiles();
    setState('peek');
  }

  function onParamChange(key, value, live) {
    if (!live && editSnapshot === null) pushUndo();
    P[key] = value;
    cache = null;
    scheduleDraw();
    if (!live) save();
    if (key === 'shape' || key === 'bg' || key === 'fg') refreshAllTiles();
  }

  function syncEditor() {
    if (!edBody._ctls) return;
    edBody._ctls.forEach(function (c) { if (c._sync) c._sync(P); });
  }

  function refreshAllTiles() {
    UI.refreshTiles(chips, P);
    UI.refreshTiles(gridCats, P);
  }

  /* -------------------------------------------------------------- palettak */
  function buildPalettes() {
    var wrap = UI.el('div', 'ctl');
    var row = UI.el('div', 'palettes');
    Params.PALETTES.forEach(function (pair) {
      var b = UI.el('button', 'pal', '<i style="background:' + pair[0] + '"></i><i style="background:' + pair[1] + '"></i>');
      b.type = 'button';
      b.addEventListener('click', function () {
        P.bg = pair[0]; P.fg = pair[1];
        syncEditor(); refreshAllTiles(); scheduleDraw(); save();
      });
      row.appendChild(b);
    });
    wrap.appendChild(row);

    var sw = UI.el('button', 'btn', 'színek cseréje');
    sw.type = 'button';
    sw.style.marginTop = '14px';
    sw.addEventListener('click', function () {
      var t = P.bg; P.bg = P.fg; P.fg = t;
      syncEditor(); refreshAllTiles(); scheduleDraw(); save();
    });
    wrap.appendChild(sw);
    return wrap;
  }

  /* --------------------------------------------------------------- presets */
  var presetsBuilt = false;
  function buildPresets() {
    if (presetsBuilt) return;
    presetsBuilt = true;
    Params.PRESETS.forEach(function (pr) {
      var b = UI.el('button', 'preset');
      b.type = 'button';
      var c = document.createElement('canvas');
      var S = 136;
      c.width = S; c.height = S;
      var full = Params.defaults();
      for (var k in pr.p) if (pr.p.hasOwnProperty(k)) full[k] = pr.p[k];
      var pp = Geometry.generate(full).paths;
      Render.drawCanvas(c.getContext('2d'), pp, {
        width: S, height: S, dpr: 1, bg: full.bg, fg: full.fg, fit: 0.92
      });
      b.appendChild(c);
      b.appendChild(document.createTextNode(pr.name));
      b.addEventListener('click', function () {
        pushUndo();
        applyAll(full);
        toast(pr.name);
      });
      presetsBox.appendChild(b);
    });
  }

  /* -------------------------------------------------------------- shuffle */
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function rr(a, b, step) {
    var v = a + Math.random() * (b - a);
    return step ? Math.round(v / step) * step : v;
  }

  function shuffle() {
    pushUndo();
    var base = pick(Params.PRESETS);
    var n = {};
    for (var k in base.p) if (base.p.hasOwnProperty(k)) n[k] = base.p[k];

    n.shape = pick(Geometry.SHAPES);
    n.mode = Math.random() < 0.72 ? 'spiral' : pick(['rings', 'phyllo']);
    n.strands = Math.round(rr(8, 56, 1));
    n.steps = n.mode === 'phyllo' ? Math.round(rr(6, 22, 1)) : Math.round(rr(1, 18, 1));
    n.twist = Math.random() < 0.25 ? 0 : rr(-1.6, 1.8, 0.01);
    n.spacing = rr(0.6, 1.8, 0.02);
    n.scale = Math.round(rr(45, 165, 1));
    n.ratio = Math.random() < 0.5 ? 1 : rr(0.4, 3.6, 0.05);
    n.chaos = Math.random() < 0.45 ? Math.round(rr(10, 75, 1)) : 0;
    n.symOrder = pick([1, 1, 2, 3, 4, 5, 6, 8]);
    n.seed = Math.floor(Math.random() * 99999);
    n.rInner = Math.round(rr(0, 55, 1));
    n.rOuter = Math.round(rr(88, 100, 1));
    n.rampMode = pick(Geometry.RAMP_MODES);
    n.rampAmount = Math.round(rr(25, 85, 1));
    n.warp = Math.random() < 0.4 ? rr(0.2, 0.85, 0.01) : 0;
    n.lobes = Math.random() < 0.45 ? Math.round(rr(3, 14, 1)) : 0;
    n.petalAmp = Math.round(rr(-30, 30, 1));
    n.petalPhase = Math.round(rr(0, 360, 1));
    n.orient = pick(Geometry.ORIENTS);
    n.spinRamp = Math.round(rr(-360, 360, 5));

    if (Math.random() < 0.6) {
      var pal = pick(Params.PALETTES);
      n.bg = pal[0]; n.fg = pal[1];
    } else { n.bg = P.bg; n.fg = P.fg; }

    applyAll(n);
  }

  /* --------------------------------------------------------------- export */
  function stamp() {
    var d = new Date();
    function p(x) { return (x < 10 ? '0' : '') + x; }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
           p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function deliver(blob, name, mime) {
    if (Exporters.canShareFiles()) {
      Exporters.shareFile(blob, name, mime).then(function () {
        toast('megosztva: ' + name);
      }).catch(function (e) {
        if (e && e.name === 'AbortError') return;
        Exporters.download(blob, name);
        toast(name);
      });
    } else {
      Exporters.download(blob, name);
      toast(name);
    }
  }

  function doExport(kind) {
    var pp = paths();
    var o = { bg: P.bg, fg: P.fg, size: exportOpts.size, transparent: exportOpts.transparent };
    var name = 'spiral-' + stamp();
    if (kind === 'svg') {
      var svg = Exporters.toSVG(pp, o);
      deliver(new Blob([svg], { type: 'image/svg+xml' }), name + '.svg', 'image/svg+xml');
    } else if (kind === 'pdf') {
      var bytes = Exporters.toPDF(pp, o);
      deliver(new Blob([bytes], { type: 'application/pdf' }), name + '.pdf', 'application/pdf');
    } else {
      Exporters.toPNG(pp, o).then(function (b) { deliver(b, name + '.png', 'image/png'); });
    }
    closeModal();
  }

  var modal = document.getElementById('exportModal');
  function openModal() {
    modal.setAttribute('open', '');
    syncSegs('expSize', String(exportOpts.size));
    syncSegs('expBg', exportOpts.transparent ? '1' : '0');
  }
  function closeModal() { modal.removeAttribute('open'); }

  function syncSegs(id, v) {
    var box = document.getElementById(id);
    box.querySelectorAll('.seg').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.v === v));
    });
  }

  /* ---------------------------------------------------------------- toast */
  var toastT = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('show'); }, 2100);
  }

  /* ----------------------------------------------------------------- init */
  function init() {
    load();
    sizeCanvas();

    Params.CATEGORIES.forEach(function (c) {
      chips.appendChild(UI.makeTile(c, P, openEditor));
      gridCats.appendChild(UI.makeTile(c, P, openEditor));
    });

    UI.initSheet(sheet, {
      setState: setState,
      onTapGrabber: function () {
        setState(sheet.dataset.state === 'open' ? 'peek' : 'open');
        if (sheet.dataset.state === 'open') buildPresets();
      }
    });

    document.getElementById('edCancel').addEventListener('click', function () { closeEditor(true); });
    document.getElementById('edOk').addEventListener('click', function () { closeEditor(false); });
    document.getElementById('btnShuffle').addEventListener('click', shuffle);
    document.getElementById('btnExport').addEventListener('click', openModal);
    document.getElementById('btnExport2').addEventListener('click', openModal);
    document.getElementById('btnReset').addEventListener('click', function () {
      pushUndo(); applyAll(Params.defaults()); toast('alaphelyzet visszaállítva');
    });
    document.getElementById('btnUndo').addEventListener('click', function () {
      if (!undoStack.length) return;
      applyAll(undoStack.pop());
      document.getElementById('btnUndo').disabled = undoStack.length === 0;
    });
    document.getElementById('btnUndo').disabled = true;

    modal.querySelectorAll('[data-close]').forEach(function (n) {
      n.addEventListener('click', closeModal);
    });
    document.getElementById('expSize').addEventListener('click', function (e) {
      var b = e.target.closest('.seg'); if (!b) return;
      exportOpts.size = parseInt(b.dataset.v, 10);
      syncSegs('expSize', b.dataset.v);
    });
    document.getElementById('expBg').addEventListener('click', function (e) {
      var b = e.target.closest('.seg'); if (!b) return;
      exportOpts.transparent = b.dataset.v === '1';
      syncSegs('expBg', b.dataset.v);
    });
    document.getElementById('expSvg').addEventListener('click', function () { doExport('svg'); });
    document.getElementById('expPdf').addEventListener('click', function () { doExport('pdf'); });
    document.getElementById('expPng').addEventListener('click', function () { doExport('png'); });

    // a vasznon tapolva a lap visszaugrik alaphelyzetbe
    cv.addEventListener('click', function () {
      if (sheet.dataset.state === 'open') setState('peek');
    });

    // felfele swipe barhonnan a lapon
    var sy = 0;
    sheet.addEventListener('touchstart', function (e) { sy = e.touches[0].clientY; }, { passive: true });
    sheet.addEventListener('touchend', function (e) {
      var dy = sy - e.changedTouches[0].clientY;
      if (dy > 70 && sheet.dataset.state === 'peek' && !e.target.closest('.carousel,.palettes,#chips')) {
        setState('open'); buildPresets();
      }
    }, { passive: true });

    window.addEventListener('resize', function () {
      sizeCanvas(); syncReserved(); draw();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { sizeCanvas(); syncReserved(); draw(); }, 220);
    });

    reserved = reservedTarget = sheet.offsetHeight;
    draw();
    syncReserved();

    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})();
