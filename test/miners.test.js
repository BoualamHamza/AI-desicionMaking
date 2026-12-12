const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../visualizers/js/baskets.js');
const M = require('../visualizers/js/miners.js');
const { fixtures } = require('./baskets-fixtures.js');

// Independent reference: count every non-empty itemset directly.
function reference(data, minCount) {
  const out = new Map();
  for (let mask = 1; mask < 1 << data.items.length; mask++) {
    const count = data.baskets.filter(b => (b & mask) === mask).length;
    if (count >= minCount) out.set(mask, count);
  }
  return out;
}

const sorted = map => [...map].sort((a, b) => a[0] - b[0]);
const of = (frames, type) => frames.filter(f => f.type === type);

for (const { name, data, mins } of fixtures) {
  test('miners on ' + name, () => {
    for (const min of mins) {
      const ref = reference(data, min);
      const apriori = M.mine('apriori', data, min);
      const all = M.mine('countAll', data, min);
      assert.deepEqual(sorted(apriori.result.frequent), sorted(ref), 'Apriori, min ' + min);
      assert.deepEqual(sorted(all.result.frequent), sorted(ref), 'count every itemset, min ' + min);
      assert.equal(of(all.frames, 'count').length, (1 << data.items.length) - 1, 'counts every itemset once');

      const counted = of(apriori.frames, 'count').map(f => f.mask);
      assert.equal(new Set(counted).size, counted.length, 'Apriori counts no itemset twice');
      for (const f of of(apriori.frames, 'count')) assert.equal(f.count, M.support(data, f.mask), 'support of ' + f.mask);
      for (const f of of(apriori.frames, 'prune')) {
        assert.ok(!ref.has(f.missing), 'a pruned candidate has an infrequent part');
        assert.ok(!ref.has(f.mask), 'so the candidate is not frequent either');
        assert.equal(f.mask & f.missing, f.missing, 'the part is a subset');
        assert.equal(M.bits(f.mask) - M.bits(f.missing), 1, 'one item smaller');
      }
      for (const f of of(apriori.frames, 'candidate')) {
        assert.ok(ref.has(f.from[0]) && ref.has(f.from[1]), 'candidates come from two frequent itemsets');
        assert.equal(f.from[0] | f.from[1], f.mask);
      }
      // Every frequent itemset of two or more items is built as a candidate
      // exactly once, and counted.
      const candidates = of(apriori.frames, 'candidate').map(f => f.mask);
      assert.equal(new Set(candidates).size, candidates.length, 'each candidate is built once');
      for (const mask of ref.keys()) if (M.bits(mask) > 1) assert.ok(candidates.includes(mask), 'frequent ' + mask + ' was a candidate');
    }
  });
}

test('Apriori never counts more itemsets than counting everything', () => {
  for (const { data, mins } of fixtures) {
    for (const min of mins) {
      assert.ok(of(M.mine('apriori', data, min).frames, 'count').length <= (1 << data.items.length) - 1);
    }
  }
});

test('the grocery baskets show what the page says they show', () => {
  const data = B.preset('groceries');
  const { frames, result } = M.mine('apriori', data, 3);
  assert.equal(of(frames, 'count').length, 18, '18 itemsets counted');
  assert.equal(of(frames, 'prune').length, 2, '2 candidates pruned');
  assert.equal(result.frequent.size, 13, '13 frequent itemsets');
  const apples = 1 << data.items.indexOf('apples');
  assert.ok(of(frames, 'candidate').every(f => !(f.mask & apples)), 'nothing with apples is ever built');
  const dense = B.preset('dense');
  assert.equal(of(M.mine('apriori', dense, 3).frames, 'count').length, 30, 'dense baskets: 30 of 31 counted');
});

test('rules: every split of every frequent itemset, with the right confidence', () => {
  for (const { data, mins } of fixtures) {
    for (const min of mins) {
      const frequent = reference(data, min);
      const all = M.rules(frequent, 0);
      const expected = [...frequent.keys()].reduce((n, z) => n + (M.bits(z) > 1 ? (1 << M.bits(z)) - 2 : 0), 0);
      assert.equal(all.length, expected, 'one rule per split');
      for (const r of all) {
        assert.equal(r.premise & r.conclusion, 0, 'premise and conclusion share nothing');
        assert.ok(r.premise && r.conclusion);
        assert.equal(r.support, frequent.get(r.premise | r.conclusion));
        assert.equal(r.premiseSupport, frequent.get(r.premise));
        assert.equal(r.confidence, r.support / r.premiseSupport);
      }
      const strong = M.rules(frequent, 75);
      assert.deepEqual(strong, all.filter(r => r.support * 100 >= 75 * r.premiseSupport), 'the confidence filter');
      for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].confidence >= all[i].confidence, 'sorted by confidence');
    }
  }
});

test('the grocery rules the Java miner gets wrong are found here', () => {
  const data = B.preset('groceries');
  const rules = M.rules(M.mine('apriori', data, 3).result.frequent, 0);
  const has = (p, c) => rules.some(r => r.premise === mask(p) && r.conclusion === mask(c));
  const mask = list => list.reduce((m, n) => m | (1 << data.items.indexOf(n)), 0);
  assert.ok(has(['eggs'], ['cheese', 'milk']));
  assert.ok(has(['milk'], ['cheese', 'eggs']));
  assert.equal(rules.filter(r => r.premise === mask(['eggs']) && r.conclusion === mask(['cheese'])).length, 1, 'eggs -> cheese once');
});

test('Apriori.combine joins only itemsets that differ in the last item', () => {
  assert.deepEqual(M.combine([0], [2]), [0, 2]);
  assert.deepEqual(M.combine([2], [0]), [0, 2]);
  assert.deepEqual(M.combine([0, 1], [0, 3]), [0, 1, 3]);
  assert.equal(M.combine([0, 1], [1, 3]), null);
  assert.equal(M.combine([0, 1], [0, 1]), null);
  assert.equal(M.combine([0], [0, 1]), null);
  assert.equal(M.combine([], []), null);
});

test('datasets round-trip through text', () => {
  for (const { name, data } of fixtures) {
    assert.deepEqual(B.parse(B.stringify(data)), data, name);
  }
  assert.deepEqual(B.labels(['bread', 'butter', 'milk']), ['BR', 'BU', 'MI']);
  assert.deepEqual(B.labels(['apples', 'bread']), ['A', 'B']);
});
