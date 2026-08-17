/* geometry.js — parametrikus spiral lattice generator.
   Egyetlen forras minden kimenethez: vilagkoordinatas path-ok,
   amiket a canvas, az SVG es a PDF renderer egyarant hasznal.

   Artboard: 1000 x 1000, kozeppont (500,500), max sugar 470. */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  var ART = 1000;
  var CX = ART / 2;
  var CY = ART / 2;
  var RMAX = 470;
  var GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.507 fok

  /* ------------------------------------------------------------------ *
   * determinisztikus zaj — ugyanaz a seed mindig ugyanazt a mintat adja
   * ------------------------------------------------------------------ */
  function rnd(seed, a, b) {
    var h = (seed | 0) ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function srnd(seed, a, b) { return rnd(seed, a, b) * 2 - 1; } // -1..1

  /* ------------------------------------------------------------------ *
   * lokalis alakzatok — x tengely = sugariranyu, y = erintoiranyu
   * (w,h) = fel-meretek. Visszateres: path parancsok tombje.
   * ------------------------------------------------------------------ */
  var K = 0.5522847498;

  var SHAPES = ['circle', 'square', 'diamond', 'triangle', 'hexagon',
                'capsule', 'chevron', 'petal', 'ring', 'arc'];

  function shapeLocal(name, w, h) {
    switch (name) {
      case 'square':
        return [['M', -w, -h], ['L', w, -h], ['L', w, h], ['L', -w, h], ['Z']];

      case 'diamond':
        return [['M', 0, -h], ['L', w, 0], ['L', 0, h], ['L', -w, 0], ['Z']];

      case 'triangle': // csucs kifele mutat
        return [['M', w, 0], ['L', -w, h], ['L', -w, -h], ['Z']];

      case 'hexagon': {
        var p = [];
        for (var i = 0; i < 6; i++) {
          var a = i * TAU / 6;
          p.push([i === 0 ? 'M' : 'L', Math.cos(a) * w, Math.sin(a) * h]);
        }
        p.push(['Z']);
        return p;
      }

      case 'capsule': { // lekerekitett vegu rud — vonalas hatas
        var t = h;                     // vastagsag fele
        var e = Math.min(h, w);        // a lekerekites sugara
        return [
          ['M', -w + e, -t],
          ['L', w - e, -t],
          ['C', w - e + e * K, -t, w, -t * K, w, 0],
          ['C', w, t * K, w - e + e * K, t, w - e, t],
          ['L', -w + e, t],
          ['C', -w + e - e * K, t, -w, t * K, -w, 0],
          ['C', -w, -t * K, -w + e - e * K, -t, -w + e, -t],
          ['Z']
        ];
      }

      case 'chevron': {
        // V alak allando vastagsaggal: a belso kontur a kulso x-iranyu
        // eltolasa, mert egy egyenes d-vel valo x-eltolasa d*sin(dolesszog)
        // meroleges tavolsagot ad — igy a szar vegig egyenletes marad.
        var v = h * 0.5;                               // kivant vastagsag
        var len = Math.sqrt(4 * w * w + h * h);
        var off = v * len / Math.max(h, 1e-6);         // szukseges x-eltolas
        // Nagyon lapos V-nel ez az eltolas elnyelne az egesz alakot; ilyenkor
        // inkabb vekonyabb szar szuletik, de a V felismerheto marad.
        if (off > w * 0.45) off = w * 0.45;
        var e = off / (2 * w);                         // veg levagasa
        return [
          ['M', w, -h], ['L', -w, 0], ['L', w, h],
          ['L', w, h * (1 - e)], ['L', -w + off, 0], ['L', w, -h * (1 - e)],
          ['Z']
        ];
      }

      case 'petal': { // csepp: hegyes csucs kifele, kerek veg befele
        return [
          ['M', w, 0],
          ['C', w * 0.22, h * 0.72, -w * 0.18, h, -w * 0.55, h * 0.66],
          ['C', -w, h * 0.32, -w, -h * 0.32, -w * 0.55, -h * 0.66],
          ['C', -w * 0.18, -h, w * 0.22, -h * 0.72, w, 0],
          ['Z']
        ];
      }

      case 'ring': { // lyukas gyuru — belso kor forditott iranyban (nonzero)
        var iw = w * 0.52, ih = h * 0.52;
        return [
          ['M', w, 0],
          ['C', w, h * K, w * K, h, 0, h],
          ['C', -w * K, h, -w, h * K, -w, 0],
          ['C', -w, -h * K, -w * K, -h, 0, -h],
          ['C', w * K, -h, w, -h * K, w, 0],
          ['Z'],
          ['M', iw, 0],
          ['C', iw, -ih * K, iw * K, -ih, 0, -ih],
          ['C', -iw * K, -ih, -iw, -ih * K, -iw, 0],
          ['C', -iw, ih * K, -iw * K, ih, 0, ih],
          ['C', iw * K, ih, iw, ih * K, iw, 0],
          ['Z']
        ];
      }

      case 'circle':
      default:
        return [
          ['M', w, 0],
          ['C', w, h * K, w * K, h, 0, h],
          ['C', -w * K, h, -w, h * K, -w, 0],
          ['C', -w, -h * K, -w * K, -h, 0, -h],
          ['C', w * K, -h, w, -h * K, w, 0],
          ['Z']
        ];
    }
  }

  /* affin transzformacio egy lokalis path-ra.
     m = [a,b,c,d,e,f]  ->  x' = a*x + c*y + e ; y' = b*x + d*y + f  */
  function applyMatrix(path, m) {
    var a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5];
    var out = [];
    for (var i = 0; i < path.length; i++) {
      var s = path[i], cmd = s[0];
      if (cmd === 'Z') { out.push(['Z']); continue; }
      var seg = [cmd];
      for (var j = 1; j < s.length; j += 2) {
        var x = s[j], y = s[j + 1];
        seg.push(a * x + c * y + e, b * x + d * y + f);
      }
      out.push(seg);
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * gomb / dom torzitas — a sik sugarat gombfeluletre vetiti
   * ------------------------------------------------------------------ */
  function makeWarp(w, Rmax) {
    if (w <= 0.001) {
      return { map: function (r) { return r; }, scales: function () { return [1, 1]; } };
    }
    var a = w * Math.PI / 2 * 0.985;
    var sa = Math.sin(a);
    function map(r) {
      var u = Math.min(r / Rmax, 1.4);
      return Rmax * Math.sin(u * a) / sa;
    }
    return {
      map: map,
      scales: function (r) {
        var u = Math.min(r / Rmax, 1.4);
        var sr = (a / sa) * Math.cos(u * a);
        var st = r > 1e-6 ? map(r) / r : (a / sa);
        return [Math.max(sr, 0.02), Math.max(st, 0.02)];
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * meret-rampa a sugar menten
   * ------------------------------------------------------------------ */
  function rampAt(mode, amount, t) {
    var a = amount;
    switch (mode) {
      case 'grow':   return 1 - a * (1 - t);
      case 'shrink': return 1 - a * t;
      case 'bell':   return 1 - a * Math.abs(2 * t - 1);
      case 'valley': return 1 - a * (1 - Math.abs(2 * t - 1));
      case 'wave':   return 1 - a * 0.5 * (1 - Math.cos(t * TAU * 2));
      case 'flat':
      default:       return 1;
    }
  }

  var RAMP_MODES = ['flat', 'grow', 'shrink', 'bell', 'valley', 'wave'];
  var ORIENTS = ['tangent', 'radial', 'fixed', 'spiral'];
  var MODES = ['spiral', 'rings', 'phyllo'];

  /* ------------------------------------------------------------------ *
   * FO GENERATOR
   * P = parameter objektum (lasd params.js)
   * visszateres: { paths: [ [cmd,...], ... ], count: n }
   * ------------------------------------------------------------------ */
  function generate(P) {
    var paths = [];
    var seed = P.seed | 0;

    var rIn = Math.min(P.rInner, P.rOuter) / 100 * RMAX;
    var rOut = Math.max(P.rInner, P.rOuter) / 100 * RMAX;
    if (rOut - rIn < 4) rOut = rIn + 4;

    var strands = Math.max(1, Math.round(P.strands));
    var steps = Math.max(1, Math.round(P.steps));
    var mode = P.mode;

    var warp = makeWarp(P.warp, RMAX);
    var warpSize = P.warpSize;
    var chaos = P.chaos / 100;
    var symOrder = Math.max(1, Math.round(P.symOrder));
    var lobes = Math.round(P.lobes);
    var pAmp = P.petalAmp / 100;
    var pPhase = P.petalPhase * Math.PI / 180;
    var spacing = P.spacing;
    var scale = P.scale / 100;
    var ratio = P.ratio;
    var spin = P.spin * Math.PI / 180;
    var spinRamp = P.spinRamp * Math.PI / 180;
    var twistTurns = P.twist;

    // a jitter-minta ismetlodesi periodusa -> forgasszimmetria
    var period = Math.max(1, Math.round(strands / symOrder));

    if (strands * steps > 6000) steps = Math.max(1, Math.floor(6000 / strands));
    var ringCount = steps;
    var isArc = P.shape === 'arc';
    var ramp = function (t) { return rampAt(P.rampMode, P.rampAmount / 100, t); };

    /* A racs folytonos lekepezese: (szal-index, lepes-index) -> polar (r, ang).
       Tortszamu indexre is ertelmes, ezert az "arc" cella a sajat sarkait
       ugyanezen a lekepezesen keresztul kapja meg — igy pontosan koveti a
       csavart racsot a szirom-modulacioval egyutt. */
    function place(sf, kf) {
      var t = ringCount > 1 ? kf / (ringCount - 1) : 0.5;
      var tc = t < 0 ? 0 : t;
      var ru = Math.pow(tc, spacing);
      // Egyetlen gyuru eseten kf=0 a sav kozepe, kf=±0.5 a ket hatara —
      // igy a cella (hk=0.5-nel) pontosan a teljes savot fedi le.
      var r = ringCount > 1
        ? rIn + (rOut - rIn) * ru
        : (rIn + rOut) / 2 + kf * (rOut - rIn);
      var ang = sf * TAU / strands +
        twistTurns * TAU * (mode === 'rings' ? kf / Math.max(ringCount, 1) : ru);
      if (lobes > 0 && pAmp !== 0) {
        var inner = 1 - (t < 0 ? 0 : (t > 1 ? 1 : t));
        r *= 1 + pAmp * Math.cos(lobes * ang + pPhase) * (0.35 + 0.65 * inner);
      }
      return { r: r < 0.5 ? 0.5 : r, ang: ang };
    }

    function xy(pt) {
      var rw = warp.map(pt.r);
      return [CX + Math.cos(pt.ang) * rw, CY + Math.sin(pt.ang) * rw];
    }

    /* Racscella zart poligonkent — elenkent tobb mintaval, hogy az ivelt
       hatarok es a torzitas is latszodjanak. */
    function gridCell(s0, k0, hs, hk) {
      var p = [], N = 4, i, u, c;
      for (i = 0; i <= N; i++) {
        u = -hs + 2 * hs * i / N;
        c = xy(place(s0 + u, k0 - hk));
        p.push([i === 0 ? 'M' : 'L', c[0], c[1]]);
      }
      for (i = 1; i <= N; i++) {
        u = -hk + 2 * hk * i / N;
        c = xy(place(s0 + hs, k0 + u));
        p.push(['L', c[0], c[1]]);
      }
      for (i = 1; i <= N; i++) {
        u = hs - 2 * hs * i / N;
        c = xy(place(s0 + u, k0 + hk));
        p.push(['L', c[0], c[1]]);
      }
      for (i = 1; i < N; i++) {
        u = hk - 2 * hk * i / N;
        c = xy(place(s0 - hs, k0 + u));
        p.push(['L', c[0], c[1]]);
      }
      p.push(['Z']);
      return p;
    }

    /* Egy elem kiirasa affin transzformacioval (minden nem-arc alakzat). */
    function emit(r, ang, t, cellR, cellT, js, ja) {
      var sc = warp.scales(r);
      var sr = 1 + (sc[0] - 1) * warpSize;
      var st = 1 + (sc[1] - 1) * warpSize;
      var base = Math.min(cellR, cellT);
      var f = 0.5 * scale * ramp(t) * js;
      var w = f * base * ratio;
      var h = f * base;
      if (w <= 0.15 || h <= 0.15) return;

      var local;
      switch (P.orient) {
        case 'radial':  local = 0; break;
        case 'fixed':   local = -ang; break;
        case 'spiral':  local = spinRamp * t; break;
        default:        local = Math.PI / 2; break;
      }
      local += spin + ja;

      var rw = warp.map(r);
      var px = CX + Math.cos(ang) * rw;
      var py = CY + Math.sin(ang) * rw;

      // translate(px,py) · rotate(ang) · scale(sr,st) · rotate(local)
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var cl = Math.cos(local), sl = Math.sin(local);
      paths.push(applyMatrix(shapeLocal(P.shape, w, h), [
        ca * sr * cl - sa * st * sl,
        sa * sr * cl + ca * st * sl,
        -ca * sr * sl - sa * st * cl,
        -sa * sr * sl + ca * st * cl,
        px, py
      ]));
    }

    if (mode === 'phyllo') {
      var n = Math.max(2, strands * steps);
      var div = GOLDEN * (1 + twistTurns * 0.02);
      var area = Math.PI * Math.abs(rOut * rOut - rIn * rIn);
      var cell = Math.sqrt(area / n);
      var symN = Math.max(1, Math.round(n / symOrder));
      for (var i = 0; i < n; i++) {
        var tt = i / (n - 1);
        var key = i % symN;
        var jr = 0, jt = 0, js = 1, ja = 0;
        if (chaos > 0) {
          jr = srnd(seed, key, 11) * chaos * cell * 0.55;
          jt = srnd(seed, key, 23) * chaos * cell * 0.55;
          js = 1 + srnd(seed, key, 37) * chaos * 0.85;
          ja = srnd(seed, key, 53) * chaos * Math.PI;
          if (js < 0.05) continue;
        }
        var rp = rIn + (rOut - rIn) * Math.pow(tt, 0.5 * spacing) + jr;
        if (rp < 1) rp = 1;
        var ap = i * div + jt / rp;
        if (lobes > 0 && pAmp !== 0) {
          rp *= 1 + pAmp * Math.cos(lobes * ap + pPhase) * (0.35 + 0.65 * (1 - tt));
        }
        emit(rp, ap, tt, cell, cell, js, ja);
      }
      return { paths: paths, count: paths.length };
    }

    for (var s = 0; s < strands; s++) {
      for (var k = 0; k < ringCount; k++) {
        var t = ringCount > 1 ? k / (ringCount - 1) : 0.5;
        var ds = 0, dk = 0, jsz = 1, jang = 0;
        if (chaos > 0) {
          var kk = (s % period) * 7919 + k;
          ds = srnd(seed, kk, 23) * chaos * 0.55;
          dk = srnd(seed, kk, 11) * chaos * 0.55;
          jsz = 1 + srnd(seed, kk, 37) * chaos * 0.85;
          jang = srnd(seed, kk, 53) * chaos * Math.PI;
          if (jsz < 0.05) continue;
        }
        var pt = place(s + ds, k + dk);
        var cT = TAU * Math.max(pt.r, 1) / strands;
        var cR = ringCount > 1 ? (rOut - rIn) / (ringCount - 1) : (rOut - rIn);

        if (isArc) {
          var g = 0.5 * scale * ramp(t) * jsz;
          if (g <= 0.005) continue;
          paths.push(gridCell(s + ds, k + dk, g, g * ratio));
        } else {
          emit(pt.r, pt.ang, t, cR, cT, jsz, jang);
        }
      }
    }

    return { paths: paths, count: paths.length };
  }

  global.Geometry = {
    generate: generate,
    shapeLocal: shapeLocal,
    applyMatrix: applyMatrix,
    SHAPES: SHAPES,
    RAMP_MODES: RAMP_MODES,
    ORIENTS: ORIENTS,
    MODES: MODES,
    ART: ART,
    CX: CX, CY: CY, RMAX: RMAX
  };
})(window);
