const { test } = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../visualizers/js/queens.js');
const S = require('../visualizers/js/csp-solvers.js');
const { fixtures } = require('./queens-fixtures.js');

// Independent reference: every solution, in lexicographic order of rows.
function allSolutions(b) {
  const n = b.n;
  const out = [];
  const rows = [];
  const fits = (c, r) => {
    if ((b.pins[c] >= 0 && b.pins[c] !== r) || b.blocked[r * n + c]) return false;
    for (let i = 0; i < c; i++) if (rows[i] === r || Math.abs(rows[i] - r) === c - i) return false;
    return true;
  };
  (function place(c) {
    if (c === n) {
      out.push(rows.slice());
      return;
    }
    for (let r = 0; r < n; r++) {
      if (!fits(c, r)) continue;
      rows[c] = r;
      place(c + 1);
    }
  })(0);
  return out;
}

const run = (name, b) => S.solve(name, Q.toCsp(b));
const count = (frames, type) => frames.filter(f => f.type === type).length;

for (const { name, board } of fixtures) {
  test('solvers on ' + name, () => {
    const solutions = allSolutions(board);
    const runs = Object.fromEntries(S.names.map(s => [s, run(s, board)]));
    for (const [s, { result }] of Object.entries(runs)) {
      assert.equal(result.aborted, false, s);
      assert.equal(result.found, solutions.length > 0, s + ' finds a solution exactly when one exists');
      if (result.found) assert.ok(Q.isSolution(board, result.solution), s + ' returns a valid solution');
    }
    if (!solutions.length) return;
    assert.deepEqual(runs.backtrack.result.solution, solutions[0], 'backtracking returns the first solution in row order');
    assert.deepEqual(runs.mac.result.solution, solutions[0], 'MAC with the same order finds the same solution, it just skips dead branches');
  });
}

test('MAC never places a queen that clashes, and tries no more assignments than backtracking', () => {
  for (const { name, board } of fixtures) {
    const bt = run('backtrack', board).frames;
    for (const s of ['mac', 'macMrv']) {
      const f = run(s, board).frames;
      assert.equal(count(f, 'conflict'), 0, name + ' ' + s);
    }
    assert.ok(count(run('mac', board).frames, 'assign') <= count(bt, 'assign'), name);
  }
});

test('MACSolver as written prunes nothing but unary constraints', () => {
  for (const { name, board } of fixtures) {
    const prunes = run('macAsWritten', board).frames.filter(f => f.type === 'prune');
    assert.ok(prunes.every(f => f.by === -1), name);
  }
  const eight = Q.preset('eight');
  assert.ok(count(run('macAsWritten', eight).frames, 'assign') > count(run('backtrack', eight).frames, 'assign'),
    'on 8 queens its rotating column order makes it try more assignments than backtracking');
});

test('smallest domain first takes the pinned columns first', () => {
  const b = Q.preset('trap');
  const first = run('macMrv', b).frames.find(f => f.type === 'assign');
  assert.ok(b.pins[first.var] >= 0, 'first assignment is in a pinned column');
});

test('every assignment is later undone, rejected or part of the solution', () => {
  for (const { name, board } of fixtures) {
    for (const s of S.names) {
      const { frames, result } = run(s, board);
      const placed = count(frames, 'assign') - count(frames, 'conflict') - count(frames, 'undo');
      assert.equal(placed, result.found ? board.n : 0, name + ' ' + s);
    }
  }
});

test('constraint checks only go up', () => {
  for (const s of S.names) {
    const { frames } = run(s, Q.preset('eight'));
    for (let i = 1; i < frames.length; i++) assert.ok(frames[i].checks >= frames[i - 1].checks, s + ' frame ' + i);
  }
});

test('a search over the limit stops and says so', () => {
  const { frames, result } = S.solve('backtrack', Q.toCsp(Q.preset('trap')), { maxFrames: 100 });
  assert.equal(result.aborted, true);
  assert.equal(frames.length, 100);
  assert.equal(S.solve('backtrack', Q.toCsp(Q.preset('trap')), { maxChecks: 50 }).result.aborted, true);
});

test('boards round-trip through text', () => {
  for (const { name, board } of fixtures) {
    const again = Q.parse(Q.stringify(board));
    assert.deepEqual(Array.from(again.pins), Array.from(board.pins), name);
    assert.deepEqual(Array.from(again.blocked), Array.from(board.blocked), name);
  }
});
