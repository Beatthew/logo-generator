/* params.js — parameter sema, kategoriak, palettak, presetek */
(function (global) {
  'use strict';

  /* Minden parameter definicioja.
     type: 'range' | 'option' | 'shape' | 'color' | 'seed' */
  var DEFS = {
    /* --- rács --- */
    mode:      { type: 'option', label: 'elrendezés', def: 'spiral',
                 options: [['spiral', 'spirál'], ['rings', 'gyűrűk'], ['phyllo', 'arany']],
                 hint: 'spirál: csavart szálak · gyűrűk: koncentrikus sorok · arany: aranymetszés-szög' },
    strands:   { type: 'range', label: 'szálak', def: 24, min: 1, max: 96, step: 1,
                 hint: 'a spirálszálak száma' },
    steps:     { type: 'range', label: 'sűrűség', def: 9, min: 1, max: 40, step: 1,
                 hint: 'elemek száma szálanként' },

    /* --- forma --- */
    shape:     { type: 'shape', label: 'alakzat', def: 'circle' },
    scale:     { type: 'range', label: 'méret', def: 62, min: 4, max: 220, step: 1, unit: '%' },
    ratio:     { type: 'range', label: 'nyújtás', def: 1, min: 0.1, max: 20, step: 0.1,
                 hint: 'sugárirányú nyújtás — 1 fölött küllő, alatta lapos' },

    /* --- csavarás --- */
    twist:     { type: 'range', label: 'csavarás', def: 0.35, min: -3, max: 3, step: 0.01,
                 hint: 'hány fordulat a belső és a külső határ között' },
    spacing:   { type: 'range', label: 'térköz', def: 1, min: 0.3, max: 3, step: 0.02,
                 hint: '1 alatt kifelé ritkul, fölötte befelé' },

    /* --- szimmetria --- */
    chaos:     { type: 'range', label: 'káosz', def: 0, min: 0, max: 100, step: 1, unit: '%',
                 hint: 'pozíció, méret és szög szórása' },
    symOrder:  { type: 'range', label: 'ismétlődés', def: 1, min: 1, max: 16, step: 1,
                 hint: 'a véletlen minta ennyiszer ismétlődik körbe — így a rendetlenség szimmetrikus marad' },
    seed:      { type: 'seed', label: 'mag', def: 1734 },

    /* --- sugár --- */
    rInner:    { type: 'range', label: 'belső', def: 34, min: 0, max: 100, step: 0.5, unit: '%' },
    rOuter:    { type: 'range', label: 'külső', def: 96, min: 0, max: 100, step: 0.5, unit: '%' },

    /* --- méretgörbe --- */
    rampMode:  { type: 'option', label: 'görbe', def: 'flat',
                 options: [['flat', 'egyenes'], ['grow', 'növekvő'], ['shrink', 'csökkenő'],
                           ['bell', 'harang'], ['valley', 'völgy'], ['wave', 'hullám']] },
    rampAmount:{ type: 'range', label: 'mérték', def: 60, min: 0, max: 100, step: 1, unit: '%' },

    /* --- domborítás --- */
    warp:      { type: 'range', label: 'domborítás', def: 0, min: 0, max: 1, step: 0.01,
                 hint: 'gömbre vetítés — térbeli, domború hatás' },
    warpSize:  { type: 'range', label: 'követés', def: 1, min: 0, max: 1, step: 0.01,
                 hint: 'az elemek mérete mennyire követi a torzítást' },

    /* --- szirmok --- */
    lobes:     { type: 'range', label: 'csúcsok', def: 0, min: 0, max: 24, step: 1,
                 hint: 'hány szirom fut körbe a határon' },
    petalAmp:  { type: 'range', label: 'mélység', def: 18, min: -60, max: 60, step: 1, unit: '%' },
    petalPhase:{ type: 'range', label: 'fázis', def: 0, min: 0, max: 360, step: 1, unit: '°' },

    /* --- forgatás --- */
    turn:      { type: 'range', label: 'állás', def: 0, min: 0, max: 360, step: 1, unit: '°',
                 hint: 'a teljes ábra elfordulása — a vásznon egy ujjal is pörgethető' },
    orient:    { type: 'option', label: 'igazítás', def: 'tangent',
                 options: [['tangent', 'érintő'], ['radial', 'sugár'],
                           ['fixed', 'fix'], ['spiral', 'sodródó']] },
    spin:      { type: 'range', label: 'elforgatás', def: 0, min: 0, max: 360, step: 1, unit: '°' },
    spinRamp:  { type: 'range', label: 'sodrás', def: 180, min: -720, max: 720, step: 5, unit: '°',
                 hint: 'csak sodródó igazításnál: elfordulás a sugár mentén' },

    /* --- színek --- */
    bg:        { type: 'color', label: 'háttér', def: '#0b0b0c' },
    fg:        { type: 'color', label: 'minta', def: '#e8e8e6' }
  };

  /* Az alakzatok belso azonositoi valtozatlanok (a presetek ezekre
     hivatkoznak), csak a megjelenitett nevuk magyar. */
  var SHAPE_LABELS = {
    circle: 'kör', square: 'négyzet', diamond: 'rombusz', triangle: 'háromszög',
    hexagon: 'hatszög', capsule: 'rúd', chevron: 'ék', petal: 'szirom',
    ring: 'gyűrű', arc: 'ív'
  };

  /* Kategoriak — ez a bottom sheet navigacio gerince.
     Az elso par a fo sorban lathato, a tobbi felhuzas utan. */
  var CATEGORIES = [
    { id: 'geometry', label: 'forma',       params: ['shape', 'scale', 'ratio'] },
    { id: 'twist',    label: 'csavarás',    params: ['twist', 'spacing'] },
    { id: 'lattice',  label: 'rács',        params: ['mode', 'strands', 'steps'] },
    { id: 'symmetry', label: 'szimmetria',  params: ['chaos', 'symOrder', 'seed'] },
    { id: 'colour',   label: 'színek',      params: ['bg', 'fg'] },
    { id: 'radius',   label: 'sugár',       params: ['rInner', 'rOuter'] },
    { id: 'ramp',     label: 'méretgörbe',  params: ['rampMode', 'rampAmount'] },
    { id: 'warp',     label: 'domborítás',  params: ['warp', 'warpSize'] },
    { id: 'petal',    label: 'szirmok',     params: ['lobes', 'petalAmp', 'petalPhase'] },
    { id: 'rotate',   label: 'forgatás',    params: ['turn', 'orient', 'spin', 'spinRamp'] }
  ];

  var PALETTES = [
    ['#0b0b0c', '#e8e8e6'],
    ['#f2f1ee', '#141414'],
    ['#111111', '#f25c2a'],
    ['#f4efe6', '#1f4d3d'],
    ['#0d1b2a', '#7fd1c1'],
    ['#faf3e0', '#c1440e'],
    ['#1a1a2e', '#e94560'],
    ['#e8e3d9', '#3a2d28'],
    ['#0f0f0f', '#d4af37'],
    ['#eef2f5', '#2b4c7e']
  ];

  function defaults() {
    var p = {};
    for (var k in DEFS) if (DEFS.hasOwnProperty(k)) p[k] = DEFS[k].def;
    return p;
  }

  /* Beepitett presetek — a referenciak nyelvere leforditva. */
  var PRESETS = [
    { name: 'raszter', p: { mode: 'spiral', shape: 'circle', strands: 26, steps: 10,
        twist: 0.34, spacing: 1, scale: 84, ratio: 1, chaos: 46, symOrder: 3, seed: 4021,
        rInner: 33, rOuter: 97, rampMode: 'flat', rampAmount: 60, warp: 0, warpSize: 1,
        lobes: 0, petalAmp: 18, petalPhase: 0, orient: 'tangent', spin: 0, spinRamp: 180,
        bg: '#0b0b0c', fg: '#e8e8e6' } },

    { name: 'dóm', p: { mode: 'spiral', shape: 'arc', strands: 24, steps: 8,
        twist: 0.2, spacing: 1, scale: 90, ratio: 1, chaos: 0, symOrder: 1, seed: 1734,
        rInner: 30, rOuter: 100, rampMode: 'flat', rampAmount: 60, warp: 0.78, warpSize: 1,
        lobes: 0, petalAmp: 16, petalPhase: 0, orient: 'tangent', spin: 0, spinRamp: 180,
        bg: '#f2f1ee', fg: '#141414' } },

    { name: 'szirmos dóm', p: { mode: 'spiral', shape: 'arc', strands: 24, steps: 8,
        twist: 0.12, spacing: 1, scale: 74, ratio: 1, chaos: 0, symOrder: 1, seed: 1734,
        rInner: 30, rOuter: 100, rampMode: 'flat', rampAmount: 60, warp: 0.7, warpSize: 1,
        lobes: 10, petalAmp: 14, petalPhase: 0, orient: 'tangent', spin: 0, spinRamp: 180,
        bg: '#0b0b0c', fg: '#e8e8e6' } },

    { name: 'moiré', p: { mode: 'spiral', shape: 'triangle', strands: 34, steps: 22,
        twist: 1.15, spacing: 0.72, scale: 150, ratio: 1.4, chaos: 0, symOrder: 1, seed: 77,
        rInner: 2, rOuter: 98, rampMode: 'grow', rampAmount: 55, warp: 0, warpSize: 1,
        lobes: 0, petalAmp: 18, petalPhase: 0, orient: 'radial', spin: 0, spinRamp: 180,
        bg: '#ffffff', fg: '#000000' } },

    { name: 'napraforgó', p: { mode: 'phyllo', shape: 'circle', strands: 16, steps: 12,
        twist: 0, spacing: 1, scale: 62, ratio: 1, chaos: 12, symOrder: 1, seed: 909,
        rInner: 4, rOuter: 96, rampMode: 'bell', rampAmount: 45, warp: 0, warpSize: 1,
        lobes: 0, petalAmp: 18, petalPhase: 0, orient: 'tangent', spin: 0, spinRamp: 180,
        bg: '#ffffff', fg: '#0d0d0d' } },

    { name: 'sugarak', p: { mode: 'spiral', shape: 'capsule', strands: 72, steps: 1,
        twist: 0, spacing: 1, scale: 70, ratio: 18, chaos: 0, symOrder: 1, seed: 12,
        rInner: 30, rOuter: 96, rampMode: 'flat', rampAmount: 60, warp: 0, warpSize: 1,
        lobes: 1, petalAmp: 22, petalPhase: 120, orient: 'radial', spin: 0, spinRamp: 180,
        bg: '#0b0b0c', fg: '#f5f3ef' } },

    { name: 'ékek', p: { mode: 'spiral', shape: 'chevron', strands: 40, steps: 1,
        twist: 0, spacing: 1, scale: 118, ratio: 3.2, chaos: 0, symOrder: 1, seed: 5,
        rInner: 30, rOuter: 98, rampMode: 'flat', rampAmount: 60, warp: 0, warpSize: 1,
        lobes: 0, petalAmp: 18, petalPhase: 0, orient: 'radial', spin: 48, spinRamp: 180,
        bg: '#f2f1ee', fg: '#141414' } },

    { name: 'szövet', p: { mode: 'spiral', shape: 'capsule', strands: 40, steps: 26,
        twist: 1.6, spacing: 1, scale: 165, ratio: 1.9, chaos: 0, symOrder: 1, seed: 3,
        rInner: 46, rOuter: 99, rampMode: 'flat', rampAmount: 60, warp: 0, warpSize: 1,
        lobes: 0, petalAmp: 18, petalPhase: 0, orient: 'spiral', spin: 0, spinRamp: 90,
        bg: '#f2f1ee', fg: '#232323' } },

    { name: 'virág', p: { mode: 'spiral', shape: 'petal', strands: 18, steps: 7,
        twist: 0.62, spacing: 1.15, scale: 128, ratio: 1.3, chaos: 8, symOrder: 6, seed: 2211,
        rInner: 12, rOuter: 96, rampMode: 'grow', rampAmount: 62, warp: 0.25, warpSize: 0.6,
        lobes: 6, petalAmp: 14, petalPhase: 0, orient: 'radial', spin: 0, spinRamp: 180,
        bg: '#f4efe6', fg: '#1f4d3d' } },

    { name: 'pálya', p: { mode: 'rings', shape: 'ring', strands: 22, steps: 6,
        twist: 0.5, spacing: 1, scale: 96, ratio: 1, chaos: 0, symOrder: 1, seed: 88,
        rInner: 26, rOuter: 96, rampMode: 'grow', rampAmount: 50, warp: 0, warpSize: 1,
        lobes: 0, petalAmp: 18, petalPhase: 0, orient: 'tangent', spin: 0, spinRamp: 180,
        bg: '#0d1b2a', fg: '#7fd1c1' } },

    { name: 'szilánk', p: { mode: 'spiral', shape: 'diamond', strands: 28, steps: 14,
        twist: -0.85, spacing: 1.25, scale: 108, ratio: 1.6, chaos: 18, symOrder: 4, seed: 640,
        rInner: 18, rOuter: 98, rampMode: 'bell', rampAmount: 58, warp: 0.4, warpSize: 0.85,
        lobes: 8, petalAmp: -20, petalPhase: 22, orient: 'spiral', spin: 0, spinRamp: 320,
        bg: '#111111', fg: '#f25c2a' } }
  ];

  global.Params = {
    DEFS: DEFS,
    SHAPE_LABELS: SHAPE_LABELS,
    CATEGORIES: CATEGORIES,
    PALETTES: PALETTES,
    PRESETS: PRESETS,
    defaults: defaults
  };
})(window);
