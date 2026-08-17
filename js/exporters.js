/* exporters.js — SVG / PDF / PNG kiiras ugyanabbol a path-halmazbol.
   A PDF-et sajat kezuleg allitjuk elo, kulso konyvtar nelkul. */
(function (global) {
  'use strict';

  var ART = 1000;

  function hexToRgb(hex) {
    var h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) n = 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function pdfColor(hex) {
    var c = hexToRgb(hex);
    return (c[0] / 255).toFixed(4) + ' ' + (c[1] / 255).toFixed(4) + ' ' + (c[2] / 255).toFixed(4);
  }

  function luminance(hex) {
    var c = hexToRgb(hex);
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  }

  /* ---------------------------------------------------------------- SVG */
  function toSVG(paths, opts) {
    var size = opts.size || ART;
    var d = global.Render.allToD(paths);
    var s = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size +
      '" viewBox="0 0 ' + ART + ' ' + ART + '">\n';
    if (!opts.transparent) {
      s += '  <rect width="' + ART + '" height="' + ART + '" fill="' + opts.bg + '"/>\n';
    }
    s += '  <path fill="' + opts.fg + '" fill-rule="nonzero" d="' + d + '"/>\n</svg>\n';
    return s;
  }

  /* ---------------------------------------------------------------- PDF */
  function pathToPDF(path, out) {
    for (var i = 0; i < path.length; i++) {
      var s = path[i], n = global.Render.num;
      switch (s[0]) {
        case 'M': out.push(n(s[1]) + ' ' + n(s[2]) + ' m'); break;
        case 'L': out.push(n(s[1]) + ' ' + n(s[2]) + ' l'); break;
        case 'C': out.push(n(s[1]) + ' ' + n(s[2]) + ' ' + n(s[3]) + ' ' + n(s[4]) + ' ' +
                           n(s[5]) + ' ' + n(s[6]) + ' c'); break;
        case 'Z': out.push('h'); break;
      }
    }
  }

  function toPDF(paths, opts) {
    var pt = opts.size || 512;              // MediaBox oldalhossz pontban
    var k = pt / ART;

    var cs = [];
    if (!opts.transparent) {
      cs.push(pdfColor(opts.bg) + ' rg');
      cs.push('0 0 ' + pt + ' ' + pt + ' re f');
    }
    // artboard -> PDF: skalazas + y tukrozes (a PDF origoja bal alul van)
    cs.push('q ' + k.toFixed(6) + ' 0 0 ' + (-k).toFixed(6) + ' 0 ' + pt + ' cm');
    cs.push(pdfColor(opts.fg) + ' rg');
    for (var i = 0; i < paths.length; i++) pathToPDF(paths[i], cs);
    cs.push('f');
    cs.push('Q');
    var content = cs.join('\n') + '\n';

    var objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pt + ' ' + pt +
        '] /Contents 4 0 R /Resources << /ProcSet [/PDF] >> >>',
      '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream'
    ];

    var head = '%PDF-1.4\n%âãÏÓ\n';
    var body = '';
    var offsets = [];
    var pos = head.length;
    for (var j = 0; j < objs.length; j++) {
      offsets.push(pos);
      var chunk = (j + 1) + ' 0 obj\n' + objs[j] + '\nendobj\n';
      body += chunk;
      pos += chunk.length;
    }

    var xrefPos = pos;
    var xref = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \r\n';
    for (var m = 0; m < offsets.length; m++) {
      xref += pad10(offsets[m]) + ' 00000 n \r\n';
    }
    var trailer = 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\n' +
                  'startxref\n' + xrefPos + '\n%%EOF\n';

    return latin1Bytes(head + body + xref + trailer);
  }

  function pad10(n) {
    var s = String(n);
    while (s.length < 10) s = '0' + s;
    return s;
  }

  function latin1Bytes(str) {
    var b = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) b[i] = str.charCodeAt(i) & 0xff;
    return b;
  }

  /* ---------------------------------------------------------------- PNG */
  function toPNG(paths, opts) {
    return new Promise(function (resolve) {
      var size = opts.size || 2048;
      var c = document.createElement('canvas');
      c.width = size; c.height = size;
      var ctx = c.getContext('2d');
      if (opts.transparent) ctx.clearRect(0, 0, size, size);
      global.Render.drawCanvas(ctx, paths, {
        width: size, height: size, dpr: 1,
        bg: opts.transparent ? 'rgba(0,0,0,0)' : opts.bg,
        fg: opts.fg, fit: 1
      });
      c.toBlob(function (blob) { resolve(blob); }, 'image/png');
    });
  }

  /* ------------------------------------------------------------ letoltes */
  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 4000);
  }

  /* iOS-en a letoltes gyakran nem indul el — ott a megosztas-lap a jaratos ut. */
  function canShareFiles() {
    return !!(navigator.canShare && navigator.share);
  }

  function shareFile(blob, filename, mime) {
    var file = new File([blob], filename, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: filename });
    }
    return Promise.reject(new Error('share-unsupported'));
  }

  global.Exporters = {
    toSVG: toSVG,
    toPDF: toPDF,
    toPNG: toPNG,
    download: download,
    shareFile: shareFile,
    canShareFiles: canShareFiles,
    luminance: luminance,
    hexToRgb: hexToRgb
  };
})(window);
