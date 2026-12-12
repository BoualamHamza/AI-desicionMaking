// Runs the Java code in src/ on the same problems as the JavaScript ports in
// visualizers/js/ and checks that they agree.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const G = require('../visualizers/js/grid-world.js');
const P = require('../visualizers/js/planners.js');
const Q = require('../visualizers/js/queens.js');
const S = require('../visualizers/js/csp-solvers.js');
const Bk = require('../visualizers/js/baskets.js');
const Mn = require('../visualizers/js/miners.js');
const grids = require('./fixtures.js').fixtures;
const boards = require('./queens-fixtures.js').fixtures;
const datasets = require('./baskets-fixtures.js').fixtures;

const root = path.join(__dirname, '..');
const skip = !hasJava() && 'needs javac and java';
let classes = null;

function hasJava() {
  try {
    execFileSync('javac', ['-version'], { stdio: 'ignore' });
    execFileSync('java', ['-version'], { stdio: 'ignore' });
    return true;
  } catch (e) {
    return false;
  }
}

function javaFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? javaFiles(p) : e.name.endsWith('.java') ? [p] : [];
  });
}

// Compile src/ and the harnesses in test/java once, for both tests.
function compiled() {
  if (!classes) {
    classes = fs.mkdtempSync(path.join(os.tmpdir(), 'java-cross-check-'));
    const sources = [...javaFiles(path.join(root, 'src')), ...javaFiles(path.join(__dirname, 'java'))];
    execFileSync('javac', ['-nowarn', '-d', classes, ...sources], { stdio: ['ignore', 'ignore', 'pipe'] });
  }
  return classes;
}

function runJava(main, input) {
  const dir = compiled();
  const file = path.join(dir, main + '-input.txt');
  fs.writeFileSync(file, input);
  return execFileSync('java', ['-Xss16m', '-cp', dir, main, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    .trim().split('\n').map(line => line.trim().split(/\s+/));
}

after(() => {
  if (classes) fs.rmSync(classes, { recursive: true, force: true });
});

// Plans can differ where several are equally good (Java breaks ties in
// HashSet order), so this compares what is fixed: whether a plan exists,
// BFS's step count, and the cost from Dijkstra and A* with h = 0 and h = Manhattan.
test('Java planners and their JavaScript ports agree', { skip }, () => {
  const java = {};
  for (const [grid, planner, status, steps, cost] of runJava('GridCrossCheck', grids.map(f => 'grid ' + f.name + '\n' + G.stringify(f.grid) + '\n').join('\n'))) {
    assert.notEqual(status, 'invalid', 'Java ' + planner + ' returned an invalid plan on ' + grid);
    java[grid + ' ' + planner] = status === 'found' ? { found: true, steps: +steps, cost: +cost } : { found: false };
  }
  for (const { name, grid } of grids) {
    const js = planner => {
      const astar = planner.startsWith('astar');
      const r = P.run(astar ? 'astar' : planner, G.toProblem(grid), { heuristic: G.manhattan(grid, astar ? +planner.slice(5) : 1) }).result;
      return r.found ? { found: true, steps: r.steps, cost: r.cost } : { found: false };
    };
    const compare = (planner, fields) => {
      const j = java[name + ' ' + planner];
      assert.ok(j, 'Java ran ' + planner + ' on ' + name);
      const s = js(planner);
      for (const f of fields) assert.equal(s[f], j[f], name + ' ' + planner + ' ' + f + ': JavaScript ' + s[f] + ', Java ' + j[f]);
    };
    compare('bfs', ['found', 'steps']);
    compare('dfs', ['found']);
    compare('dijkstra', ['found', 'cost']);
    compare('astar0', ['found', 'cost']);
    compare('astar1', ['found', 'cost']);
    compare('astar5', ['found']);
  }
});

// BacktrackSolver and MACSolver search columns and rows in the same order as
// their ports, so they must return exactly the same solution.
// HeuristicMACSolver breaks ties between columns in HashSet order, so for it
// only whether a solution exists is compared (and that its answer is valid).
// ArcConsistency.ac1 is checked on its own against a direct computation of
// arc consistency, with column 1 fixed to each row in turn.
test('Java CSP solvers and their JavaScript ports agree', { skip }, () => {
  const java = {};
  const ac1 = {};
  for (const [board, solver, ...rest] of runJava('QueensCrossCheck', boards.map(f => 'board ' + f.name + '\n' + Q.stringify(f.board) + '\n').join('\n'))) {
    if (solver === 'ac1') ac1[board + ' ' + rest[0]] = { ok: rest[1] === 'ok', domains: rest[2].split('|').map(d => (d === '-' ? [] : d.split(',').map(Number))) };
    else java[board + ' ' + solver] = rest[0] === 'none' ? null : rest.map(Number);
  }
  for (const { name, board } of boards) {
    const js = solver => S.solve(solver, Q.toCsp(board)).result.solution;
    const get = solver => {
      const key = name + ' ' + solver;
      assert.ok(key in java, 'Java ran ' + solver + ' on ' + name);
      return java[key];
    };
    assert.deepEqual(get('backtrack'), js('backtrack'), name + ': BacktrackSolver');
    assert.deepEqual(get('mac'), js('mac'), name + ': MACSolver');
    const exists = js('backtrack') !== null;
    for (const solver of ['heuristicMac', 'heuristicRandom']) {
      const s = get(solver);
      assert.equal(s !== null, exists, name + ': HeuristicMACSolver (' + solver + ') finds a solution exactly when one exists');
      if (s) assert.ok(Q.isSolution(board, s), name + ': HeuristicMACSolver (' + solver + ') returns a valid solution');
    }
    for (let r = 0; r < board.n; r++) {
      const got = ac1[name + ' ' + r];
      assert.ok(got, 'Java ran ac1 on ' + name + ' with Q1 = row ' + (r + 1));
      const want = arcConsistent(board, r);
      assert.equal(got.ok, want.ok, name + ', Q1 = row ' + (r + 1) + ': ac1 result');
      if (want.ok) assert.deepEqual(got.domains, want.domains, name + ', Q1 = row ' + (r + 1) + ': domains after ac1');
    }
  }
});

// Arc consistency computed directly: unary constraints first, then remove
// any row with no compatible row in some other column, until nothing changes.
function arcConsistent(board, row) {
  const n = board.n;
  const D = Array.from({ length: n }, (_, c) => Array.from({ length: n }, (_, r) => r)
    .filter(r => (board.pins[c] < 0 || board.pins[c] === r) && !board.blocked[r * n + c] && (c > 0 || r === row)));
  const fits = (i, v, j, w) => v !== w && Math.abs(v - w) !== Math.abs(i - j);
  for (let change = true; change;) {
    change = false;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const kept = D[i].filter(v => D[j].some(w => fits(i, v, j, w)));
        if (kept.length < D[i].length) {
          D[i] = kept;
          change = true;
        }
      }
    }
  }
  return { ok: D.every(d => d.length > 0), domains: D };
}

test('Java edge cases', { skip }, () => {
  const out = Object.fromEntries(runJava('EdgeCaseCheck', '').map(([check, ...rest]) => [check, rest.join(' ')]));
  assert.equal(out['difference-of-equal-values'], 'false', 'DifferenceConstraint compares values, not objects');
  assert.equal(out['backtrack-equal-values'], 'null', 'so x != y over {1000} has no solution');
  assert.equal(out['most-constraints-picks'], 'free', 'NbConstraintsVariableHeuristic(true) picks a variable with no constraints');
  assert.equal(out['fewest-constraints-picks'], 'free');
  assert.equal(out['largest-domain-picks'], 'free');
  assert.equal(out['heuristic-mac-unconstrained'], 'free=1', 'HeuristicMACSolver solves a problem with an unconstrained variable');
  assert.equal(out['domains-after-solve'], '3,3', "HeuristicMACSolver leaves the variables' own domains alone");
});

// Apriori must find exactly the same frequent itemsets and frequencies as its
// port, and BruteForceAssociationRuleMiner exactly the same rules as
// Miners.rules, each once.
test('Java data mining and the JavaScript port agree', { skip }, () => {
  const input = datasets.map(f => 'dataset ' + f.name + ' ' + f.mins.join(',') + '\n' + Bk.stringify(f.data) + '\n').join('\n');
  const java = new Map();
  const entry = key => java.get(key) || java.set(key, { itemsets: [], rules: [] }).get(key);
  for (const [name, min, kind, ...rest] of runJava('DataMiningCrossCheck', input)) {
    if (kind === 'itemset') entry(name + ' ' + min).itemsets.push({ items: rest[0], frequency: +rest[1] });
    else if (kind === 'rule') entry(name + ' ' + min).rules.push({ premise: rest[0], conclusion: rest[1], frequency: +rest[2], confidence: +rest[3] });
  }
  for (const { name, data, mins } of datasets) {
    const n = data.baskets.length;
    const key = mask => Bk.names(data, mask).join('+');
    for (const min of mins) {
      const label = name + ' at ' + min + ' of ' + n;
      const j = java.get(name + ' ' + min) || { itemsets: [], rules: [] };
      const frequent = Mn.mine('apriori', data, min).result.frequent;
      const jsSets = [...frequent].map(([mask, count]) => key(mask) + ' ' + count).sort();
      const javaSets = j.itemsets.map(s => s.items + ' ' + Math.round(s.frequency * n)).sort();
      assert.deepEqual(javaSets, jsSets, label + ': Apriori itemsets');
      for (const s of j.itemsets) {
        const mask = s.items.split('+').reduce((m, item) => m | (1 << data.items.indexOf(item)), 0);
        assert.ok(Math.abs(s.frequency - frequent.get(mask) / n) < 1e-6, label + ': frequency of ' + s.items);
      }

      const jsRules = Mn.rules(frequent, 0).map(r => key(r.premise) + ' -> ' + key(r.conclusion) + ' ' + r.support).sort();
      const javaRules = j.rules.map(r => r.premise + ' -> ' + r.conclusion + ' ' + Math.round(r.frequency * n)).sort();
      assert.deepEqual(javaRules, jsRules, label + ': rules');
      for (const r of Mn.rules(frequent, 0)) {
        const x = j.rules.find(y => y.premise === key(r.premise) && y.conclusion === key(r.conclusion));
        assert.ok(Math.abs(x.confidence - r.confidence) < 1e-6, label + ': confidence of ' + x.premise + ' -> ' + x.conclusion);
        assert.ok(Math.abs(x.frequency - r.support / n) < 1e-6, label + ': frequency of ' + x.premise + ' -> ' + x.conclusion);
      }
    }
  }
});
