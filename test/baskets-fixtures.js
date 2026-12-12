// Basket datasets shared by the miner tests and the Java cross-check,
// each with the minimum supports to try.
const B = require('../visualizers/js/baskets.js');
const G = require('../visualizers/js/grid-world.js');

const NAMES = ['apple', 'bread', 'cheese', 'dates', 'eggs', 'figs'];

function randomData(seed) {
  const rand = G.rng(seed);
  const items = NAMES.slice(0, 3 + (seed % 4));
  const count = 4 + Math.floor(rand() * 13);
  const density = 0.25 + rand() * 0.5;
  const baskets = Array.from({ length: count }, () => items.reduce((m, _, i) => (rand() < density ? m | (1 << i) : m), 0));
  return { items, baskets };
}

const mins = data => [...new Set([1, 2, 3, Math.ceil(data.baskets.length / 2), data.baskets.length])].filter(k => k <= data.baskets.length);

const fixtures = [
  ...B.PRESETS.map(p => ({ name: p.id, data: B.preset(p.id) })),
  { name: 'with-empty-baskets', data: B.parse('items: a, b, c\na, b\n-\nb, c\n-\na, b, c') },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(seed => ({ name: 'random-' + seed, data: randomData(seed) })),
].map(f => Object.assign(f, { mins: mins(f.data) }));

module.exports = { fixtures };
