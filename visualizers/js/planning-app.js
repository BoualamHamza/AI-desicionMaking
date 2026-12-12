{
  const G = window.GridWorld;
  const P = window.Planners;
  const $ = id => document.getElementById(id);

  const ALGOS = {
    bfs: { label: 'BFS', name: 'Breadth-first search', file: 'BFSPlanner.java', open: 'Queue', rule: 'Takes the oldest state in the queue.' },
    dfs: { label: 'DFS', name: 'Depth-first search', file: 'DFSPlanner.java', open: 'Stack', rule: 'Follows the first open move, backs up at dead ends.' },
    dijkstra: { label: 'Dijkstra', name: 'Dijkstra', file: 'DijkstraPlanner.java', open: 'Open list', rule: 'Takes the state with the lowest cost so far, g.' },
    astar: { label: 'A*', name: 'A*', file: 'AStarPlanner.java', open: 'Open list', rule: 'Takes the lowest f = g + h.' },
  };
  const SRC = 'https://github.com/BoualamHamza/AI-desicionMaking/blob/main/src/planning/';
  const WEIGHTS = [0, 0.5, 1, 1.5, 2, 3, 5];
  const SPEEDS = [1, 2, 5, 10, 20, 40, 80, 160, 400];
  const COLOR_KEYS = ['ground', 'line', 'wall', 'mud', 'mudline', 'seen', 'open', 'path', 'ink', 'bg', 'on-path'];
  const STORE = 'planning-grid-v1';

  const st = {
    grid: G.preset('mud'),
    preset: 'mud',
    cfg: [{ algo: 'bfs', w: 1 }, { algo: 'astar', w: 1 }, { algo: 'dijkstra', w: 1 }, { algo: 'dfs', w: 1 }],
    count: 2,
    tool: 'wall',
    speed: 4,
    t: 0,
    playing: false,
    guess: null,
  };
  const undo = [];
  let views = [];
  let colors = {};
  let raf = 0;
  let last = 0;
  let acc = 0;

  const fmt = n => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const xy = i => '(' + (i % st.grid.cols) + ', ' + Math.floor(i / st.grid.cols) + ')';
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const label = c => (c.algo === 'astar' ? 'A* (w = ' + c.w + ')' : ALGOS[c.algo].label);
  const frames = v => v.trace.frames;
  const done = v => v.applied === frames(v).length;
  const maxN = () => Math.max(0, ...views.map(v => frames(v).length));

  /* ---------- Planner runs ---------- */

  function compute(v) {
    const c = st.cfg[v.i];
    v.trace = P.run(c.algo, G.toProblem(st.grid), { heuristic: G.manhattan(st.grid, c.w) });
    const f = frames(v);
    // exp: distinct states expanded so far; rep: repeat expansions so far.
    // AStarPlanner can expand a state twice (see the note under A*).
    v.exp = new Int32Array(f.length + 1);
    v.rep = new Int32Array(f.length + 1);
    v.again = new Int8Array(f.length);
    const firstG = new Map();
    f.forEach((fr, i) => {
      const counts = fr.type !== 'backtrack';
      const seen = counts && firstG.has(fr.node);
      if (seen) v.again[i] = fr.g < firstG.get(fr.node) ? 2 : 1;
      else if (counts) firstG.set(fr.node, fr.g);
      v.exp[i + 1] = v.exp[i] + (counts && !seen ? 1 : 0);
      v.rep[i + 1] = v.rep[i] + (seen ? 1 : 0);
    });
    v.settled = f.findIndex(fr => fr.goalSettled) + 1;
    v.status = new Int8Array(st.grid.cells.length);
    v.stack = [];
    v.applied = 0;
  }

  function seek(v, t) {
    const target = Math.min(t, frames(v).length);
    if (target < v.applied) {
      v.status.fill(0);
      v.stack = [];
      v.applied = 0;
    }
    while (v.applied < target) {
      const f = frames(v)[v.applied++];
      if (f.type === 'enter') {
        v.status[f.node] = 2;
        v.stack.push(f.node);
      } else if (f.type === 'backtrack') {
        v.stack.pop();
      } else {
        v.status[f.node] = 2;
        for (const k of f.added) v.status[k] = 1;
      }
    }
  }

  function recompute() {
    const atEnd = st.t > 0 && st.t >= maxN();
    views.forEach(compute);
    st.t = atEnd ? maxN() : 0;
    if (!atEnd) pause();
    st.guess = null;
    refresh();
    save();
  }

  /* ---------- Drawing ---------- */

  function readColors() {
    for (const el of $('swatches').children) colors[el.dataset.k] = getComputedStyle(el).color;
  }

  function draw(v) {
    const cv = v.canvas;
    const g = st.grid;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const ctx = v.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw = w / g.cols;
    const ch = h / g.rows;
    const onStack = new Uint8Array(g.cells.length);
    for (const k of v.stack) onStack[k] = 1;

    ctx.fillStyle = colors.ground;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < g.cells.length; i++) {
      const cell = g.cells[i];
      if (cell === G.WALL) continue;
      const x = (i % g.cols) * cw;
      const y = Math.floor(i / g.cols) * ch;
      const s = onStack[i] ? 1 : v.status[i];
      if (cell === G.MUD) {
        ctx.fillStyle = colors.mud;
        ctx.fillRect(x, y, cw, ch);
      }
      if (s) {
        ctx.globalAlpha = cell === G.MUD ? 0.75 : 1;
        ctx.fillStyle = s === 2 ? colors.seen : colors.open;
        ctx.fillRect(x, y, cw, ch);
        ctx.globalAlpha = 1;
      }
      if (cell === G.MUD) {
        ctx.strokeStyle = colors.mudline;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (const k of [0.3, 0.75]) {
          ctx.moveTo(x + cw * k, y + ch * 0.15);
          ctx.lineTo(x + cw * (k - 0.25), y + ch * 0.85);
        }
        ctx.stroke();
      }
    }

    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < g.cols; x++) {
      ctx.moveTo(Math.round(x * cw) + 0.5, 0);
      ctx.lineTo(Math.round(x * cw) + 0.5, h);
    }
    for (let y = 1; y < g.rows; y++) {
      ctx.moveTo(0, Math.round(y * ch) + 0.5);
      ctx.lineTo(w, Math.round(y * ch) + 0.5);
    }
    ctx.stroke();

    ctx.fillStyle = colors.wall;
    for (let i = 0; i < g.cells.length; i++) {
      if (g.cells[i] !== G.WALL) continue;
      ctx.fillRect(Math.floor((i % g.cols) * cw), Math.floor(Math.floor(i / g.cols) * ch), Math.ceil(cw) + 1, Math.ceil(ch) + 1);
    }

    const centre = i => [((i % g.cols) + 0.5) * cw, (Math.floor(i / g.cols) + 0.5) * ch];
    const r = v.trace.result;
    if (done(v) && r.found && r.path.length > 1) {
      ctx.strokeStyle = colors.path;
      ctx.lineWidth = Math.max(3, cw * 0.26);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      r.path.forEach((k, j) => {
        const [px, py] = centre(k);
        if (j) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.stroke();
    } else if (v.applied) {
      const node = frames(v)[v.applied - 1].node;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 2.5;
      ctx.strokeRect((node % g.cols) * cw + 1.5, Math.floor(node / g.cols) * ch + 1.5, cw - 3, ch - 3);
    }

    const rad = Math.min(cw, ch) * 0.42;
    ctx.font = '700 ' + Math.round(rad * 1.15) + 'px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [k, fill, text, letter] of [[g.start, colors.ink, colors.bg, 'S'], [g.goal, colors.path, colors['on-path'], 'G']]) {
      const [px, py] = centre(k);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = text;
      ctx.fillText(letter, px, py + 1);
    }
  }

  /* ---------- Text ---------- */

  function say(v) {
    const c = st.cfg[v.i];
    const f = frames(v);
    const r = v.trace.result;
    if (done(v)) {
      if (!r.found) {
        return c.algo === 'dfs'
          ? 'DFS backed all the way out to S: the goal cannot be reached.'
          : 'No plan: every reachable square was expanded and G was never reached.';
      }
      let s = 'Done after expanding ' + plural(v.exp[f.length], 'state') + ': a plan of ' + plural(r.steps, 'step') + ' costing ' + r.cost + '.';
      if (v.rep[f.length]) s += ' Plus ' + plural(v.rep[f.length], 'repeat expansion') + '.';
      if (c.algo === 'bfs' && r.cost > r.steps) s += ' Fewest steps, but BFS ignores cost, so it wades through mud.';
      if (c.algo === 'dijkstra' && v.settled) s += ' G was settled at step ' + v.settled + ', where a textbook Dijkstra would have stopped.';
      if (c.algo === 'dfs') s += ' DFS keeps the first route it stumbles on.';
      return s;
    }
    if (!v.applied) {
      if (c.algo === 'bfs') return 'Ready. The queue holds only the start, S.';
      if (c.algo === 'dfs') return 'Ready. DFS starts at S and always tries up, right, down, then left.';
      if (c.algo === 'dijkstra') return 'Ready. The open list holds only S, with cost g = 0.';
      const h = G.manhattan(st.grid, c.w)(st.grid.start);
      return 'Ready. The open list holds only S, with f = g + h = 0 + ' + fmt(h) + '.';
    }
    const fr = f[v.applied - 1];
    const at = xy(fr.node);
    const again = v.again[v.applied - 1] === 2
      ? ' ' + at + ' was expanded before, but a cheaper route to it turned up, so it goes back through it.'
      : v.again[v.applied - 1] === 1
        ? ' ' + at + ' was expanded before: AStarPlanner adds a second copy to the open list instead of updating the first, and this is that copy.'
        : '';
    const news = n => (n ? (c.algo === 'bfs' ? 'Added ' + plural(n, 'new neighbour') + ' to the back.' : 'Found cheaper routes to ' + plural(n, 'neighbour') + '.') : 'Nothing new to add.');
    if (fr.type === 'enter') return fr.depth ? 'Stepped to ' + at + ', depth ' + fr.depth + '.' : 'Start at S.';
    if (fr.type === 'backtrack') return 'Dead end at ' + at + ': every neighbour is a wall or already visited. Back up one step.';
    if (c.algo === 'bfs') {
      return 'Took ' + at + ' from the front of the queue (depth ' + fr.g + '). ' + news(fr.added.length) + (fr.goal ? ' G is one of them, so BFSPlanner stops.' : '');
    }
    if (c.algo === 'dijkstra') {
      return 'Took ' + at + ', the cheapest state so far: g = ' + fr.g + '. ' + news(fr.added.length) +
        (fr.goalSettled ? ' G is settled at cost ' + fr.g + '. A textbook Dijkstra stops here; DijkstraPlanner keeps going until the open list is empty.' : '');
    }
    return 'Took ' + at + ', the lowest f = g + h = ' + fmt(fr.g) + ' + ' + fmt(fr.h) + ' = ' + fmt(fr.f) + '. ' +
      (fr.goal ? 'It is G, so AStarPlanner stops.' : news(fr.added.length)) + again;
  }

  /* ---------- Panels ---------- */

  function panelHTML(i) {
    const opts = Object.keys(ALGOS).map(k => '<option value="' + k + '">' + ALGOS[k].name + '</option>').join('');
    return '<article class="panel">' +
      '<div class="phead">' +
      '<label class="vh" for="algo-' + i + '">Planner ' + (i + 1) + '</label>' +
      '<select id="algo-' + i + '">' + opts + '</select>' +
      '<a class="src" id="src-' + i + '" target="_blank" rel="noopener"></a>' +
      '</div>' +
      '<div class="rule"><span id="rt-' + i + '"></span>' +
      '<label class="wt" id="wt-' + i + '"><span>h weight</span>' +
      '<input type="range" id="w-' + i + '" min="0" max="' + (WEIGHTS.length - 1) + '" step="1" aria-label="Heuristic weight w">' +
      '<output id="wo-' + i + '" for="w-' + i + '"></output><span class="hint" id="wh-' + i + '"></span></label>' +
      '</div>' +
      '<canvas id="cv-' + i + '" role="img" aria-label="Grid map ' + (i + 1) + '. Click or drag to draw with the selected tool."></canvas>' +
      '<dl class="stats">' +
      '<div><dt><i class="sw seen"></i>Expanded</dt><dd id="exp-' + i + '"></dd></div>' +
      '<div><dt><i class="sw open"></i><span id="ol-' + i + '"></span></dt><dd id="open-' + i + '"></dd></div>' +
      '<div><dt><i class="sw path"></i>Plan</dt><dd id="plan-' + i + '"></dd></div>' +
      '</dl>' +
      '<p class="say" id="say-' + i + '"></p>' +
      '</article>';
  }

  function buildPanels() {
    $('panels').innerHTML = Array.from({ length: st.count }, (_, i) => panelHTML(i)).join('');
    views = Array.from({ length: st.count }, (_, i) => {
      const canvas = $('cv-' + i);
      const v = { i, canvas, ctx: canvas.getContext('2d') };
      $('algo-' + i).addEventListener('change', e => {
        st.cfg[i].algo = e.target.value;
        syncPanelHead(v);
        recompute();
      });
      $('w-' + i).addEventListener('input', e => {
        st.cfg[i].w = WEIGHTS[+e.target.value];
        syncPanelHead(v);
        recompute();
      });
      bindDrawing(canvas);
      syncPanelHead(v);
      compute(v);
      return v;
    });
    document.querySelectorAll('#count button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.count === st.count)));
  }

  function syncPanelHead(v) {
    const c = st.cfg[v.i];
    const a = ALGOS[c.algo];
    $('algo-' + v.i).value = c.algo;
    $('wt-' + v.i).hidden = c.algo !== 'astar';
    $('w-' + v.i).value = String(WEIGHTS.indexOf(c.w));
    $('wo-' + v.i).textContent = String(c.w);
    $('wh-' + v.i).textContent = c.w === 0 ? 'h ignored' : c.w <= 1 ? 'never overestimates' : 'can overestimate';
    const src = $('src-' + v.i);
    src.href = SRC + a.file;
    src.textContent = a.file;
    $('ol-' + v.i).textContent = a.open;
    $('rt-' + v.i).textContent = a.rule;
  }

  function refreshPanel(v) {
    seek(v, st.t);
    draw(v);
    const f = frames(v);
    const r = v.trace.result;
    const reps = v.rep[v.applied];
    $('exp-' + v.i).innerHTML = v.exp[v.applied] + (reps ? ' <small>+' + plural(reps, 'repeat') + '</small>' : '');
    $('open-' + v.i).textContent = String(v.applied ? f[v.applied - 1].open : 1);
    const plan = $('plan-' + v.i);
    if (!done(v)) plan.textContent = '–';
    else if (!r.found) plan.textContent = 'None';
    else plan.innerHTML = 'cost ' + r.cost + ' <small>' + plural(r.steps, 'step') + '</small>';
    $('say-' + v.i).textContent = say(v);
  }

  /* ---------- Results and guess ---------- */

  function names(list) {
    return list.length < 3 ? list.join(' and ') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  function refreshResults() {
    const rows = views.map(v => {
      const n = frames(v).length;
      return { name: label(st.cfg[v.i]), exp: v.exp[v.applied], reps: v.rep[v.applied], total: v.exp[n], done: done(v), r: v.trace.result };
    });
    const maxExp = Math.max(1, ...rows.map(r => r.total));
    const maxCost = Math.max(1, ...rows.filter(r => r.r.found).map(r => r.r.cost));
    $('rows').innerHTML = rows.map(r => {
      const shown = r.done && r.r.found;
      return '<div class="row"><div class="nm">' + r.name + '</div>' +
        '<div class="metric"><b>' + r.exp + '</b><span>states expanded' + (r.done ? '' : ' so far') + (r.reps ? ', ' + plural(r.reps, 'repeat') : '') + '</span>' +
        '<div class="track"><i style="width:' + (r.exp / maxExp * 100).toFixed(1) + '%"></i></div></div>' +
        '<div class="metric cost"><b>' + (shown ? r.r.cost : r.done ? '–' : '…') + '</b><span>' +
        (shown ? 'plan cost, ' + plural(r.r.steps, 'step') : r.done ? 'no plan' : 'plan cost') + '</span>' +
        '<div class="track"><i style="width:' + (shown ? (r.r.cost / maxCost * 100).toFixed(1) : 0) + '%"></i></div></div></div>';
    }).join('');

    let finding;
    if (rows.some(r => !r.done)) {
      finding = st.t ? 'Searching: step ' + st.t + ' of ' + maxN() : 'Press play to start the search';
    } else if (!rows.some(r => r.r.found)) {
      finding = 'G cannot be reached on this map';
    } else {
      const fewest = Math.min(...rows.map(r => r.total));
      const cheapest = Math.min(...rows.filter(r => r.r.found).map(r => r.r.cost));
      const a = [...new Set(rows.filter(r => r.total === fewest).map(r => r.name))];
      const b = [...new Set(rows.filter(r => r.r.found && r.r.cost === cheapest).map(r => r.name))];
      finding = names(a) + ' expanded the fewest states (' + fewest + ')';
      finding += a.length === b.length && a.every(x => b.includes(x))
        ? ' and found the cheapest plan (cost ' + cheapest + ')'
        : '; ' + names(b) + ' found the cheapest plan (cost ' + cheapest + ')';
    }
    $('finding').textContent = finding;
  }

  function refreshGuess() {
    const opts = views.map(v => label(st.cfg[v.i])).concat('A tie');
    const html = opts.map((o, i) =>
      '<button type="button" data-g="' + i + '" aria-pressed="' + (st.guess === i) + '">' + o + '</button>').join('');
    if ($('guessbtns').innerHTML !== html) $('guessbtns').innerHTML = html;
    const out = $('guessout');
    if (st.guess === null) {
      out.textContent = '';
      return;
    }
    const picked = opts[st.guess];
    if (views.some(v => !done(v))) {
      out.textContent = 'You picked ' + picked + '. Play to the end to find out.';
      return;
    }
    const totals = views.map(v => v.exp[frames(v).length]);
    const fewest = Math.min(...totals);
    const winners = totals.map((t, i) => (t === fewest ? i : -1)).filter(i => i >= 0);
    const right = st.guess === views.length ? winners.length > 1 : winners.length === 1 && winners[0] === st.guess;
    const tally = views.map((v, i) => opts[i] + ' ' + totals[i]).join(', ');
    out.innerHTML = '<b>' + (right ? 'Right.' : 'Not this time.') + '</b> States expanded: ' + tally + '.';
  }

  function refreshPlayer() {
    const n = maxN();
    $('play').textContent = st.playing ? 'Pause' : st.t >= n && n ? 'Replay' : 'Play';
    $('scrub').max = String(Math.max(1, n));
    $('scrub').value = String(st.t);
    $('stepout').textContent = 'Step ' + st.t + ' of ' + n;
    $('speed').value = String(st.speed);
    $('speedout').textContent = SPEEDS[st.speed] + ' steps/s';
    $('first').disabled = $('back').disabled = st.t === 0;
    $('fwd').disabled = $('last').disabled = st.t >= n;
    $('undo').disabled = !undo.length;
    document.querySelectorAll('#tools button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === st.tool)));
  }

  function refresh() {
    views.forEach(refreshPanel);
    refreshResults();
    refreshGuess();
    refreshPlayer();
  }

  /* ---------- Playback ---------- */

  function tick(now) {
    acc += ((now - last) / 1000) * SPEEDS[st.speed];
    last = now;
    const n = Math.floor(acc);
    if (n) {
      acc -= n;
      st.t = Math.min(maxN(), st.t + n);
      refresh();
    }
    if (st.t >= maxN()) {
      pause();
      return;
    }
    raf = requestAnimationFrame(tick);
  }

  function play() {
    if (st.t >= maxN()) st.t = 0;
    st.playing = true;
    last = performance.now();
    acc = 0;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
    refresh();
  }

  function pause() {
    st.playing = false;
    cancelAnimationFrame(raf);
    refreshPlayer();
  }

  function go(t) {
    pause();
    st.t = Math.max(0, Math.min(maxN(), t));
    refresh();
  }

  /* ---------- Map editing ---------- */

  function snapshot() {
    undo.push(G.clone(st.grid));
    if (undo.length > 60) undo.shift();
  }

  function markCustom() {
    st.preset = 'custom';
    $('preset').value = 'custom';
  }

  function cellAt(e, canvas) {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * st.grid.cols);
    const y = Math.floor(((e.clientY - r.top) / r.height) * st.grid.rows);
    if (x < 0 || y < 0 || x >= st.grid.cols || y >= st.grid.rows) return -1;
    return y * st.grid.cols + x;
  }

  function line(a, b) {
    const cols = st.grid.cols;
    let x0 = a % cols, y0 = Math.floor(a / cols);
    const x1 = b % cols, y1 = Math.floor(b / cols);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    const out = [];
    for (;;) {
      out.push(y0 * cols + x0);
      if (x0 === x1 && y0 === y1) return out;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function bindDrawing(canvas) {
    let stroke = null;

    const paint = (c, first) => {
      const g = st.grid;
      const m = stroke.mode;
      if (m === 'start' || m === 'goal') {
        const other = m === 'start' ? g.goal : g.start;
        if (c === other || g[m] === c || (!first && g.cells[c] === G.WALL)) return;
        g[m] = c;
        g.cells[c] = G.GROUND;
      } else {
        if (c === g.start || c === g.goal || g.cells[c] === stroke.value) return;
        g.cells[c] = stroke.value;
      }
      if (!stroke.changed) {
        stroke.changed = true;
        undo.push(stroke.before);
        if (undo.length > 60) undo.shift();
        markCustom();
      }
      recompute();
    };

    canvas.addEventListener('pointerdown', e => {
      const c = cellAt(e, canvas);
      if (c < 0 || e.button > 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const g = st.grid;
      const mode = c === g.start ? 'start' : c === g.goal ? 'goal' : st.tool;
      const value = mode === 'wall' ? (g.cells[c] === G.WALL ? G.GROUND : G.WALL)
        : mode === 'mud' ? (g.cells[c] === G.MUD ? G.GROUND : G.MUD)
        : G.GROUND;
      stroke = { mode, value, last: c, before: G.clone(g), changed: false };
      paint(c, true);
    });
    canvas.addEventListener('pointermove', e => {
      if (!stroke) return;
      const c = cellAt(e, canvas);
      if (c < 0 || c === stroke.last) return;
      const cells = stroke.mode === 'start' || stroke.mode === 'goal' ? [c] : line(stroke.last, c).slice(1);
      stroke.last = c;
      cells.forEach(k => paint(k, false));
    });
    const end = () => {
      if (stroke && stroke.changed) save();
      stroke = null;
      refreshPlayer();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  /* ---------- Saving ---------- */

  function data() {
    return { v: 1, map: G.stringify(st.grid), preset: st.preset, cfg: st.cfg, count: st.count, tool: st.tool, speed: st.speed };
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(data())); } catch (e) { /* storage unavailable */ }
  }

  function restore(d) {
    if (!d || d.v !== 1) return;
    try {
      const grid = G.parse(d.map);
      if (grid.cols === G.COLS && grid.rows === G.ROWS) st.grid = grid;
      else return;
    } catch (e) {
      return;
    }
    st.preset = G.PRESETS.some(p => p.id === d.preset) ? d.preset : 'custom';
    if (Array.isArray(d.cfg) && d.cfg.length === 4 && d.cfg.every(c => ALGOS[c && c.algo] && WEIGHTS.includes(c.w))) {
      st.cfg = d.cfg.map(c => ({ algo: c.algo, w: c.w }));
    }
    if (d.count === 2 || d.count === 4) st.count = d.count;
    if (['wall', 'mud', 'erase', 'start', 'goal'].includes(d.tool)) st.tool = d.tool;
    if (Number.isInteger(d.speed) && d.speed >= 0 && d.speed < SPEEDS.length) st.speed = d.speed;
  }

  function loadLocal() {
    try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; }
  }

  /* ---------- Start ---------- */

  function start(hot) {
    restore(hot && hot.v ? hot : loadLocal());

    $('swatches').innerHTML = COLOR_KEYS.map(k => '<i data-k="' + k + '" style="color:var(--' + k + ')"></i>').join('');
    readColors();

    $('preset').innerHTML = G.PRESETS.map(p => '<option value="' + p.id + '">' + p.name + '</option>').join('') +
      '<option value="custom" disabled>Your map</option>';
    $('preset').value = st.preset;
    $('preset').addEventListener('change', e => {
      snapshot();
      st.grid = G.preset(e.target.value);
      st.preset = e.target.value;
      recompute();
    });
    $('maze').addEventListener('click', () => {
      snapshot();
      st.grid = G.maze(G.COLS, G.ROWS, Math.floor(Math.random() * 1e9));
      markCustom();
      recompute();
    });
    $('clear').addEventListener('click', () => {
      snapshot();
      st.grid = G.create(G.COLS, G.ROWS);
      markCustom();
      recompute();
    });
    const doUndo = () => {
      if (!undo.length) return;
      st.grid = undo.pop();
      markCustom();
      recompute();
    };
    $('undo').addEventListener('click', doUndo);

    $('tools').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      st.tool = b.dataset.tool;
      refreshPlayer();
      save();
    });
    $('count').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || +b.dataset.count === st.count) return;
      st.count = +b.dataset.count;
      buildPanels();
      recompute();
    });
    $('guessbtns').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      st.guess = +b.dataset.g;
      refreshGuess();
    });

    $('play').addEventListener('click', () => (st.playing ? pause() : play()));
    $('first').addEventListener('click', () => { st.guess = null; go(0); });
    $('back').addEventListener('click', () => go(st.t - 1));
    $('fwd').addEventListener('click', () => go(st.t + 1));
    $('last').addEventListener('click', () => go(maxN()));
    $('scrub').addEventListener('input', e => go(+e.target.value));
    $('speed').addEventListener('input', e => {
      st.speed = +e.target.value;
      refreshPlayer();
      save();
    });

    document.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input, select, textarea')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        doUndo();
      } else if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      } else if (e.key === ' ' && !e.target.closest('button, a')) {
        e.preventDefault();
        st.playing ? pause() : play();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(st.t + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(st.t - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        go(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        go(maxN());
      }
    });

    const panelsObserver = new ResizeObserver(() => views.forEach(draw));
    panelsObserver.observe($('panels'));
    const themeChanged = () => {
      readColors();
      views.forEach(draw);
    };
    const themeObserver = new MutationObserver(themeChanged);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeChanged);
    if (document.fonts) document.fonts.ready.then(() => views.forEach(draw));

    buildPanels();
    // Open mid-search: the fastest planner has just finished, the others are still going.
    const lengths = views.map(v => frames(v).length);
    const lo = Math.min(...lengths);
    const hi = Math.max(...lengths);
    st.t = lo === hi ? hi : Math.min(hi, lo + Math.round((hi - lo) * 0.15));
    refresh();

    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => data());
  }

  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
  else start(window.claude && window.claude.hot ? window.claude.hot.data : null);
}
