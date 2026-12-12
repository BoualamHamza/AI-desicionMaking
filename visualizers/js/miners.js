/*
 * Itemset miners and rule generation for the Apriori visualizer.
 *
 *   data = { items: [names in name order], baskets: [bit masks] }
 *
 * Itemsets are bit masks over data.items. Supports are basket counts, and
 * minCount is the smallest support that counts as frequent (Java's
 * minFrequency is minCount / number of baskets).
 *
 * Miners are generators that yield one frame per step and return
 *   { frequent: Map(mask -> support) }
 *
 * Frames:
 *   { type: 'count', mask, count, frequent }   support counted over all baskets
 *   { type: 'level', k, from }                 start joining `from` frequent
 *                                              itemsets of size k - 1
 *   { type: 'candidate', mask, from: [a, b] }  Apriori.combine joined a and b
 *   { type: 'prune', mask, missing }           allSubsetsFrequent failed:
 *                                              `missing` is not frequent
 *
 * Miners:
 *   apriori   Apriori.extract, as written
 *   countAll  counts every itemset, smallest first (a baseline; not in the
 *             Java code)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Miners = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const maskOf = list => list.reduce((m, i) => m | (1 << i), 0);
  const bits = m => { let k = 0; while (m) { m &= m - 1; k++; } return k; };

  // AbstractItemsetMiner.frequency, as a count: baskets that hold every item.
  function support(data, mask) {
    let c = 0;
    for (const b of data.baskets) if ((b & mask) === mask) c++;
    return c;
  }

  // Apriori.combine: two sorted itemsets of the same size k that share their
  // first k - 1 items and differ in the last make one itemset of size k + 1.
  function combine(a, b) {
    if (!a.length || a.length !== b.length) return null;
    for (let i = 0; i < a.length - 1; i++) if (a[i] !== b[i]) return null;
    const x = a[a.length - 1];
    const y = b[b.length - 1];
    if (x === y) return null;
    return a.slice(0, -1).concat(x < y ? [x, y] : [y, x]);
  }

  // Apriori.allSubsetsFrequent: every subset one item smaller must be among
  // the frequent itemsets of the last level. Returns the first one that
  // isn't (dropping items in order), or -1.
  function missingSubset(list, frequentMasks) {
    const mask = maskOf(list);
    for (const i of list) {
      const sub = mask & ~(1 << i);
      if (!frequentMasks.has(sub)) return sub;
    }
    return -1;
  }

  // Apriori.extract: frequent single items, then for each size k, join the
  // frequent itemsets of size k - 1, prune by subsets, count the rest.
  function* apriori(data, minCount) {
    const n = data.items.length;
    const frequent = new Map();
    let level = [];
    for (let i = 0; i < n; i++) {
      const mask = 1 << i;
      const count = support(data, mask);
      const ok = count >= minCount;
      yield { type: 'count', mask, count, frequent: ok };
      if (ok) {
        frequent.set(mask, count);
        level.push([i]);
      }
    }
    // The Java loop runs k up to the number of items; once fewer than two
    // itemsets are left nothing can be joined, so the frames stop there.
    for (let k = 2; k <= n && level.length > 1; k++) {
      yield { type: 'level', k, from: level.length };
      const known = new Set(level.map(maskOf));
      const next = [];
      for (let i = 0; i < level.length; i++) {
        for (let j = i + 1; j < level.length; j++) {
          const joined = combine(level[i], level[j]);
          if (!joined) continue;
          const mask = maskOf(joined);
          yield { type: 'candidate', mask, from: [maskOf(level[i]), maskOf(level[j])] };
          const missing = missingSubset(joined, known);
          if (missing >= 0) {
            yield { type: 'prune', mask, missing };
            continue;
          }
          const count = support(data, mask);
          const ok = count >= minCount;
          yield { type: 'count', mask, count, frequent: ok };
          if (ok) {
            frequent.set(mask, count);
            next.push(joined);
          }
        }
      }
      level = next;
    }
    return { frequent };
  }

  // Every itemset of size k, in lexicographic order of item indices.
  function combinations(n, k) {
    const out = [];
    (function pick(start, chosen) {
      if (chosen.length === k) {
        out.push(chosen.slice());
        return;
      }
      for (let i = start; i < n; i++) {
        chosen.push(i);
        pick(i + 1, chosen);
        chosen.pop();
      }
    })(0, []);
    return out;
  }

  function* countAll(data, minCount) {
    const frequent = new Map();
    for (let k = 1; k <= data.items.length; k++) {
      for (const list of combinations(data.items.length, k)) {
        const mask = maskOf(list);
        const count = support(data, mask);
        const ok = count >= minCount;
        yield { type: 'count', mask, count, frequent: ok };
        if (ok) frequent.set(mask, count);
      }
    }
    return { frequent };
  }

  // The rules BruteForceAssociationRuleMiner sets out to find: for every
  // frequent itemset Z of two or more items and every non-empty proper
  // subset X, the rule X -> Z \ X with support(Z) and confidence
  // support(Z) / support(X), kept when the confidence is at least minPct %.
  function rules(frequent, minPct) {
    const out = [];
    for (const [z, sz] of frequent) {
      if (bits(z) < 2) continue;
      for (let x = (z - 1) & z; x > 0; x = (x - 1) & z) {
        const sx = frequent.get(x);
        if (sz * 100 >= minPct * sx) out.push({ premise: x, conclusion: z & ~x, support: sz, premiseSupport: sx, confidence: sz / sx });
      }
    }
    return out.sort((a, b) => b.confidence - a.confidence || b.support - a.support || bits(a.premise) - bits(b.premise) || a.premise - b.premise || a.conclusion - b.conclusion);
  }

  const MINERS = { apriori, countAll };

  function mine(name, data, minCount) {
    const miner = MINERS[name];
    if (!miner) throw new Error('Unknown miner: ' + name);
    const gen = miner(data, minCount);
    const frames = [];
    let step = gen.next();
    while (!step.done) {
      frames.push(step.value);
      step = gen.next();
    }
    return { frames, result: step.value };
  }

  return { apriori, countAll, mine, rules, support, combine, combinations, bits, names: Object.keys(MINERS) };
});
