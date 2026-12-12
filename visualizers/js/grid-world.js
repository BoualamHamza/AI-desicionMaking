/*
 * The grid world as a planning problem.
 *
 * In the terms of src/planning: one variable `pos` whose value is a square;
 * each move is a BasicAction with precondition pos = a, effect pos = b and
 * cost 1 (5 when b is mud); the goal is BasicGoal(pos = G).
 *
 * Maps are written as text, one row per line:
 *   .  ground (cost 1)   ~  mud (cost 5)   #  wall   S  start   G  goal
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GridWorld = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GROUND = 0;
  const WALL = 1;
  const MUD = 2;
  const COST = [1, Infinity, 5];
  const COLS = 25;
  const ROWS = 15;

  // Fixed action order. In Java the order comes from a HashSet<Action>.
  const MOVES = [
    { name: 'up', dx: 0, dy: -1 },
    { name: 'right', dx: 1, dy: 0 },
    { name: 'down', dx: 0, dy: 1 },
    { name: 'left', dx: -1, dy: 0 },
  ];

  function create(cols, rows) {
    const mid = Math.floor(rows / 2);
    return { cols, rows, cells: new Uint8Array(cols * rows), start: mid * cols + 2, goal: mid * cols + cols - 3 };
  }

  function clone(grid) {
    return { cols: grid.cols, rows: grid.rows, cells: grid.cells.slice(), start: grid.start, goal: grid.goal };
  }

  function parse(text) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const rows = lines.length;
    const cols = lines[0].length;
    const grid = { cols, rows, cells: new Uint8Array(cols * rows), start: -1, goal: -1 };
    lines.forEach((line, y) => {
      if (line.length !== cols) throw new Error('Row ' + y + ' has ' + line.length + ' squares, expected ' + cols);
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const ch = line[x];
        if (ch === '#') grid.cells[i] = WALL;
        else if (ch === '~') grid.cells[i] = MUD;
        else if (ch === 'S') grid.start = i;
        else if (ch === 'G') grid.goal = i;
        else if (ch !== '.') throw new Error('Unknown square "' + ch + '"');
      }
    });
    if (grid.start < 0 || grid.goal < 0) throw new Error('A map needs one S and one G');
    return grid;
  }

  function stringify(grid) {
    const out = [];
    for (let y = 0; y < grid.rows; y++) {
      let line = '';
      for (let x = 0; x < grid.cols; x++) {
        const i = y * grid.cols + x;
        line += i === grid.start ? 'S' : i === grid.goal ? 'G' : '.#~'[grid.cells[i]];
      }
      out.push(line);
    }
    return out.join('\n');
  }

  function toProblem(grid) {
    const { cols, rows, cells } = grid;
    const actions = s => {
      const x = s % cols;
      const y = (s - x) / cols;
      const out = [];
      for (const m of MOVES) {
        const nx = x + m.dx;
        const ny = y + m.dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const n = ny * cols + nx;
        if (cells[n] === WALL) continue;
        out.push({ name: m.name, cost: COST[cells[n]], next: n });
      }
      return out;
    };
    return { start: grid.start, key: s => s, actions, isGoal: s => s === grid.goal };
  }

  // w × Manhattan distance to the goal. With w <= 1 it never overestimates,
  // because every move costs at least 1.
  function manhattan(grid, weight) {
    const gx = grid.goal % grid.cols;
    const gy = (grid.goal - gx) / grid.cols;
    return s => {
      const x = s % grid.cols;
      const y = (s - x) / grid.cols;
      return weight * (Math.abs(x - gx) + Math.abs(y - gy));
    };
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Carve a maze with a randomized depth-first walk, then open a few extra
  // gaps (so there is more than one route) and drop in some mud.
  function maze(cols, rows, seed) {
    const rand = rng(seed);
    const grid = { cols, rows, cells: new Uint8Array(cols * rows).fill(WALL), start: cols + 1, goal: (rows - 2) * cols + cols - 2 };
    const at = (x, y) => y * cols + x;
    const stack = [[1, 1]];
    grid.cells[at(1, 1)] = GROUND;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const next = [[0, -2], [2, 0], [0, 2], [-2, 0]]
        .map(([dx, dy]) => [x + dx, y + dy, dx / 2, dy / 2])
        .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid.cells[at(nx, ny)] === WALL);
      if (!next.length) {
        stack.pop();
        continue;
      }
      const [nx, ny, hx, hy] = next[Math.floor(rand() * next.length)];
      grid.cells[at(x + hx, y + hy)] = GROUND;
      grid.cells[at(nx, ny)] = GROUND;
      stack.push([nx, ny]);
    }
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = at(x, y);
        const between = (x % 2 === 0) !== (y % 2 === 0);
        if (grid.cells[i] === WALL && between && rand() < 0.12) grid.cells[i] = GROUND;
        else if (grid.cells[i] === GROUND && i !== grid.start && i !== grid.goal && rand() < 0.08) grid.cells[i] = MUD;
      }
    }
    return grid;
  }

  const PRESETS = [
    {
      id: 'mud',
      name: 'Mud pond',
      map: `
        .........................
        .........................
        .........................
        ........~~~~~~~~~........
        ........~~~~~~~~~........
        ........~~~~~~~~~........
        ........~~~~~~~~~........
        ...S....~~~~~~~~~....G...
        ........~~~~~~~~~........
        ........~~~~~~~~~........
        ........~~~~~~~~~........
        ........~~~~~~~~~........
        .........................
        .........................
        .........................`,
    },
    {
      id: 'trap',
      name: 'Dead end',
      map: `
        .........................
        .........................
        .........................
        ..........#######........
        ................#........
        ................#........
        ................#........
        ....S...........#....G...
        ................#........
        ................#........
        ................#........
        ..........#######........
        .........................
        .........................
        .........................`,
    },
    {
      id: 'gap',
      name: 'Wall with a gap',
      map: `
        ............#............
        ............#............
        ............#............
        ....S.......#.......G....
        ............#............
        ............#............
        ............#............
        ............#............
        ............#............
        ............#............
        ............#............
        ............#............
        .........................
        .........................
        .........................`,
    },
    { id: 'maze', name: 'Maze', seed: 7 },
    {
      id: 'open',
      name: 'Open field',
      map: `
        .........................
        .........................
        .........................
        .........................
        .........................
        .........................
        .........................
        ...S.................G...
        .........................
        .........................
        .........................
        .........................
        .........................
        .........................
        .........................`,
    },
  ];

  function preset(id) {
    const p = PRESETS.find(q => q.id === id) || PRESETS[0];
    return p.map ? parse(p.map) : maze(COLS, ROWS, p.seed);
  }

  return {
    GROUND, WALL, MUD, COST, COLS, ROWS, MOVES, PRESETS,
    create, clone, parse, stringify, toProblem, manhattan, maze, preset, rng,
  };
});
