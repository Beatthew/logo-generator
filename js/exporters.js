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
    var g0 = '', g1 = '';
    if (opts.turn) {
      g0 = '  <g transform="rotate(' + global.Render.num(opts.turn) + ' ' +
           (ART / 2) + ' ' + (ART / 2) + ')">\n';
      g1 = '  </g>\n';
    }
    s += g0 + '  <path fill="' + opts.fg + '" fill-rule="nonzero" d="' + d + '"/>\n' +
         g1 + '</svg>\n';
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
    if (opts.turn) {
      // az artboard kozeppontja koruli elfordulas; a fenti tukrozes miatt
      // ugyanaz a szog ugyanazt az iranyt adja, mint a vasznon
      var a = opts.turn * Math.PI / 180;
      var co = Math.cos(a).toFixed(6), si = Math.sin(a).toFixed(6);
      cs.push('1 0 0 1 ' + (ART / 2) + ' ' + (ART / 2) + ' cm');
      cs.push(co + ' ' + si + ' ' + (-Math.sin(a)).toFixed(6) + ' ' + co + ' 0 0 cm');
      cs.push('1 0 0 1 ' + (-ART / 2) + ' ' + (-ART / 2) + ' cm');
    }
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

  /* Tud-e a bongeszo EZT a fajlt megosztani? A puszta navigator.share letezese
     nem eleg — a canShare-t a konkret fajlra kell kerdezni. */
  function canShareFile(blob, filename, mime) {
    if (!navigator.canShare || !navigator.share || typeof File !== 'function') return false;
    try {
      return navigator.canShare({ files: [new File([blob], filename, { type: mime })] });
    } catch (e) {
      return false;
    }
  }

  function shareFile(blob, filename, mime) {
    var file = new File([blob], filename, { type: mime });
    return navigator.share({ files: [file], title: filename });
  }

  function pickerTypes(mime, ext) {
    var accept = {};
    accept[mime] = ['.' + ext];
    return [{ description: ext.toUpperCase() + ' fájl', accept: accept }];
  }

  /* Egysegesitett mentes, harom szinten:
       1. showSaveFilePicker — a rendszer "Mentés másként" ablaka, a felhasznalo
          maga valaszt mappat (asztali Chrome / Edge)
       2. navigator.share fajllal — mobilon innen megy a "Mentés a Fájlokba"
       3. <a download> — a bongeszo Letoltesek mappaja

     `source` lehet kesz Blob vagy Blob-ot ado Promise. A picker meg a kattintas
     gesztusa alatt nyilik meg, ezert a lassabb blob-keszites (PNG ~1 mp) utana
     is johet — igy nem vesz el a felhasznaloi gesztus. */
  function saveFile(source, filename, mime) {
    var ext = filename.split('.').pop();

    if (window.showSaveFilePicker) {
      return window.showSaveFilePicker({
        suggestedName: filename,
        types: pickerTypes(mime, ext)
      }).then(function (handle) {
        return Promise.resolve(source).then(function (blob) {
          return handle.createWritable().then(function (w) {
            return Promise.resolve(w.write(blob)).then(function () { return w.close(); });
          });
        }).then(function () { return { how: 'mentve', name: filename }; });
      }, function (e) {
        if (e && e.name === 'AbortError') return { how: 'megszakitva', name: filename };
        return viaShareOrDownload(source, filename, mime);   // pl. megtagadott engedely
      });
    }
    return viaShareOrDownload(source, filename, mime);
  }

  /* Beagyazott (in-app) bongeszo: Messenger, Facebook, Instagram, TikTok...
     Ezekben a fajlmentes tobbnyire egyik uton sem mukodik — sem a megosztas,
     sem a <a download> —, ezert kezi kiutat kell felajanlani. */
  function inAppBrowser() {
    var ua = navigator.userAgent || '';
    return /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|TikTok|Snapchat|Pinterest|Twitter/i.test(ua);
  }

  function finish(blob, filename) {
    if (inAppBrowser()) {
      // Itt a letoltes szinte biztosan nem indul el; a hivo majd felajanlja
      // a fajl megnyitasat, onnan a rendszer mar tud menteni.
      return { how: 'kezi', name: filename, url: URL.createObjectURL(blob) };
    }
    download(blob, filename);
    return { how: 'letoltve', name: filename };
  }

  function viaShareOrDownload(source, filename, mime) {
    return Promise.resolve(source).then(function (blob) {
      if (canShareFile(blob, filename, mime)) {
        var t0 = Date.now();
        return shareFile(blob, filename, mime).then(
          function () { return { how: 'megosztva', name: filename }; },
          function (e) {
            // Az azonnali AbortError nem felhasznaloi dontes — annyi ido alatt
            // senki nem zar be egy megosztas-lapot. A beagyazott bongeszok igy
            // utasitjak el a megosztast, ilyenkor megyunk tovabb.
            var instant = Date.now() - t0 < 600;
            if (e && e.name === 'AbortError' && !instant) {
              return { how: 'megszakitva', name: filename };
            }
            return finish(blob, filename);
          });
      }
      return finish(blob, filename);
    });
  }

  global.Exporters = {
    toSVG: toSVG,
    toPDF: toPDF,
    toPNG: toPNG,
    download: download,
    saveFile: saveFile,
    shareFile: shareFile,
    canShareFile: canShareFile,
    inAppBrowser: inAppBrowser,
    luminance: luminance,
    hexToRgb: hexToRgb
  };
})(window);
