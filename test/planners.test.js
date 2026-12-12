const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../visualizers/js/grid-world.js');
const P = require('../visualizers/js/planners.js');
const { fixtures } = require('./fixtures.js');

// Independent reference: cheapest cost and fewest steps from S to every square.
function reference(grid) {
  const n = grid.cells.length;
  const problem = G.toProblem(grid);
  const cost = new Array(n).fill(Infinity);
  const steps = new Array(n).fill(Infinity);
  cost[grid.start] = 0;
  steps[grid.start] = 0;
  const done = new Array(n).fill(false);
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (u < 0 || cost[i] < cost[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const a of problem.actions(u)) cost[a.next] = Math.min(cost[a.next], cost[u] + a.cost);
  }
  const queue = [grid.start];
  while (queue.length) {
    const u = queue.shift();
    for (const a of problem.actions(u)) {
      if (steps[a.next] === Infinity) {
        steps[a.next] = steps[u] + 1;
        queue.push(a.next);
      }
    }
  }
  const reachable = cost.filter(c => c < Infinity).length;
  return { cost: cost[grid.goal], steps: steps[grid.goal], reachable };
}

// A plan must start at S, end at G, move between neighbours and add up.
function assertValidPlan(grid, result, label) {
  const problem = G.toProblem(grid);
  assert.equal(result.path[0], grid.start, label + ': starts at S');
  assert.equal(result.path[result.path.length - 1], grid.goal, label + ': ends at G');
  assert.equal(result.steps, result.path.length - 1, label + ': steps');
  assert.equal(result.actions.length, result.steps, label + ': one action per step');
  let cost = 0;
  for (let i = 1; i < result.path.length; i++) {
    const move = problem.actions(result.path[i - 1]).find(a => a.next === result.path[i]);
    assert.ok(move, label + ': step ' + i + ' is a legal move');
    assert.equal(move.name, result.actions[i - 1], label + ': action name at step ' + i);
    cost += move.cost;
  }
  assert.equal(result.cost, cost, label + ': cost adds up');
}

const run = (name, grid, w = 1) => P.run(name, G.toProblem(grid), { heuristic: G.manhattan(grid, w) });

for (const { name, grid } of fixtures) {
  test('planners on ' + name, () => {
    const ref = reference(grid);
    const reachable = ref.cost < Infinity;
    const results = {
      bfs: run('bfs', grid),
      dfs: run('dfs', grid),
      dijkstra: run('dijkstra', grid),
      astar0: run('astar', grid, 0),
      astar1: run('astar', grid, 1),
      astar5: run('astar', grid, 5),
    };
    for (const [label, { result }] of Object.entries(results)) {
      assert.equal(result.found, reachable, label + ' finds a plan exactly when G is reachable');
      if (reachable) assertValidPlan(grid, result, label);
    }
    if (!reachable) return;
    assert.equal(results.bfs.result.steps, ref.steps, 'BFS finds the fewest steps');
    assert.equal(results.dijkstra.result.cost, ref.cost, 'Dijkstra finds the cheapest plan');
    assert.equal(results.astar0.result.cost, ref.cost, 'A* with h = 0 finds the cheapest plan');
    assert.equal(results.astar1.result.cost, ref.cost, 'A* with an admissible h finds the cheapest plan');
  });
}

test('DijkstraPlanner settles every reachable state, and notes when it first settles G', () => {
  for (const { name, grid } of fixtures) {
    const { frames } = run('dijkstra', grid);
    const ref = reference(grid);
    const expanded = new Set(frames.map(f => f.node));
    assert.equal(expanded.size, ref.reachable, name);
    const settled = frames.filter(f => f.goalSettled);
    assert.equal(settled.length, ref.cost < Infinity ? 1 : 0, name);
    if (settled.length) assert.equal(settled[0].g, ref.cost, name + ': G is settled at its cheapest cost');
  }
});

test('A* with an admissible h only expands states that A* with h = 0 also expands', () => {
  for (const { name, grid } of fixtures) {
    if (reference(grid).cost === Infinity) continue;
    const blind = new Set(run('astar', grid, 0).frames.map(f => f.node));
    for (const f of run('astar', grid, 1).frames) assert.ok(blind.has(f.node), name + ': ' + f.node);
  }
});

test('AStarPlanner can expand a state twice; DijkstraPlanner does not on grids', () => {
  const repeats = (name, w) => fixtures.reduce((sum, { grid }) => {
    const nodes = run(name, grid, w).frames.map(f => f.node);
    return sum + nodes.length - new Set(nodes).size;
  }, 0);
  assert.equal(repeats('dijkstra', 1), 0, 'a move costs what the square it enters costs, so the first route found is the cheapest');
  assert.ok(repeats('astar', 1) > 0, 'A* finds cheaper routes to states already on the open list');
});

test('the mud pond shows what the page says it shows', () => {
  const grid = G.preset('mud');
  const bfs = run('bfs', grid).result;
  const dijkstra = run('dijkstra', grid).result;
  const greedy = run('astar', grid, 5).result;
  assert.ok(bfs.steps < dijkstra.steps && bfs.cost > dijkstra.cost, 'BFS takes fewer steps through mud but pays more');
  assert.ok(greedy.cost > dijkstra.cost, 'A* with w = 5 overestimates and returns a costlier plan');
  assert.ok(run('astar', grid, 5).frames.length < run('astar', grid, 1).frames.length, 'w = 5 expands fewer states than w = 1');
});

test('DFS backtracks all the way out when G is unreachable', () => {
  const grid = fixtures.find(f => f.name === 'walled-off').grid;
  const { frames, result } = run('dfs', grid);
  assert.equal(result.found, false);
  const last = frames[frames.length - 1];
  assert.equal(last.type, 'backtrack');
  assert.equal(last.node, grid.start);
  assert.equal(last.open, 0);
  const enters = frames.filter(f => f.type === 'enter').length;
  const backs = frames.filter(f => f.type === 'backtrack').length;
  assert.equal(enters, backs, 'every square entered is backed out of');
});

test('start on the goal gives an empty plan', () => {
  const grid = G.parse('S.G');
  grid.goal = grid.start;
  for (const name of P.names) {
    const { result } = run(name, grid);
    assert.deepEqual(result, { found: true, path: [grid.start], actions: [], steps: 0, cost: 0 }, name);
  }
});

test('BFS stops as soon as it generates G', () => {
  const grid = G.parse('S.G');
  const { frames, result } = run('bfs', grid);
  assert.equal(frames.length, 2, 'expands S, then the middle square, which generates G');
  assert.equal(frames[1].goal, true);
  assert.equal(result.steps, 2);
});

test('maps round-trip through text', () => {
  for (const { name, grid } of fixtures) {
    const again = G.parse(G.stringify(grid));
    assert.deepEqual(Array.from(again.cells), Array.from(grid.cells), name);
    assert.equal(again.start, grid.start, name);
    assert.equal(again.goal, grid.goal, name);
  }
  for (const p of G.PRESETS) {
    const grid = G.preset(p.id);
    assert.equal(grid.cols, G.COLS, p.id);
    assert.equal(grid.rows, G.ROWS, p.id);
  }
});
