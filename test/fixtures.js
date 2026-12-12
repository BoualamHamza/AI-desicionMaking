// Maps shared by the planner tests and the Java cross-check.
const G = require('../visualizers/js/grid-world.js');

function randomGrid(seed) {
  const rand = G.rng(seed);
  const grid = G.create(G.COLS, G.ROWS);
  for (let i = 0; i < grid.cells.length; i++) {
    const r = rand();
    grid.cells[i] = r < 0.25 ? G.WALL : r < 0.4 ? G.MUD : G.GROUND;
  }
  grid.start = Math.floor(rand() * grid.cells.length);
  do grid.goal = Math.floor(rand() * grid.cells.length); while (grid.goal === grid.start);
  grid.cells[grid.start] = G.GROUND;
  grid.cells[grid.goal] = G.GROUND;
  return grid;
}

const walledOff = G.parse(`
  .........
  ..S...###
  ......#G#
  ......###`);

const fixtures = [
  ...G.PRESETS.map(p => ({ name: p.id, grid: G.preset(p.id) })),
  { name: 'walled-off', grid: walledOff },
  ...[11, 12, 13].map(seed => ({ name: 'maze-' + seed, grid: G.maze(G.COLS, G.ROWS, seed) })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map(seed => ({ name: 'random-' + seed, grid: randomGrid(seed) })),
];

module.exports = { fixtures };
