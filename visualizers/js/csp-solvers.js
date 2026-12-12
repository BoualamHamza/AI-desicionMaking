/*
 * JavaScript ports of the solvers in src/csp/.
 *
 *   csp = {
 *     vars: [{ name, domain: [values] }],
 *     constraints: [{ scope: [i] or [i, j], test(a, b), kind }],
 *   }
 *
 * A constraint's test gets the values of its scope, in scope order.
 *
 * Solvers are generators that yield one frame per step and return
 *   { found, solution: [value per variable] | null, aborted }
 *
 * Frames (`checks` is the running count of constraint evaluations):
 *   { type: 'assign', var, value, narrow }   narrow: the solver shrinks the
 *                                            variable's domain to { value }
 *   { type: 'conflict', var, value, with, kind }   isConsistent failed; the
 *                                            assignment is dropped (with = -1
 *                                            for a unary constraint)
 *   { type: 'undo', var, value }            everything below this value failed
 *   { type: 'backtrack', var }              no values left for var
 *   { type: 'prune', var, values, by }      arc or node consistency removed
 *                                            values (by = -1: a unary constraint)
 *   { type: 'wipeout', var }                var's domain is empty
 *
 * Solvers:
 *   backtrack     BacktrackSolver.bt_solve, as written
 *   macAsWritten  MACSolver, as written (see the note on that function)
 *   mac           MACSolver with arc consistency working as intended
 *   macMrv        HeuristicMACSolver with DomainSizeVariableHeuristic(false)
 *                 and values in order, arc consistency working as intended
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CspSolvers = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  class Abort extends Error {}

  function setup(csp, options) {
    const n = csp.vars.length;
    const unary = Array.from({ length: n }, () => []);
    const binary = new Map();
    for (const c of csp.constraints) {
      if (c.scope.length === 1) unary[c.scope[0]].push(c);
      else if (c.scope.length === 2) {
        const [i, j] = c.scope;
        for (const key of [i + ',' + j, j + ',' + i]) {
          if (!binary.has(key)) binary.set(key, []);
          binary.get(key).push(c);
        }
      } else throw new Error('Only unary and binary constraints are supported');
    }
    const limit = (options && options.maxChecks) || 5e6;
    const ctx = { csp, n, unary, binary, checks: 0 };
    // Every constraint evaluation goes through here, so work is counted
    // the same way for every solver.
    ctx.sat = (c, values) => {
      if (++ctx.checks > limit) throw new Abort();
      return c.test(...c.scope.map(v => values[v]));
    };
    return ctx;
  }

  // AbstractSolver.isConsistent: every constraint whose scope is fully
  // assigned must hold. Returns the first broken constraint, or null.
  function broken(ctx, assign) {
    for (const c of ctx.csp.constraints) {
      if (c.scope.every(v => assign[v] !== undefined) && !ctx.sat(c, assign)) return c;
    }
    return null;
  }

  function conflictFrame(x, value, c) {
    const other = c.scope.length === 2 ? (c.scope[0] === x ? c.scope[1] : c.scope[0]) : -1;
    return { type: 'conflict', var: x, value, with: other, kind: c.kind };
  }

  // ArcConsistency.revise: remove the values of xi that no value of xj
  // supports on every constraint between them. Returns the removed values.
  function revise(ctx, xi, di, xj, dj) {
    const cs = ctx.binary.get(xi + ',' + xj) || [];
    const removed = [];
    const values = [];
    for (const v1 of di) {
      let viable = false;
      for (const v2 of dj) {
        values[xi] = v1;
        values[xj] = v2;
        if (cs.every(c => ctx.sat(c, values))) {
          viable = true;
          break;
        }
      }
      if (!viable) removed.push(v1);
    }
    for (const v of removed) di.delete(v);
    return removed;
  }

  // ArcConsistency.enforceNodeConsistency on the domains in D.
  function* nodeConsistency(ctx, D) {
    for (let x = 0; x < ctx.n; x++) {
      const removed = [];
      for (const v of D[x]) {
        const values = [];
        values[x] = v;
        let ok = true;
        for (const c of ctx.unary[x]) if (!ctx.sat(c, values)) ok = false;
        if (!ok) removed.push(v);
      }
      if (removed.length) {
        for (const v of removed) D[x].delete(v);
        yield { type: 'prune', var: x, values: removed, by: -1 };
      }
    }
  }

  // ArcConsistency.ac1, revising the domains in D (the Java revises each
  // variable's own getDomain() instead) and stopping at the first empty
  // domain. Returns the index of an emptied variable, or -1.
  function* ac1(ctx, D) {
    yield* nodeConsistency(ctx, D);
    for (let x = 0; x < ctx.n; x++) if (!D[x].size) return x;
    let change;
    do {
      change = false;
      for (let xi = 0; xi < ctx.n; xi++) {
        for (let xj = 0; xj < ctx.n; xj++) {
          if (xi === xj) continue;
          const removed = revise(ctx, xi, D[xi], xj, D[xj]);
          if (!removed.length) continue;
          change = true;
          yield { type: 'prune', var: xi, values: removed, by: xj };
          if (!D[xi].size) return xi;
        }
      }
    } while (change);
    return -1;
  }

  function stamp(ctx, frame) {
    frame.checks = ctx.checks;
    return frame;
  }

  function run(ctx, body) {
    const gen = body();
    return (function* () {
      try {
        let step = gen.next();
        while (!step.done) {
          yield stamp(ctx, step.value);
          step = gen.next();
        }
        const solution = step.value;
        return { found: !!solution, solution: solution ? ctx.csp.vars.map((_, i) => solution[i]) : null, aborted: false };
      } catch (e) {
        if (e instanceof Abort) return { found: false, solution: null, aborted: true };
        throw e;
      }
    })();
  }

  // BacktrackSolver.bt_solve: variables in order, values in domain order,
  // isConsistent on the partial assignment after each choice.
  function backtrack(csp, options) {
    const ctx = setup(csp, options);
    function* solve(assign, rest) {
      if (!rest.length) return assign;
      const x = rest[0];
      for (const v of csp.vars[x].domain) {
        const next = assign.slice();
        next[x] = v;
        yield { type: 'assign', var: x, value: v, narrow: false };
        const c = broken(ctx, next);
        if (c) {
          yield conflictFrame(x, v, c);
          continue;
        }
        const r = yield* solve(next, rest.slice(1));
        if (r) return r;
        yield { type: 'undo', var: x, value: v };
      }
      yield { type: 'backtrack', var: x };
      return null;
    }
    return run(ctx, () => solve([], csp.vars.map((_, i) => i)));
  }

  // MAC as intended: after each assignment the variable's domain is { value },
  // ac1 prunes the other domains, and a failed branch restores them.
  // pick chooses the next variable from the unassigned ones.
  function macWith(pick) {
    return function (csp, options) {
      const ctx = setup(csp, options);
      function* mac(assign, unassigned, D) {
        if (!unassigned.length) return assign;
        const empty = yield* ac1(ctx, D);
        if (empty >= 0) {
          yield { type: 'wipeout', var: empty };
          return null;
        }
        const x = pick(unassigned, D);
        const rest = unassigned.filter(v => v !== x);
        for (const v of [...D[x]]) {
          const next = assign.slice();
          next[x] = v;
          yield { type: 'assign', var: x, value: v, narrow: true };
          const c = broken(ctx, next);
          if (c) {
            yield conflictFrame(x, v, c);
            continue;
          }
          const child = D.map(d => new Set(d));
          child[x] = new Set([v]);
          const r = yield* mac(next, rest, child);
          if (r) return r;
          yield { type: 'undo', var: x, value: v };
        }
        yield { type: 'backtrack', var: x };
        return null;
      }
      return run(ctx, () => mac([], csp.vars.map((_, i) => i), csp.vars.map(v => new Set(v.domain))));
    };
  }

  // DomainSizeVariableHeuristic(false): the first variable with the
  // strictly smallest domain.
  function smallestDomain(unassigned, D) {
    let best = unassigned[0];
    for (const x of unassigned) if (D[x].size < D[best].size) best = x;
    return best;
  }

  // MACSolver, as written. Two things keep its arc consistency from doing
  // anything during the search:
  //  - ArcConsistency.ac1 revises x.getDomain(), each variable's own domain,
  //    not the search domains it is given, so only node consistency (unary
  //    constraints) reaches the domains the search uses;
  //  - the assigned variable's domain is never narrowed to its value, so the
  //    domains ac1 sees never change as queens are placed.
  // It also re-adds a variable at the end of its list after a failure, so
  // the variable order rotates. The search is backtracking plus ac1's cost.
  function macAsWritten(csp, options) {
    const ctx = setup(csp, options);
    const own = csp.vars.map(v => new Set(v.domain)); // what ac1 actually revises
    const V = csp.vars.map((_, i) => i);
    const D = csp.vars.map(v => new Set(v.domain)); // MACSolver's ED
    function* ac1AsWritten() {
      yield* nodeConsistency(ctx, D);
      for (let x = 0; x < ctx.n; x++) if (!D[x].size) return false;
      let change;
      do {
        change = false;
        for (let xi = 0; xi < ctx.n; xi++) {
          for (let xj = 0; xj < ctx.n; xj++) {
            if (revise(ctx, xi, own[xi], xj, own[xj]).length) change = true;
          }
        }
      } while (change);
      return own.every(d => d.size > 0);
    }
    function* mac(assign) {
      if (!V.length) return assign;
      if (!(yield* ac1AsWritten())) return null;
      const x = V.shift();
      for (const v of [...D[x]]) {
        const next = assign.slice();
        next[x] = v;
        yield { type: 'assign', var: x, value: v, narrow: false };
        const c = broken(ctx, next);
        if (c) {
          yield conflictFrame(x, v, c);
          continue;
        }
        const r = yield* mac(next);
        if (r) return r;
        yield { type: 'undo', var: x, value: v };
      }
      V.push(x);
      yield { type: 'backtrack', var: x };
      return null;
    }
    return run(ctx, () => mac([]));
  }

  const SOLVERS = {
    backtrack,
    mac: macWith(unassigned => unassigned[0]),
    macMrv: macWith(smallestDomain),
    macAsWritten,
  };

  function solve(name, csp, options) {
    const solver = SOLVERS[name];
    if (!solver) throw new Error('Unknown solver: ' + name);
    const limit = (options && options.maxFrames) || 4e5;
    const gen = solver(csp, options);
    const frames = [];
    let step = gen.next();
    while (!step.done) {
      frames.push(step.value);
      if (frames.length >= limit) {
        gen.return();
        return { frames, result: { found: false, solution: null, aborted: true } };
      }
      step = gen.next();
    }
    return { frames, result: step.value };
  }

  return Object.assign({ solve, names: Object.keys(SOLVERS) }, SOLVERS);
});
