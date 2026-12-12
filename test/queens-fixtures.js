// Boards shared by the CSP solver tests and the Java cross-check.
const Q = require('../visualizers/js/queens.js');
const G = require('../visualizers/js/grid-world.js');

// A board with a few random pins and blocks; some have no solution.
function randomBoard(n, seed) {
  const rand = G.rng(seed);
  const b = Q.create(n);
  for (let c = 0; c < n; c++) if (rand() < 0.2) b.pins[c] = Math.floor(rand() * n);
  for (let i = 0; i < n * n; i++) {
    const c = i % n;
    if (rand() < 0.12 && b.pins[c] !== Math.floor(i / n)) b.blocked[i] = 1;
  }
  return b;
}

const fixtures = [
  ...[2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ name: 'empty-' + n, board: Q.create(n) })),
  ...Q.PRESETS.filter(p => p.id !== 'ten').map(p => ({ name: p.id, board: Q.preset(p.id) })),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(seed => ({ name: 'random-' + seed, board: randomBoard(5 + (seed % 4), seed) })),
];

module.exports = { fixtures };
