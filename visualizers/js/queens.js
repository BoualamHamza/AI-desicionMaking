/*
 * N-Queens as a CSP, in the terms of src/representation:
 *   variables Q1..Qn, one per column, each with domain { rows 1..n }
 *   for every pair of columns i < j:
 *     DifferenceConstraint(Qi, Qj)        no two queens on one row
 *     a diagonal constraint |Qi - Qj| != j - i   (the Java code has no class
 *       for this one; test/java/QueensCrossCheck.java defines it)
 *   a pinned or blocked square is a UnaryConstraint on its column
 *
 * Rows are 0-based in code and 1-based on screen.
 * Boards are written as text, one row per line:
 *   .  free   Q  pinned queen (one per column at most)   x  blocked square
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Queens = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MIN = 4;
  const MAX = 10;

  function create(n) {
    return { n, pins: new Int8Array(n).fill(-1), blocked: new Uint8Array(n * n) };
  }

  function clone(b) {
    return { n: b.n, pins: b.pins.slice(), blocked: b.blocked.slice() };
  }

  function parse(text) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const n = lines.length;
    const b = create(n);
    lines.forEach((line, r) => {
      if (line.length !== n) throw new Error('Row ' + (r + 1) + ' has ' + line.length + ' squares, expected ' + n);
      for (let c = 0; c < n; c++) {
        if (line[c] === 'Q') {
          if (b.pins[c] >= 0) throw new Error('Column ' + (c + 1) + ' has two pinned queens');
          b.pins[c] = r;
        } else if (line[c] === 'x') b.blocked[r * n + c] = 1;
        else if (line[c] !== '.') throw new Error('Unknown square "' + line[c] + '"');
      }
    });
    return b;
  }

  function stringify(b) {
    const rows = [];
    for (let r = 0; r < b.n; r++) {
      let line = '';
      for (let c = 0; c < b.n; c++) line += b.pins[c] === r ? 'Q' : b.blocked[r * b.n + c] ? 'x' : '.';
      rows.push(line);
    }
    return rows.join('\n');
  }

  function toCsp(b) {
    const n = b.n;
    const rows = Array.from({ length: n }, (_, r) => r);
    const vars = rows.map(c => ({ name: 'Q' + (c + 1), domain: rows.slice() }));
    const constraints = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        constraints.push({ kind: 'row', scope: [i, j], test: (a, c) => a !== c });
        constraints.push({ kind: 'diagonal', scope: [i, j], test: (a, c) => Math.abs(a - c) !== j - i });
      }
    }
    for (let c = 0; c < n; c++) {
      const allowed = new Set(rows.filter(r => (b.pins[c] < 0 || b.pins[c] === r) && !b.blocked[r * n + c]));
      if (allowed.size < n) constraints.push({ kind: b.pins[c] >= 0 ? 'pin' : 'block', scope: [c], test: v => allowed.has(v) });
    }
    return { vars, constraints };
  }

  // Does a full assignment place n queens with no attacks and respect the board?
  function isSolution(b, rows) {
    if (!rows || rows.length !== b.n) return false;
    for (let i = 0; i < b.n; i++) {
      if (b.pins[i] >= 0 && rows[i] !== b.pins[i]) return false;
      if (b.blocked[rows[i] * b.n + i]) return false;
      for (let j = i + 1; j < b.n; j++) {
        if (rows[i] === rows[j] || Math.abs(rows[i] - rows[j]) === j - i) return false;
      }
    }
    return true;
  }

  const PRESETS = [
    { id: 'eight', name: 'Eight queens', map: '........\n'.repeat(8) },
    { id: 'four', name: 'Four queens', map: '....\n'.repeat(4) },
    {
      id: 'trap',
      name: 'Hopeless pins',
      map: `
        .......Q
        ........
        ......Q.
        ........
        ........
        ........
        ........
        ........`,
    },
    {
      id: 'diagonal',
      name: 'Blocked diagonals',
      map: `
        x......x
        .x....x.
        ..x..x..
        ...xx...
        ...xx...
        ..x..x..
        .x....x.
        x......x`,
    },
    { id: 'ten', name: 'Ten queens', map: '..........\n'.repeat(10) },
  ];

  function preset(id) {
    const p = PRESETS.find(q => q.id === id) || PRESETS[0];
    return parse(p.map);
  }

  return { MIN, MAX, PRESETS, create, clone, parse, stringify, toCsp, isSolution, preset };
});
