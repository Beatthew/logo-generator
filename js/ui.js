/* ui.js — kontroll-epitok, csempek, bottom sheet gesztusok */
(function (global) {
  'use strict';

  var D = Params.DEFS;

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* Egy 'option' tipusu parameter ertekehez a megjelenitendo magyar cimke. */
  function optLabel(key, v) {
    var d = D[key];
    if (d && d.options) {
      for (var i = 0; i < d.options.length; i++) if (d.options[i][0] === v) return d.options[i][1];
    }
    return String(v);
  }

  function fmt(key, v) {
    var d = D[key];
    if (d.type === 'option') return optLabel(key, v);
    if (d.type === 'range') {
      var dec = d.step < 1 ? (d.step < 0.05 ? 2 : 1) : 0;
      return Number(v).toFixed(dec) + (d.unit || '');
    }
    return String(v);
  }

  /* ------------------------------------------------------------- kontroll */
  /* onChange(key, value, live) — live=true a huzas kozben */
  function buildControl(key, P, onChange, anim) {
    var d = D[key];
    if (d.type === 'range')  return rangeCtl(key, d, P, onChange, anim);
    if (d.type === 'option') return optionCtl(key, d, P, onChange);
    if (d.type === 'shape')  return shapeCtl(key, d, P, onChange);
    if (d.type === 'color')  return colorCtl(key, d, P, onChange);
    if (d.type === 'seed')   return seedCtl(key, d, P, onChange);
    return el('div');
  }

  var TAP_MOVE = 8;        // ennyi pixelen belul meg koppintas, nem huzas
  var TAP_MS = 350;

  function rangeCtl(key, d, P, onChange, anim) {
    var wrap = el('div', 'ctl');
    var head = el('div', 'ctl-head');
    var name = el('span', 'ctl-name', d.label);
    var val = el('span', 'ctl-value', fmt(key, P[key]));
    head.appendChild(name);
    head.appendChild(val);
    wrap.appendChild(head);

    // Az animacio kapcsoloja a csuszka mellett ul, hogy egyertelmu legyen,
    // melyik parametert inditja el.
    var ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.2v13.6L19 12z"/></svg>';
    var ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z"/></svg>';
    var animBtn = el('button', 'anim-btn', ICON_PLAY);
    animBtn.type = 'button';
    animBtn.title = 'automatikus mozgatás';
    animBtn.setAttribute('aria-label', 'automatikus mozgatás');

    var inp = document.createElement('input');
    inp.type = 'range';
    inp.min = d.min; inp.max = d.max; inp.step = d.step;
    inp.value = P[key];

    inp.addEventListener('input', function () {
      var v = parseFloat(inp.value);
      val.textContent = fmt(key, v);
      onChange(key, v, true);
    });
    inp.addEventListener('change', function () { onChange(key, parseFloat(inp.value), false); });

    if (anim) {
      // A range input mar a lenyomasra a koppintas helyere ugrik, ezert az
      // erteket megjegyezzuk, es ha kiderul, hogy koppintas volt (nem huzas),
      // visszaallitjuk — a koppintas igy csak az animaciot kapcsolja.
      var tap = null;
      inp.addEventListener('pointerdown', function (e) {
        tap = { x: e.clientX, y: e.clientY, t: performance.now(), v: inp.value };
      });
      inp.addEventListener('pointerup', function (e) {
        if (!tap) return;
        var moved = Math.abs(e.clientX - tap.x) > TAP_MOVE ||
                    Math.abs(e.clientY - tap.y) > TAP_MOVE;
        var quick = performance.now() - tap.t < TAP_MS;
        if (!moved && quick) {
          inp.value = tap.v;
          val.textContent = fmt(key, parseFloat(tap.v));
          onChange(key, parseFloat(tap.v), false);
          anim.toggle(key);
        }
        tap = null;
      });
      inp.addEventListener('pointercancel', function () { tap = null; });
      animBtn.addEventListener('click', function () { anim.toggle(key); });
    }

    // a csuszka es a kapcsolo egy sorban
    var row = el('div', 'ctl-row');
    row.appendChild(inp);
    if (anim) row.appendChild(animBtn);
    wrap.appendChild(row);
    if (d.hint) wrap.appendChild(el('div', 'ctl-hint', d.hint));

    function markAnim() {
      var on = anim.active(key);
      wrap.classList.toggle('anim', on);
      animBtn.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
      animBtn.title = on ? 'mozgatás leállítása' : 'automatikus mozgatás';
    }

    wrap._sync = function (p) {
      inp.value = p[key];
      val.textContent = fmt(key, p[key]);
      if (anim) markAnim();
    };
    if (anim) markAnim();
    return wrap;
  }

  function optionCtl(key, d, P, onChange) {
    var wrap = el('div', 'ctl');
    var head = el('div', 'ctl-head');
    head.appendChild(el('span', 'ctl-name', d.label));
    wrap.appendChild(head);

    var segs = el('div', 'segs');
    var btns = [];
    d.options.forEach(function (o) {
      var b = el('button', 'seg', o[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(P[key] === o[0]));
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        onChange(key, o[0], false);
      });
      btns.push(b);
      segs.appendChild(b);
    });
    wrap.appendChild(segs);
    if (d.hint) wrap.appendChild(el('div', 'ctl-hint', d.hint));
    wrap._sync = function (p) {
      btns.forEach(function (b, i) { b.setAttribute('aria-pressed', String(d.options[i][0] === p[key])); });
    };
    return wrap;
  }

  function shapeCtl(key, d, P, onChange) {
    var list = Geometry.SHAPES;
    var wrap = el('div');
    var car = el('div', 'carousel');
    var items = [];

    list.forEach(function (nm, i) {
      var b = el('button', 'car-item');
      b.type = 'button';
      var g = el('div', 'glyph', Render.shapeIcon(nm, 88, '#e8e8e6'));
      var cap = el('div', 'cap', Params.SHAPE_LABELS[nm] || nm);
      var col = el('div');
      col.style.display = 'grid';
      col.style.justifyItems = 'center';
      col.appendChild(g); col.appendChild(cap);
      b.appendChild(col);
      b.setAttribute('aria-selected', String(P[key] === nm));
      b.addEventListener('click', function () { center(i, true); });
      items.push(b);
      car.appendChild(b);
    });
    wrap.appendChild(car);

    var rail = el('div', 'car-rail', '<i></i>');
    var bar = rail.firstChild;
    wrap.appendChild(rail);

    var quiet = false, raf = 0;

    function mark(idx) {
      items.forEach(function (b, i) { b.setAttribute('aria-selected', String(i === idx)); });
      var w = 100 / list.length;
      bar.style.width = w + '%';
      bar.style.transform = 'translateX(' + (idx * 100) + '%)';
    }

    function nearest() {
      var mid = car.scrollLeft + car.clientWidth / 2;
      var best = 0, bd = Infinity;
      for (var i = 0; i < items.length; i++) {
        var c = items[i].offsetLeft + items[i].offsetWidth / 2;
        var dd = Math.abs(c - mid);
        if (dd < bd) { bd = dd; best = i; }
      }
      return best;
    }

    function center(i, emit) {
      var it = items[i];
      quiet = true;
      car.scrollTo({ left: it.offsetLeft + it.offsetWidth / 2 - car.clientWidth / 2, behavior: 'smooth' });
      mark(i);
      if (emit) onChange(key, list[i], false);
      setTimeout(function () { quiet = false; }, 420);
    }

    car.addEventListener('scroll', function () {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        var i = nearest();
        mark(i);
        if (!quiet && list[i] !== wrap._cur) { wrap._cur = list[i]; onChange(key, list[i], true); }
      });
    }, { passive: true });

    wrap._cur = P[key];
    wrap._afterMount = function () {
      var pad = Math.max(0, car.clientWidth / 2 - items[0].offsetWidth / 2);
      car.style.paddingLeft = pad + 'px';
      car.style.paddingRight = pad + 'px';
      var i = Math.max(0, list.indexOf(P[key]));
      quiet = true;
      car.scrollLeft = items[i].offsetLeft + items[i].offsetWidth / 2 - car.clientWidth / 2;
      mark(i);
      setTimeout(function () { quiet = false; }, 60);
    };
    wrap._sync = function (p) {
      var i = Math.max(0, list.indexOf(p[key]));
      wrap._cur = p[key];
      center(i, false);
    };
    return wrap;
  }

  function colorCtl(key, d, P, onChange) {
    var wrap = el('div', 'ctl');
    var row = el('div', 'color-row');
    var dot = el('div', 'color-dot');
    dot.style.background = P[key];
    var inp = document.createElement('input');
    inp.type = 'color';
    inp.value = P[key];
    dot.appendChild(inp);
    var meta = el('div', 'color-meta', '<b>' + d.label + '</b><small>' + P[key] + '</small>');
    inp.addEventListener('input', function () {
      dot.style.background = inp.value;
      meta.querySelector('small').textContent = inp.value;
      onChange(key, inp.value, true);
    });
    row.appendChild(dot); row.appendChild(meta);
    wrap.appendChild(row);
    wrap._sync = function (p) {
      inp.value = p[key];
      dot.style.background = p[key];
      meta.querySelector('small').textContent = p[key];
    };
    return wrap;
  }

  function seedCtl(key, d, P, onChange) {
    var wrap = el('div', 'ctl');
    var head = el('div', 'ctl-head');
    head.appendChild(el('span', 'ctl-name', d.label));
    wrap.appendChild(head);
    var row = el('div', 'seed-row');
    var v = el('div', 'seed-val', String(P[key]));
    var b = el('button', 'btn', 'új');
    b.type = 'button';
    b.style.flex = '0 0 96px';
    b.addEventListener('click', function () {
      var n = Math.floor(Math.random() * 99999);
      v.textContent = n;
      onChange(key, n, false);
    });
    row.appendChild(v); row.appendChild(b);
    wrap.appendChild(row);
    wrap._sync = function (p) { v.textContent = String(p[key]); };
    return wrap;
  }

  /* --------------------------------------------------------------- csempe */
  function tileInner(catId, P) {
    switch (catId) {
      case 'geometry':
        return '<div>' + Render.shapeIcon(P.shape, 46, '#e8e8e6') + '</div>' +
               '<div class="tile-sub">' + (Params.SHAPE_LABELS[P.shape] || P.shape) + '</div>';
      case 'colour':
        return '<div class="swatch-pair">' +
               '<i class="swatch" style="background:' + P.bg + '"></i>' +
               '<i class="swatch" style="background:' + P.fg + '"></i></div>';
      case 'twist':
        return '<span class="tile-val">' + Number(P.twist).toFixed(2) + '</span>' +
               '<div class="tile-sub">fordulat</div>';
      case 'lattice':
        return '<span class="tile-val">' + P.strands + '×' + P.steps + '</span>' +
               '<div class="tile-sub">' + optLabel('mode', P.mode) + '</div>';
      case 'symmetry':
        return '<span class="tile-val">' + P.chaos + '%</span>' +
               '<div class="tile-sub">ism. ' + P.symOrder + '</div>';
      case 'radius':
        return '<span class="tile-val">' + Math.round(P.rInner) + '–' + Math.round(P.rOuter) + '</span>' +
               '<div class="tile-sub">belső–külső</div>';
      case 'ramp':
        return '<span class="tile-val" style="font-size:16px">' + optLabel('rampMode', P.rampMode) + '</span>' +
               '<div class="tile-sub">' + P.rampAmount + '%</div>';
      case 'warp':
        return '<span class="tile-val">' + Math.round(P.warp * 100) + '%</span>' +
               '<div class="tile-sub">domború</div>';
      case 'petal':
        return '<span class="tile-val">' + P.lobes + '</span>' +
               '<div class="tile-sub">csúcs</div>';
      case 'rotate':
        return '<span class="tile-val" style="font-size:16px">' + optLabel('orient', P.orient) + '</span>' +
               '<div class="tile-sub">' + P.spin + '°</div>';
      default:
        return '';
    }
  }

  function makeTile(cat, P, onTap) {
    var b = el('button', 'tile');
    b.type = 'button';
    b.dataset.cat = cat.id;
    b.innerHTML = '<div class="tile-label">' + cat.label + '</div><div class="tile-box">' +
                  tileInner(cat.id, P) + '</div>';
    b.addEventListener('click', function () { onTap(cat.id); });
    return b;
  }

  /* isAnim(catId) -> fut-e animacio abban a kategoriaban */
  function refreshTiles(root, P, isAnim) {
    var nodes = root.querySelectorAll('.tile');
    for (var i = 0; i < nodes.length; i++) {
      var cat = nodes[i].dataset.cat;
      nodes[i].querySelector('.tile-box').innerHTML = tileInner(cat, P);
      if (isAnim) nodes[i].classList.toggle('anim', !!isAnim(cat));
    }
  }

  /* ------------------------------------------------------- bottom sheet */
  /* A lap magassaga valtozik (nem a transzlacio). Huzas kozben barhol
     megallhat: ahol elengedik, ott marad — igy egeszen melyre lecsusztathato,
     hogy szinte csak a rajz lassodjon. Csak a legalso savban zar be. */
  var CLOSE_AT = 84;                      // ez alatt bezarul

  function initSheet(sheet, opts) {
    var grabber = sheet.querySelector('#grabber');
    var startY = 0, startH = 0, dragging = false, moved = false;
    var lastY = 0, lastT = 0, vel = 0;

    function maxH() { return window.innerHeight * 0.78; }

    function down(e) {
      dragging = true; moved = false;
      startY = lastY = e.clientY;
      lastT = performance.now();
      vel = 0;
      startH = sheet.offsetHeight;
      sheet.classList.add('dragging');
      if (grabber.setPointerCapture) grabber.setPointerCapture(e.pointerId);
    }
    function move(e) {
      if (!dragging) return;
      var dy = e.clientY - startY;
      if (Math.abs(dy) > 3) moved = true;
      var now = performance.now();
      if (now - lastT > 8) { vel = (e.clientY - lastY) / (now - lastT); lastY = e.clientY; lastT = now; }
      var h = startH - dy;
      if (h < 0) h = 0;
      var hi = maxH();
      if (h > hi) h = hi + Math.pow(h - hi, 0.6);
      sheet.style.height = h + 'px';
      opts.onDrag(h);
      e.preventDefault();
    }
    function up() {
      if (!dragging) return;
      dragging = false;
      sheet.classList.remove('dragging');
      var h = sheet.offsetHeight;
      sheet.style.height = '';
      if (!moved) { opts.onTapGrabber(); return; }
      if (h < CLOSE_AT || vel > 1.1) opts.setState('closed');
      else opts.setHeight(Math.min(h, maxH()));
    }

    grabber.addEventListener('pointerdown', down);
    grabber.addEventListener('pointermove', move);
    grabber.addEventListener('pointerup', up);
    grabber.addEventListener('pointercancel', up);
  }

  global.UI = {
    el: el,
    fmt: fmt,
    optLabel: optLabel,
    buildControl: buildControl,
    makeTile: makeTile,
    refreshTiles: refreshTiles,
    tileInner: tileInner,
    initSheet: initSheet
  };
})(window);
