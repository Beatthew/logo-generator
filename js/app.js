/* app.js — allapot, rajzolas, navigacio, export */
(function () {
  'use strict';

  var STORE = 'spiral-logo-builder/v1';

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var sheet = document.getElementById('sheet');
  var gridCats = document.getElementById('gridCats');
  var presetsBox = document.getElementById('presets');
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
  function pushUndoState(st) {
    undoStack.push(st);
    if (undoStack.length > 40) undoStack.shift();
    document.getElementById('btnUndo').disabled = false;
  }
  function pushUndo() { pushUndoState(snapshot()); }

  var saveT = 0;
  function saveSoon() {
    clearTimeout(saveT);
    saveT = setTimeout(save, 400);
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
  /* A szinek es az abra allasa nem befolyasolja a geometriat: mindketto
     rajzolaskor dol el, ezert nem szerepelnek a cache kulcsban — igy a
     porgetes es a szinvaltas nem generalja ujra a path-okat. */
  function geomKey() {
    var s = '';
    for (var k in P) {
      if (P.hasOwnProperty(k) && k !== 'bg' && k !== 'fg' && k !== 'turn') {
        s += k + ':' + P[k] + ';';
      }
    }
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
      bg: P.bg, fg: P.fg, fit: fit, offsetY: offsetY, turn: P.turn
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

  function navHeight() {
    var n = document.getElementById('navbar');
    return n ? n.offsetHeight : 0;
  }

  /* A rajz a nav sav es a lap folotti savba kerul kozepre. A lap magassagat
     korlatozzuk, hogy a forma ne szoruljon ossze teljesen. */
  function syncReserved() {
    var h = navHeight() + sheet.offsetHeight;
    setReserved(Math.min(h, window.innerHeight * 0.62));
  }

  /* ------------------------------------------------------------ navigacio
     Harom ful (minták · vezérlők · mentettek), mindegyik sajat nezetet
     hoz a lapra. A lap barmilyen magassagban megallhat, es egeszen a nav
     savig lehuzhato, hogy csak a rajz maradjon. */
  var VIEWS = {
    presets: document.getElementById('viewPresets'),
    controls: document.getElementById('viewControls'),
    saved: document.getElementById('viewSaved'),
    editor: editor
  };
  var navItems = [].slice.call(document.querySelectorAll('.nav-item'));
  var DEFAULT_H = 0;

  function defaultHeight() {
    if (!DEFAULT_H) DEFAULT_H = Math.round(window.innerHeight * 0.52);
    return DEFAULT_H;
  }

  function showView(name) {
    for (var k in VIEWS) if (VIEWS.hasOwnProperty(k)) VIEWS[k].hidden = (k !== name);
    if (name !== 'editor') editCat = null;
  }

  function markNav(tab) {
    navItems.forEach(function (b) {
      var on = tab && b.dataset.tab === tab && sheet.dataset.state !== 'closed';
      b.setAttribute('aria-selected', String(!!on));
    });
  }

  /* s: 'closed' | 'open' | 'editor' */
  function setState(s, tab) {
    if (s === 'closed') {
      sheet.dataset.state = 'closed';
      markNav(null);
    } else if (s === 'editor') {
      sheet.dataset.state = 'editor';
      showView('editor');
      markNav('controls');
    } else {
      if (tab) {
        sheet.dataset.tab = tab;
        showView(tab);
        if (tab === 'presets') buildPresets();
        if (tab === 'saved') renderSaved();
      }
      setSheetHeight(defaultHeight());
      sheet.dataset.state = 'open';
      markNav(sheet.dataset.tab);
    }
    setTimeout(syncReserved, 30);
    setTimeout(syncReserved, 430);
  }

  function setSheetHeight(px) {
    document.documentElement.style.setProperty('--sheet-open', Math.round(px) + 'px');
  }

  /* a nav savra koppintva: ugyanaz a ful bezar, masik ful valt */
  function onNav(tab) {
    var open = sheet.dataset.state !== 'closed';
    if (open && sheet.dataset.tab === tab && sheet.dataset.state !== 'editor') {
      setState('closed');
    } else {
      setState('open', tab);
    }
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
      var c = UI.buildControl(key, P, onParamChange, ANIM_API);
      edBody.appendChild(c);
      edBody._ctls.push(c);
    });

    if (cat.id === 'colour') edBody.appendChild(buildPalettes());

    showView('editor');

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
    setState('editor');
  }

  function closeEditor(revert) {
    if (editSnapshot) {
      if (revert && editCat) {
        editCat.params.forEach(stopAnim);     // a megse az animaciot is leallitja
      }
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
    setState('open', 'controls');       // vissza a vezerlok listajara
  }

  function onParamChange(key, value, live) {
    if (live) stopAnim(key);            // a kez atveszi az iranyitast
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

  /* Fut-e animacio az adott kategoria valamelyik parameteren? */
  function catHasAnim(catId) {
    var cat = null;
    Params.CATEGORIES.forEach(function (c) { if (c.id === catId) cat = c; });
    if (!cat) return false;
    for (var i = 0; i < cat.params.length; i++) {
      if (anims[cat.params[i]]) return true;
    }
    return false;
  }

  function refreshAllTiles() {
    UI.refreshTiles(gridCats, P, catHasAnim);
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
        width: S, height: S, dpr: 1, bg: full.bg, fg: full.fg, fit: 0.92, turn: full.turn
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

  /* ------------------------------------------------------------- animacio
     A csuszkara koppintva (nem huzva) a parameter magatol mozogni kezd.
       - a fokos, teljes kort bejaro csuszkak korbe mennek: 360 utan ujra 0
       - a tobbi oda-vissza jar a ket vegallas kozott
     Tobb parameter is futhat egyszerre. */
  var SWEEP_MS = 7000;      // egy vegallastol a masikig
  var CIRCLE_MS = 12000;    // egy teljes kor a fokos csuszkaknal

  var anims = {};           // key -> { dir }
  var animRAF = 0, animLast = 0, animSaved = 0;

  function isCircular(d) {
    return d.unit === '°' && d.min === 0;
  }

  function animActive(key) { return !!anims[key]; }

  function toggleAnim(key) {
    if (anims[key]) {
      delete anims[key];
      toast('animáció ki · ' + Params.DEFS[key].label);
      save();
    } else {
      anims[key] = { dir: 1, raw: P[key] };
      toast('animáció be · ' + Params.DEFS[key].label);
      startAnim();
    }
    syncEditor();
    refreshAllTiles();
  }

  function stopAnim(key) {
    if (anims[key]) { delete anims[key]; syncEditor(); refreshAllTiles(); }
  }

  function hasAnims() {
    for (var k in anims) if (anims.hasOwnProperty(k)) return true;
    return false;
  }

  function startAnim() {
    if (animRAF) return;
    animLast = performance.now();
    animSaved = animLast;
    animRAF = requestAnimationFrame(animStep);
  }

  /* Hatterbe kerulve a bongeszo felfuggeszti a kepkockakat; visszateresnel
     ujrainditjuk, es az orat is nullazzuk, hogy ne ugorjon nagyot. */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !hasAnims()) return;
    animRAF = 0;
    startAnim();
  });

  function animStep(now) {
    animRAF = 0;
    var dt = Math.min(now - animLast, 64);
    animLast = now;

    var running = false;
    for (var key in anims) {
      if (!anims.hasOwnProperty(key)) continue;
      running = true;
      var a = anims[key];
      var d = Params.DEFS[key];
      var span = d.max - d.min;

      // A halmozast nyers ertekkel vezetjuk: ha a kepkockankenti novekmeny
      // kisebb, mint a csuszka fel lepese (pl. a "szálak" lepese 1), akkor a
      // kerekitett ertekbol indulva minden kepkockan visszakerekedne
      // ugyanoda, es a csuszka allna.
      if (a.raw === undefined) a.raw = P[key];

      if (isCircular(d)) {
        a.raw += span * dt / CIRCLE_MS;
        while (a.raw > d.max) a.raw -= span;          // 360 utan ujra 0
      } else {
        a.raw += a.dir * span * dt / SWEEP_MS;
        if (a.raw >= d.max) { a.raw = d.max; a.dir = -1; }
        else if (a.raw <= d.min) { a.raw = d.min; a.dir = 1; }
      }
      P[key] = Math.round(a.raw / d.step) * d.step;
    }

    if (!running) { saveSoon(); return; }

    cache = null;
    draw();
    if (sheet.dataset.state === 'editor') syncEditor();
    // A saveSoon-t nem hivhatjuk kepkockankent: az idozitot minden frame
    // ujrainditana, es a mentes soha nem sulne el. Ritkan, sajat orarol.
    if (now - animSaved > 2500) { animSaved = now; save(); }
    animRAF = requestAnimationFrame(animStep);
  }

  var ANIM_API = { toggle: toggleAnim, active: animActive };

  /* ------------------------------------------------------------ mentettek
     A kedvencek a bongeszoben maradnak (localStorage), fajl nelkul. Csak a
     parametereket taroljuk — a kepet mindig ujrarajzoljuk beloluk, igy egy
     bejegyzes par szaz byte. */
  var SAVED_KEY = 'spiral-logo-builder/saved';
  var SAVED_MAX = 60;

  function loadSaved() {
    try {
      var a = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function storeSaved(list) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function saveCurrent() {
    var list = loadSaved();
    var params = snapshot();
    var same = JSON.stringify(params);
    for (var i = 0; i < list.length; i++) {
      if (JSON.stringify(list[i].p) === same) { toast('ez már mentve van'); return; }
    }
    list.unshift({ id: Date.now(), p: params });
    if (list.length > SAVED_MAX) list.length = SAVED_MAX;
    storeSaved(list);
    renderSaved();
    toast('elmentve · ' + list.length + ' db');
  }

  function deleteSaved(id) {
    var list = loadSaved().filter(function (x) { return x.id !== id; });
    storeSaved(list);
    renderSaved();
  }

  var savedBox = document.getElementById('savedList');
  var savedEmpty = document.getElementById('savedEmpty');

  function renderSaved() {
    var list = loadSaved();
    savedBox.innerHTML = '';
    savedEmpty.hidden = list.length > 0;
    list.forEach(function (item) {
      var b = UI.el('button', 'preset');
      b.type = 'button';
      var c = document.createElement('canvas');
      var S = 136;
      c.width = S; c.height = S;
      var full = Params.defaults();
      for (var k in item.p) if (item.p.hasOwnProperty(k)) full[k] = item.p[k];
      Render.drawCanvas(c.getContext('2d'), Geometry.generate(full).paths, {
        width: S, height: S, dpr: 1, bg: full.bg, fg: full.fg, fit: 0.92, turn: full.turn
      });
      b.appendChild(c);
      b.appendChild(document.createTextNode(
        (Params.SHAPE_LABELS[full.shape] || full.shape) + ' · ' + full.strands));
      b.addEventListener('click', function () {
        pushUndo();
        applyAll(full);
        toast('betöltve');
      });

      var del = UI.el('button', 'del', '&times;');
      del.type = 'button';
      del.setAttribute('aria-label', 'törlés');
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        deleteSaved(item.id);
      });
      b.appendChild(del);
      savedBox.appendChild(b);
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

  var SAID = {
    mentve: 'elmentve: ',
    megosztva: 'megosztva: ',
    letoltve: 'letöltve: ',
    megszakitva: 'mentés megszakítva'
  };

  function deliver(source, name, mime) {
    // A saveFile-t szinkron hivjuk a kattintasbol, hogy a rendszer
    // mentesi ablaka meg a felhasznaloi gesztus alatt nyiljon meg.
    Exporters.saveFile(source, name, mime).then(function (r) {
      if (r.how === 'kezi') { offerOpen(r.url, r.name); return; }
      toast(r.how === 'megszakitva' ? SAID.megszakitva : SAID[r.how] + r.name);
    }, function (e) {
      toast('a mentés nem sikerült: ' + (e && e.message ? e.message : e));
    });
  }

  /* Beagyazott bongeszoben (Messenger, Instagram) sem a megosztas, sem a
     letoltes nem megy — a fajlt megnyitjuk, onnan a rendszer mar tud menteni. */
  var openUrl = null;
  function offerOpen(url, name) {
    openUrl = url;
    document.getElementById('openMsg').textContent =
      'Ez a beépített böngésző (Messenger) nem enged fájlt menteni. ' +
      'Nyisd meg a(z) ' + name + ' fájlt, és hosszan rányomva mentsd el — ' +
      'vagy nyisd meg az oldalt Chrome-ban.';
    document.getElementById('openModal').setAttribute('open', '');
  }

  function doExport(kind) {
    var pp = paths();
    var o = { bg: P.bg, fg: P.fg, size: exportOpts.size,
              transparent: exportOpts.transparent, turn: P.turn };
    var name = 'spiral-' + stamp();
    closeModal();
    if (kind === 'svg') {
      var svg = Exporters.toSVG(pp, o);
      deliver(new Blob([svg], { type: 'image/svg+xml' }), name + '.svg', 'image/svg+xml');
    } else if (kind === 'pdf') {
      var bytes = Exporters.toPDF(pp, o);
      deliver(new Blob([bytes], { type: 'application/pdf' }), name + '.pdf', 'application/pdf');
    } else {
      // a PNG kodolas ~1 mp; a Promise-t adjuk at, hogy a mentesi ablak
      // azonnal, meg a gesztus alatt megnyilhasson
      toast('png készül…');
      deliver(Exporters.toPNG(pp, o), name + '.png', 'image/png');
    }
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

  /* ------------------------------------------------------------ gesztusok
     A vasznon barmikor, a lap allapotatol fuggetlenul:
       egy ujj  — az egesz abra porgetese, felengedes utan lendulettel
       ket ujj  — csavaras (elforditas) es a szalak szama (csipes)
     A porgetes csak rajzolasi transzformaciot mozgat, ezert a geometria
     nem szamolodik ujra kepkockankent. */
  var TAU = Math.PI * 2;
  var SPIN_FRICTION = 0.988;     // kepkockankent 60 fps-en — hosszu lecsenges
  var SPIN_MIN = 0.00006;        // rad/ms — ez alatt mar allonak latszik
  var TWIST_PER_TURN = 1.0;      // egy teljes koru csavaras ennyi fordulat
  var STALE_MS = 120;            // ennel regebbi mozgasbol nincs lendulet

  var G = { pts: {}, n: 0, mode: null, moved: false, snap: null,
            lastAng: 0, lastT: 0, prevAng: 0, accAng: 0,
            baseDist: 0, baseTwist: 0, baseStrands: 0,
            omega: 0, spinning: false, lastFrame: 0 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function wrap360(a) { a %= 360; return a < 0 ? a + 360 : a; }
  function norm(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  /* Az abra kozeppontja a vasznon — ugyanaz, amit a draw() hasznal. */
  function formCenter() {
    var avail = Math.max(160, cv._h - reserved);
    return { x: cv._w / 2, y: avail / 2 };
  }
  function angleAt(x, y) {
    var c = formCenter();
    return Math.atan2(y - c.y, x - c.x);
  }
  function twoFinger() {
    var ids = Object.keys(G.pts);
    var a = G.pts[ids[0]], b = G.pts[ids[1]];
    var dx = b.x - a.x, dy = b.y - a.y;
    return { ang: Math.atan2(dy, dx), dist: Math.sqrt(dx * dx + dy * dy) };
  }

  var hudEl, hudT = 0;
  function hud(msg) {
    if (!hudEl) hudEl = document.getElementById('hud');
    hudEl.textContent = msg;
    hudEl.classList.add('show');
    clearTimeout(hudT);
  }
  function hudOff(delay) {
    if (!hudEl) return;
    clearTimeout(hudT);
    hudT = setTimeout(function () { hudEl.classList.remove('show'); }, delay || 700);
  }

  function stopSpin() { G.spinning = false; G.omega = 0; }

  function spinStep() {
    if (!G.spinning) return;
    var now = performance.now();
    var dt = Math.min(now - G.lastFrame, 48);
    G.lastFrame = now;
    P.turn = wrap360(P.turn + G.omega * dt * 180 / Math.PI);
    G.omega *= Math.pow(SPIN_FRICTION, dt / 16.667);
    draw();
    if (Math.abs(G.omega) < SPIN_MIN) {
      G.spinning = false;
      refreshAllTiles();
      saveSoon();
      return;
    }
    requestAnimationFrame(spinStep);
  }

  function onDown(e) {
    // Ha ez az elso ujj, akkor elotte nem lehet aktiv erintes. Ha megis
    // maradt bent pointer (elveszett pointerup — hivas, alkalmazasvaltas),
    // itt takaritjuk ki, kulonben az egy ujjas huzas ket ujjasnak latszana.
    if (e.isPrimary) G.pts = {};
    if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch (err) {} }
    G.pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    G.n = Object.keys(G.pts).length;
    stopSpin();                                  // uj erintes megfogja az abrat
    G.moved = false;
    if (G.n === 1) {
      G.mode = 'spin';
      G.lastAng = angleAt(e.clientX, e.clientY);
      G.lastT = performance.now();
    } else if (G.n === 2) {
      G.mode = 'shape';
      if (!G.snap) G.snap = snapshot();
      var t = twoFinger();
      G.prevAng = t.ang;
      G.accAng = 0;
      G.baseDist = Math.max(t.dist, 40);
      G.baseTwist = P.twist;
      G.baseStrands = P.strands;
    }
  }

  function onMove(e) {
    var p = G.pts[e.pointerId];
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    G.moved = true;

    if (G.mode === 'spin' && G.n === 1) {
      var a = angleAt(e.clientX, e.clientY);
      var d = norm(a - G.lastAng);
      var now = performance.now();
      var dt = Math.max(now - G.lastT, 1);
      P.turn = wrap360(P.turn + d * 180 / Math.PI);
      G.omega = d / dt;
      G.lastAng = a;
      G.lastT = now;
      hud(Math.round(P.turn) + '°');
      scheduleDraw();
    } else if (G.mode === 'shape' && G.n >= 2) {
      var t = twoFinger();
      G.accAng += norm(t.ang - G.prevAng);       // korbeforgatas is kovetheto
      G.prevAng = t.ang;
      var d0 = Params.DEFS.twist, d1 = Params.DEFS.strands;
      P.twist = clamp(G.baseTwist + G.accAng / TAU * TWIST_PER_TURN, d0.min, d0.max);
      P.twist = Math.round(P.twist / d0.step) * d0.step;
      P.strands = clamp(Math.round(G.baseStrands * t.dist / G.baseDist), d1.min, d1.max);
      hud('csavarás ' + P.twist.toFixed(2) + '   ·   szálak ' + P.strands);
      scheduleDraw();
    }
  }

  function onUp(e) {
    if (!G.pts[e.pointerId]) return;
    delete G.pts[e.pointerId];
    var was = G.n;
    G.n = Object.keys(G.pts).length;

    if (was === 1 && G.mode === 'spin') {
      if (performance.now() - G.lastT > STALE_MS) G.omega = 0;  // megallt a kez
      if (Math.abs(G.omega) > SPIN_MIN) {
        G.spinning = true;
        G.lastFrame = performance.now();
        requestAnimationFrame(spinStep);
      } else {
        refreshAllTiles();
        saveSoon();
      }
      hudOff();
    }

    if (G.n === 0) {
      // A snapshot letere dont, nem az aktualis mod: mire az utolso ujj
      // felkerul, a mod mar visszavaltott porgetesre.
      if (G.snap) {
        pushUndoState(G.snap);                   // egyetlen visszavonhato lepes
        G.snap = null;
        refreshAllTiles();
        syncEditor();
        save();
      }
      G.mode = null;
      hudOff();
    } else if (G.n === 1) {
      // egy ujj maradt: valtsunk porgetesre, ugras nelkul
      var id = Object.keys(G.pts)[0];
      G.mode = 'spin';
      G.lastAng = angleAt(G.pts[id].x, G.pts[id].y);
      G.lastT = performance.now();
      G.omega = 0;
    }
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
      gridCats.appendChild(UI.makeTile(c, P, openEditor));
    });

    UI.initSheet(sheet, {
      setState: setState,
      setHeight: function (h) {          // ahol elengedtek, ott marad
        setSheetHeight(h);
        sheet.dataset.state = 'open';
        markNav(sheet.dataset.tab);
        setTimeout(syncReserved, 20);
      },
      onDrag: function (h) {             // huzas kozben a rajz is koveti
        setReserved(Math.min(navHeight() + h, window.innerHeight * 0.62));
      },
      onTapGrabber: function () {
        setState(sheet.dataset.state === 'closed' ? 'open' : 'closed', sheet.dataset.tab);
      }
    });

    navItems.forEach(function (b) {
      b.addEventListener('click', function () { onNav(b.dataset.tab); });
    });
    document.getElementById('btnSaveNow').addEventListener('click', saveCurrent);
    document.getElementById('btnShuffle2').addEventListener('click', shuffle);

    document.getElementById('edCancel').addEventListener('click', function () { closeEditor(true); });
    document.getElementById('edOk').addEventListener('click', function () { closeEditor(false); });
    // a fo kepernyon a mentes van kezugyben; az exportalas a vezerlok fulon marad
    document.getElementById('btnSave').addEventListener('click', function () {
      saveCurrent();
      if (sheet.dataset.state !== 'closed' && sheet.dataset.tab === 'saved') renderSaved();
    });
    document.getElementById('btnExport').addEventListener('click', openModal);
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

    var openM = document.getElementById('openModal');
    openM.querySelectorAll('[data-close]').forEach(function (n) {
      n.addEventListener('click', function () { openM.removeAttribute('open'); });
    });
    document.getElementById('openFile').addEventListener('click', function () {
      openM.removeAttribute('open');
      if (!openUrl) return;
      // a gomb kattintasa friss gesztus, igy a felugro ablak nem tiltott
      var w = window.open(openUrl, '_blank');
      if (!w) location.href = openUrl;      // ha megis blokkolva volt
    });

    // beagyazott bongeszoben elore szoljunk, ne a mentesnel derüljön ki
    if (Exporters.inAppBrowser()) {
      var warn = document.createElement('div');
      warn.className = 'opt-line';
      warn.style.cssText = 'display:block;font-size:12px;line-height:1.45;color:var(--ink-dim)';
      warn.textContent = 'Beépített böngészőben vagy (pl. Messenger) — itt a mentés ' +
        'korlátozott. A legjobb, ha az oldalt Chrome-ban nyitod meg.';
      modal.querySelector('.card h2').after(warn);
    }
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

    // gesztusok a vasznon
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    // ha az ujj a vasznon kivul (pl. a lap folott) emelkedik fel, a canvas
    // mar nem kapja meg az esemenyt — ezert az ablakon is figyeljuk
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // a vasznon tapolva a lap visszaugrik alaphelyzetbe — de csak akkor,
    // ha tenyleges koppintas volt, nem egy porgetes vegen
    cv.addEventListener('click', function () {
      if (G.moved) return;
      if (sheet.dataset.state !== 'closed') setState('closed');
    });

    window.addEventListener('resize', function () {
      sizeCanvas(); syncReserved(); draw();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { sizeCanvas(); syncReserved(); draw(); }, 220);
    });

    setSheetHeight(defaultHeight());
    setState('closed');
    reserved = reservedTarget = navHeight();
    draw();
    syncReserved();

    // fejlesztoi kapu a gesztusok tesztelesehez — csak helyi kiszolgalon
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      window.__dev = { P: P, G: G, draw: draw, snapshot: snapshot };
    }

    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})();
