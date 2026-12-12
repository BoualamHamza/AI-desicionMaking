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
const grids = require('./fixtures.js').fixtures;
const boards = require('./queens-fixtures.js').fixtures;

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
test('Java CSP solvers and their JavaScript ports agree', { skip }, () => {
  const java = {};
  for (const [board, solver, ...rows] of runJava('QueensCrossCheck', boards.map(f => 'board ' + f.name + '\n' + Q.stringify(f.board) + '\n').join('\n'))) {
    java[board + ' ' + solver] = rows[0] === 'none' ? null : rows.map(Number);
  }
  for (const { name, board } of boards) {
    const js = solver => S.solve(solver, Q.toCsp(board)).result.solution;
    const get = solver => {
      const key = name + ' ' + solver;
      assert.ok(key in java, 'Java ran ' + solver + ' on ' + name);
      return java[key];
    };
    assert.deepEqual(js('backtrack'), get('backtrack'), name + ': BacktrackSolver');
    assert.deepEqual(js('macAsWritten'), get('macAsWritten'), name + ': MACSolver as written');
    const heuristic = get('heuristicMac');
    assert.equal(heuristic !== null, js('macMrv') !== null, name + ': HeuristicMACSolver finds a solution exactly when the port does');
    if (heuristic) assert.ok(Q.isSolution(board, heuristic), name + ': HeuristicMACSolver returns a valid solution');
  }
});
