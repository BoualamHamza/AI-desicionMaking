/*
 * JavaScript ports of the planners in src/planning/.
 *
 * Each planner follows its Java class step for step (same data structures,
 * same goal tests, same tie-breaking) so the visualizer shows what the Java
 * code actually does. The one difference is the problem interface: instead
 * of scanning a Set<Action> and calling isApplicable() on each one, a problem
 * hands back the applicable actions for a state directly.
 *
 *   problem = {
 *     start,                 // initial state
 *     key(state),            // hashable id (Java compares Map<Variable,Object> by value)
 *     actions(state),        // [{ name, cost, next }] for the applicable actions, in order
 *     isGoal(state),         // Goal.isSatisfiedBy
 *   }
 *
 * Planners are generators. They yield one frame per step so the page can
 * replay the search, and return the result:
 *
 *   { found, path: [keys from start to goal], actions: [names], steps, cost }
 *
 * Frames:
 *   { type: 'expand', node, g, h?, f?, added: [keys], open, goal?, goalSettled? }
 *   { type: 'enter', node, depth, open }      (DFS)
 *   { type: 'backtrack', node, depth, open }  (DFS)
 * `open` is the size of the open list (queue, stack or list) after the step.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Planners = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function notFound() {
    return { found: false, path: [], actions: [], steps: 0, cost: 0 };
  }

  // Follow father links back from the goal, like BFSPlanner.getBfsPlan
  // and DijkstraPlanner.get_dijkstra_plan.
  function rebuild(father, via, goalKey) {
    const path = [];
    const actions = [];
    let cost = 0;
    for (let k = goalKey; k !== null; k = father.get(k)) {
      path.push(k);
      const a = via.get(k);
      if (a) {
        actions.push(a.name);
        cost += a.cost;
      }
    }
    path.reverse();
    actions.reverse();
    return { found: true, path, actions, steps: actions.length, cost };
  }

  // First index holding the strictly smallest value: the loop in
  // AStarPlanner.argmin and DijkstraPlanner.argmin, so ties go to the
  // state that entered the open list first.
  function argmin(list, value) {
    let best = -1;
    let min = Infinity;
    for (let i = 0; i < list.length; i++) {
      const v = value.get(list[i]);
      if (v < min) {
        min = v;
        best = i;
      }
    }
    return best;
  }

  // BFSPlanner: FIFO queue, closed set, goal test when a state is generated.
  function* bfs(problem) {
    const K = problem.key;
    const s0 = problem.start;
    const k0 = K(s0);
    const father = new Map([[k0, null]]);
    const via = new Map();
    const depth = new Map([[k0, 0]]);
    const closed = new Set([k0]);
    const queue = [s0];
    const inQueue = new Set([k0]);
    let head = 0;

    if (problem.isGoal(s0)) return rebuild(father, via, k0);

    while (head < queue.length) {
      const cur = queue[head++];
      const ck = K(cur);
      inQueue.delete(ck);
      closed.add(ck);
      const added = [];
      let goalKey = null;
      for (const a of problem.actions(cur)) {
        const nk = K(a.next);
        if (closed.has(nk) || inQueue.has(nk)) continue;
        father.set(nk, ck);
        via.set(nk, a);
        depth.set(nk, depth.get(ck) + 1);
        added.push(nk);
        if (problem.isGoal(a.next)) {
          goalKey = nk;
          break;
        }
        queue.push(a.next);
        inQueue.add(nk);
      }
      yield { type: 'expand', node: ck, g: depth.get(ck), added, open: queue.length - head, goal: goalKey !== null };
      if (goalKey !== null) return rebuild(father, via, goalKey);
    }
    return notFound();
  }

  // DFSPlanner: recursive, goal test on entry, one closed set for the whole
  // search (a state is never revisited, even after backtracking).
  function* dfs(problem) {
    const K = problem.key;
    const s0 = problem.start;
    const closed = new Set([K(s0)]);
    const path = [K(s0)];
    const plan = [];

    function* visit(state, depth) {
      const k = K(state);
      yield { type: 'enter', node: k, depth, open: path.length };
      if (problem.isGoal(state)) return true;
      for (const a of problem.actions(state)) {
        const nk = K(a.next);
        if (closed.has(nk)) continue;
        plan.push(a);
        closed.add(nk);
        path.push(nk);
        if (yield* visit(a.next, depth + 1)) return true;
        plan.pop();
        path.pop();
      }
      yield { type: 'backtrack', node: k, depth, open: path.length - 1 };
      return false;
    }

    if (!(yield* visit(s0, 0))) return notFound();
    const cost = plan.reduce((sum, a) => sum + a.cost, 0);
    return { found: true, path: path.slice(), actions: plan.map(a => a.name), steps: plan.length, cost };
  }

  // DijkstraPlanner: lowest g first, no closed set. It does not stop at the
  // goal: it empties the open list, then returns the cheapest goal it saw.
  function* dijkstra(problem) {
    const K = problem.key;
    const s0 = problem.start;
    const k0 = K(s0);
    const father = new Map([[k0, null]]);
    const via = new Map();
    const dist = new Map([[k0, 0]]);
    const states = new Map([[k0, s0]]);
    const open = [k0];
    const goals = [];

    while (open.length) {
      const ck = open.splice(argmin(open, dist), 1)[0];
      const cur = states.get(ck);
      let goalSettled = false;
      if (problem.isGoal(cur)) {
        goalSettled = goals.length === 0;
        goals.push(ck);
      }
      const added = [];
      for (const a of problem.actions(cur)) {
        const nk = K(a.next);
        if (!dist.has(nk)) dist.set(nk, Infinity);
        const g = dist.get(ck) + a.cost;
        if (dist.get(nk) > g) {
          dist.set(nk, g);
          father.set(nk, ck);
          via.set(nk, a);
          states.set(nk, a.next);
          open.push(nk);
          added.push(nk);
        }
      }
      yield { type: 'expand', node: ck, g: dist.get(ck), added, open: open.length, goalSettled };
    }
    if (!goals.length) return notFound();
    return rebuild(father, via, goals[argmin(goals, dist)]);
  }

  // AStarPlanner: lowest f = g + h first, goal test when a state is taken
  // from the open list, no closed set (a state re-enters the open list when
  // a cheaper route to it turns up).
  function* astar(problem, options) {
    const h = (options && options.heuristic) || (() => 0);
    const K = problem.key;
    const s0 = problem.start;
    const k0 = K(s0);
    const father = new Map([[k0, null]]);
    const via = new Map();
    const dist = new Map([[k0, 0]]);
    const value = new Map([[k0, h(s0)]]);
    const states = new Map([[k0, s0]]);
    const open = [k0];

    while (open.length) {
      const i = argmin(open, value);
      const ck = open[i];
      const cur = states.get(ck);
      const g = dist.get(ck);
      const hc = h(cur);
      if (problem.isGoal(cur)) {
        yield { type: 'expand', node: ck, g, h: hc, f: value.get(ck), added: [], open: open.length, goal: true };
        return rebuild(father, via, ck);
      }
      open.splice(i, 1);
      const added = [];
      for (const a of problem.actions(cur)) {
        const nk = K(a.next);
        if (!dist.has(nk)) dist.set(nk, Infinity);
        const ng = g + a.cost;
        if (dist.get(nk) > ng) {
          dist.set(nk, ng);
          value.set(nk, ng + h(a.next));
          father.set(nk, ck);
          via.set(nk, a);
          states.set(nk, a.next);
          open.push(nk);
          added.push(nk);
        }
      }
      yield { type: 'expand', node: ck, g, h: hc, f: value.get(ck), added, open: open.length };
    }
    return notFound();
  }

  const PLANNERS = { bfs, dfs, dijkstra, astar };

  // Run a planner to the end and keep every frame.
  function run(name, problem, options) {
    const planner = PLANNERS[name];
    if (!planner) throw new Error('Unknown planner: ' + name);
    const limit = (options && options.maxFrames) || 1e6;
    const gen = planner(problem, options);
    const frames = [];
    let step = gen.next();
    while (!step.done) {
      frames.push(step.value);
      if (frames.length > limit) throw new Error(name + ' exceeded ' + limit + ' steps');
      step = gen.next();
    }
    return { frames, result: step.value };
  }

  return { bfs, dfs, dijkstra, astar, run, names: Object.keys(PLANNERS) };
});
