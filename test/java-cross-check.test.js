// Runs the Java planners in src/planning on the same maps as the JavaScript
// ports and checks that they agree. Plans can differ where several are
// equally good (Java breaks ties in HashSet order), so the check compares
// what is fixed: whether a plan exists, BFS's step count, and the cost from
// Dijkstra and from A* with h = 0 and h = Manhattan.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const G = require('../visualizers/js/grid-world.js');
const P = require('../visualizers/js/planners.js');
const { fixtures } = require('./fixtures.js');

const root = path.join(__dirname, '..');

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

function summary(result) {
  return result.found ? { found: true, steps: result.steps, cost: result.cost } : { found: false };
}

test('Java planners and their JavaScript ports agree', { skip: !hasJava() && 'needs javac and java' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'planning-cross-check-'));
  try {
    const sources = [...javaFiles(path.join(root, 'src')), path.join(__dirname, 'java', 'GridCrossCheck.java')];
    execFileSync('javac', ['-nowarn', '-d', tmp, ...sources], { stdio: ['ignore', 'ignore', 'pipe'] });
    const input = path.join(tmp, 'grids.txt');
    fs.writeFileSync(input, fixtures.map(f => 'grid ' + f.name + '\n' + G.stringify(f.grid) + '\n').join('\n'));
    const out = execFileSync('java', ['-Xss16m', '-cp', tmp, 'GridCrossCheck', input], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

    const java = {};
    for (const line of out.trim().split('\n')) {
      const [grid, planner, status, steps, cost] = line.trim().split(/\s+/);
      assert.notEqual(status, 'invalid', 'Java ' + planner + ' returned an invalid plan on ' + grid);
      java[grid + ' ' + planner] = status === 'found' ? { found: true, steps: +steps, cost: +cost } : { found: false };
    }

    for (const { name, grid } of fixtures) {
      const js = planner => summary(P.run(planner === 'dfs' || planner === 'bfs' || planner === 'dijkstra' ? planner : 'astar',
        G.toProblem(grid), { heuristic: G.manhattan(grid, planner.startsWith('astar') ? +planner.slice(5) : 1) }).result);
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
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
