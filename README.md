# spiral — logo builder

Telefonra optimalizált generátor spirális, organikus mintákhoz. A képernyő
közepén mindig a forma van; minden paraméter egy alulról felhúzható lapon
(bottom sheet) érhető el, egyszerre egy kategória, hogy azonnal látszódjon,
mit változtat.

Export: **SVG**, **PDF** (vektoros, külső könyvtár nélkül írva) és **PNG**.

---

## Indítás

```bash
node tools/devserver.mjs 5173
```

Aztán `http://localhost:5173`. Telefonról ugyanezen a wifin a gép IP-címével
(`http://192.168.x.x:5173`).

Egyetlen önálló fájl (e-mailben átküldhető, `file://`-ból is fut):

```bash
node tools/build.mjs
```

Ez `dist/spiral.html`-t készít, kb. 75 KB, nulla külső függőséggel.

Telefonon a böngésző menüjéből *"Hozzáadás a kezdőképernyőhöz"* — teljes
képernyős appként fut (manifest + service worker a nem-bundle verzióban).

---

## A geometriai modell

Minden minta ugyanabból a leképezésből származik: egy **poláris rács**, amit
a `place(szál-index, lépés-index) → (sugár, szög)` függvény ír le
(`js/geometry.js`). Ez tört indexre is értelmes, ezért az `arc` alakzat a saját
cellasarkait ugyanezen a leképezésen keresztül kapja meg — így pontosan követi
a csavart rácsot, a torzítással és a szirom-modulációval együtt.

| kategória | paraméter | mit csinál |
|---|---|---|
| **forma** | alakzat | 10 alapforma: kör, négyzet, rombusz, háromszög, hatszög, rúd, ék, szirom, gyűrű, ív |
| | méret | elemméret a cellához képest (100% = kitölti) |
| | nyújtás | sugárirányú nyújtás — 1 fölött küllő, alatta lapos korong |
| **csavarás** | csavarás | hány fordulatot csavarodik a rács a belső és külső határ között |
| | térköz | a gyűrűk sűrűsödése kifelé (<1) vagy befelé (>1) |
| **rács** | elrendezés | spirál (csavart szálak) · gyűrűk (koncentrikus) · arany (aranymetszés-szög, Fermat-spirál) |
| | szálak | spirálszálak száma |
| | sűrűség | elemek száma szálanként |
| **szimmetria** | káosz | pozíció-, méret- és szögszórás egyetlen csúszkán |
| | ismétlődés | a véletlen minta ennyiszer ismétlődik körbe — így a rendetlenség szimmetrikus marad |
| | mag | a véletlen mag, hogy egy kedvenc újra előálljon |
| **színek** | háttér / minta | két szín + 10 paletta + csere |
| **sugár** | belső / külső | a gyűrű belső lyuka és külső átmérője |
| **méretgörbe** | görbe | méretgörbe a sugár mentén: egyenes, növekvő, csökkenő, harang, völgy, hullám |
| | mérték | a görbe erőssége |
| **domborítás** | domborítás | gömbre vetítés — a 3. referencia domború hatása |
| | követés | az elemek mérete mennyire követi a torzítást |
| **szirmok** | csúcsok / mélység / fázis | n-szeres hullám a határokon: szirmos sziluett |
| **forgatás** | igazítás | érintő · sugár · fix · sodródó |
| | elforgatás / sodrás | fix elforgatás, illetve progresszív csavarodás a sugár mentén |

A rendszer megőrzi a felbontásfüggetlenséget: a geometria egy 1000×1000-es
artboardon készül, a canvas-előnézet, az SVG és a PDF ugyanazt a path-halmazt
kapja meg — az export ezért pixelre egyezik azzal, amit a képernyőn látsz.

---

## Fájlok

```
index.html            a váz
css/app.css           mobil-first UI
js/geometry.js        a generátor mag (rácsleképezés, alakzatok, torzítás)
js/params.js          paraméter-séma, kategóriák, paletták, 11 preset
js/render.js          canvas rajzolás + path → SVG "d"
js/exporters.js       SVG / PDF / PNG író, letöltés és megosztás
js/ui.js              kontrollok, csempék, bottom sheet gesztusok
js/app.js             állapot, undo, shuffle, export
tools/devserver.mjs   fejlesztői szerver
tools/build.mjs       single-file bundle
```

## Teljesítmény

Az elemszám 6000-nél korlátozva van. A geometria csak akkor generálódik újra,
ha nem-szín paraméter változott (a színváltás így ingyen van), és a rajzolás
`requestAnimationFrame`-re van összevonva — csúszka húzása közben is sima
marad telefonon.
