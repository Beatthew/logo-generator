/* render.js — canvas rajzolas + path -> "d" string */
(function (global) {
  'use strict';

  var ART = 1000;

  function num(v) {
    // rovid, de eleg pontos szamformatum (2 tizedes)
    var r = Math.round(v * 100) / 100;
    return r === (r | 0) ? String(r | 0) : String(r);
  }

  /* Path parancsok -> SVG "d" reszlet */
  function pathToD(path) {
    var out = [];
    for (var i = 0; i < path.length; i++) {
      var s = path[i];
      if (s[0] === 'Z') { out.push('Z'); continue; }
      var seg = s[0];
      for (var j = 1; j < s.length; j++) seg += (j > 1 ? ' ' : '') + num(s[j]);
      out.push(seg);
    }
    return out.join('');
  }

  function allToD(paths) {
    var out = '';
    for (var i = 0; i < paths.length; i++) out += pathToD(paths[i]);
    return out;
  }

  /* Canvas rajzolas. A canvas mar be van allitva (dpr), a fn a
     megadott negyzetes teruletre skalazza az 1000x1000 artboardot. */
  function drawCanvas(ctx, paths, opts) {
    var W = opts.width, H = opts.height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(opts.dpr, opts.dpr);
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, W, H);

    var side = Math.min(W, H) * (opts.fit || 1);
    var k = side / ART;
    ctx.translate((W - side) / 2, (H - side) / 2 + (opts.offsetY || 0));
    ctx.scale(k, k);
    // A teljes abra elfordulasa rajzolasi transzformacio, nem geometria —
    // igy a porgetes nem generalja ujra a path-okat minden kepkockan.
    if (opts.turn) {
      ctx.translate(ART / 2, ART / 2);
      ctx.rotate(opts.turn * Math.PI / 180);
      ctx.translate(-ART / 2, -ART / 2);
    }

    ctx.fillStyle = opts.fg;
    ctx.beginPath();
    for (var i = 0; i < paths.length; i++) {
      var p = paths[i];
      for (var j = 0; j < p.length; j++) {
        var s = p[j];
        switch (s[0]) {
          case 'M': ctx.moveTo(s[1], s[2]); break;
          case 'L': ctx.lineTo(s[1], s[2]); break;
          case 'C': ctx.bezierCurveTo(s[1], s[2], s[3], s[4], s[5], s[6]); break;
          case 'Z': ctx.closePath(); break;
        }
      }
    }
    ctx.fill('nonzero');
    ctx.restore();
  }

  /* Kis elonezeti ikon egy alakzathoz (a shape-picker hasznalja) */
  function shapeIcon(name, size, color) {
    var half = size * 0.36;
    var path;
    if (name === 'arc') {
      // az "arc" nem lokalis alakzat: kezi minta-cella
      var r = size * 0.42, cx = size / 2, cy = size / 2, dth = 0.62, dr = size * 0.16;
      var p = [], i, a;
      for (i = 0; i <= 8; i++) {
        a = -Math.PI / 2 - dth + 2 * dth * (i / 8);
        p.push([i === 0 ? 'M' : 'L', cx + Math.cos(a) * (r + dr), cy + Math.sin(a) * (r + dr)]);
      }
      for (i = 8; i >= 0; i--) {
        a = -Math.PI / 2 - dth + 2 * dth * (i / 8);
        p.push(['L', cx + Math.cos(a) * (r - dr), cy + Math.sin(a) * (r - dr)]);
      }
      p.push(['Z']);
      path = p;
    } else {
      path = global.Geometry.applyMatrix(
        global.Geometry.shapeLocal(name, half, half),
        [0, 1, -1, 0, size / 2, size / 2] // 90 fokos forgatas: fuggolegesen all
      );
    }
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size +
           '" xmlns="http://www.w3.org/2000/svg"><path d="' + pathToD(path) +
           '" fill="' + color + '"/></svg>';
  }

  global.Render = {
    pathToD: pathToD,
    allToD: allToD,
    drawCanvas: drawCanvas,
    shapeIcon: shapeIcon,
    num: num,
    ART: ART
  };
})(window);
