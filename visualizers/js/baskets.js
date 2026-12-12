/*
 * Basket data for the Apriori visualizer, in the terms of src/datamining:
 * each item is a BooleanVariable, each basket a transaction of a
 * BooleanDatabase. Items are kept in name order, the order of
 * AbstractItemsetMiner.COMPARATOR, so itemset i has bit i set in a mask.
 *
 * Text format: a first line "items: a, b, c", then one basket per line as
 * comma-separated item names ("-" for an empty basket).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Baskets = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_ITEMS = 6;
  const MAX_BASKETS = 16;

  function parse(text) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length || !lines[0].startsWith('items:')) throw new Error('The first line must list the items');
    const items = lines[0].slice(6).split(',').map(s => s.trim()).filter(Boolean).sort();
    if (new Set(items).size !== items.length) throw new Error('Item names must be different');
    const baskets = lines.slice(1).map(line => {
      if (line === '-') return 0;
      return line.split(',').map(s => s.trim()).reduce((mask, name) => {
        const i = items.indexOf(name);
        if (i < 0) throw new Error('Unknown item "' + name + '"');
        return mask | (1 << i);
      }, 0);
    });
    return { items, baskets };
  }

  function stringify(data) {
    return ['items: ' + data.items.join(', ')]
      .concat(data.baskets.map(m => (m ? names(data, m).join(', ') : '-')))
      .join('\n');
  }

  function clone(data) {
    return { items: data.items.slice(), baskets: data.baskets.slice() };
  }

  // Item indices in a mask, in name order.
  function indices(mask) {
    const out = [];
    for (let i = 0; mask >> i; i++) if (mask & (1 << i)) out.push(i);
    return out;
  }

  function names(data, mask) {
    return indices(mask).map(i => data.items[i]);
  }

  // One letter per item for the lattice: the initial, or more letters when
  // two items share one.
  function labels(items) {
    let len = 1;
    while (len < 4 && new Set(items.map(n => n.slice(0, len))).size < items.length) len++;
    return items.map(n => n.slice(0, len).toUpperCase());
  }

  const PRESETS = [
    {
      id: 'groceries',
      name: 'Grocery baskets',
      min: 3,
      text: `
        items: apples, bread, cheese, eggs, jam, milk
        bread, milk, jam
        bread, milk, eggs
        bread, cheese
        milk, eggs, cheese
        bread, milk, eggs, jam
        apples, milk
        bread, milk, eggs
        bread, jam
        eggs, cheese, milk
        bread, milk, eggs, cheese`,
    },
    {
      id: 'courses',
      name: 'Course choices',
      min: 3,
      text: `
        items: art, biology, chemistry, drama, economics, french
        biology, chemistry, economics
        biology, chemistry, economics, french
        art, drama
        biology, chemistry, economics
        art, drama, french
        biology, chemistry, french
        biology, chemistry, economics, french
        art, drama, economics
        chemistry, economics
        biology, chemistry, economics, french
        art, drama
        biology, economics, french`,
    },
    {
      id: 'dense',
      name: 'Nearly everything together',
      min: 3,
      text: `
        items: apple, bagel, coffee, donut, eggs
        apple, bagel, coffee, donut, eggs
        apple, bagel, coffee, donut
        apple, bagel, coffee, eggs
        apple, bagel, donut, eggs
        apple, coffee, donut, eggs
        bagel, coffee, donut, eggs`,
    },
  ];

  function preset(id) {
    const p = PRESETS.find(q => q.id === id) || PRESETS[0];
    return parse(p.text);
  }

  return { MAX_ITEMS, MAX_BASKETS, PRESETS, parse, stringify, clone, indices, names, labels, preset };
});
