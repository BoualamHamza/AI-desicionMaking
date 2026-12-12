{
  const Q = window.Queens;
  const S = window.CspSolvers;
  const $ = id => document.getElementById(id);

  const SOLVERS = {
    backtrack: { label: 'Backtracking', name: 'Backtracking', file: 'BacktrackSolver.java', rule: 'Columns left to right, rows top to bottom; checks constraints after each queen.' },
    mac: { label: 'MAC', name: 'MAC', file: 'MACSolver.java', rule: 'After each queen, arc consistency removes rows that can no longer work.' },
    macMrv: { label: 'MAC, smallest domain', name: 'MAC, smallest domain first', file: 'HeuristicMACSolver.java', rule: 'Like MAC, but always fills the column with the fewest rows left.' },
    macAsWritten: { label: 'MACSolver.java as written', name: 'MACSolver.java as written', file: 'MACSolver.java', rule: 'The Java MAC today: its arc consistency never reaches the search.' },
  };
  const SRC = 'https://github.com/BoualamHamza/AI-desicionMaking/blob/main/src/csp/';
  const SPEEDS = [1, 2, 5, 10, 20, 40, 80, 160, 400];
  const COLOR_KEYS = ['sq1', 'sq2', 'pruned', 'wall', 'ink', 'bg', 'red', 'open', 'mute'];
  const STORE = 'queens-csp-v1';
  const LIMITS = { maxFrames: 4e5, maxChecks: 4e6 };

  const st = {
    board: Q.preset('eight'),
    preset: 'eight',
    cfg: ['backtrack', 'mac', 'macMrv', 'macAsWritten'],
    count: 2,
    tool: 'pin',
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

  const num = n => n.toLocaleString('en-US');
  const plural = (n, word) => num(n) + ' ' + word + (n === 1 ? '' : 's');
  const q = c => 'Q' + (c + 1);
  const and = list => (list.length < 3 ? list.join(' and ') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]);
  const rows = values => (values.length === 1 ? 'row ' : 'rows ') + and(values.slice().sort((a, b) => a - b).map(r => r + 1));
  const frames = v => v.trace.frames;
  const done = v => v.applied === frames(v).length;
  const maxN = () => Math.max(0, ...views.map(v => frames(v).length));
  const bits = m => { let k = 0; while (m) { m &= m - 1; k++; } return k; };

  /* ---------- Solver runs ---------- */

  function compute(v) {
    v.trace = S.solve(st.cfg[v.i], Q.toCsp(st.board), LIMITS);
    const f = frames(v);
    v.tried = new Int32Array(f.length + 1);
    v.backs = new Int32Array(f.length + 1);
    f.forEach((fr, i) => {
      v.tried[i + 1] = v.tried[i] + (fr.type === 'assign' ? 1 : 0);
      v.backs[i + 1] = v.backs[i] + (fr.type === 'undo' ? 1 : 0);
    });
    reset(v);
  }

  function reset(v) {
    const n = st.board.n;
    v.assign = new Int8Array(n).fill(-1);
    v.dom = new Int32Array(n).fill((1 << n) - 1);
    v.stack = [];
    v.applied = 0;
  }

  function seek(v, t) {
    const target = Math.min(t, frames(v).length);
    if (target < v.applied) reset(v);
    while (v.applied < target) {
      const f = frames(v)[v.applied++];
      if (f.type === 'assign') {
        v.stack.push(v.dom.slice());
        v.assign[f.var] = f.value;
        if (f.narrow) v.dom[f.var] = 1 << f.value;
      } else if (f.type === 'conflict' || f.type === 'undo') {
        v.dom = v.stack.pop();
        v.assign[f.var] = -1;
      } else if (f.type === 'prune') {
        for (const r of f.values) v.dom[f.var] &= ~(1 << r);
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

  function queen(ctx, cx, cy, s, color, outline) {
    const w = s * 0.66;
    const h = s * 0.66;
    const tips = [[-0.48, -0.2], [-0.24, -0.36], [0, -0.44], [0.24, -0.36], [0.48, -0.2]];
    const valleys = [-0.36, -0.12, 0.12, 0.36];
    ctx.beginPath();
    ctx.moveTo(cx - 0.34 * w, cy + 0.28 * h);
    tips.forEach(([tx, ty], i) => {
      ctx.lineTo(cx + tx * w, cy + ty * h);
      if (i < valleys.length) ctx.lineTo(cx + valleys[i] * w, cy + 0.04 * h);
    });
    ctx.lineTo(cx + 0.34 * w, cy + 0.28 * h);
    ctx.closePath();
    ctx.rect(cx - 0.42 * w, cy + 0.31 * h, 0.84 * w, 0.13 * h);
    for (const [tx, ty] of tips) {
      ctx.moveTo(cx + tx * w + 0.065 * w, cy + ty * h - 0.04 * h);
      ctx.arc(cx + tx * w, cy + ty * h - 0.04 * h, 0.065 * w, 0, Math.PI * 2);
    }
    if (outline) {
      ctx.fillStyle = colors.bg;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.25, s * 0.035);
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function draw(v) {
    const cv = v.canvas;
    const b = st.board;
    const n = b.n;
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
    const u = w / (n + 0.8);
    const ox = 0.8 * u;
    const oy = 0.7 * u;
    const at = (c, r) => [ox + c * u, oy + r * u];
    const mid = (c, r) => [ox + (c + 0.5) * u, oy + (r + 0.5) * u];
    const f = v.applied ? frames(v)[v.applied - 1] : null;
    const fin = done(v);
    const solved = fin && v.trace.result.found;

    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 ' + Math.round(Math.min(15, u * 0.34)) + 'px Archivo, system-ui, sans-serif';
    ctx.fillStyle = colors.mute;
    for (let i = 0; i < n; i++) {
      ctx.fillText(String(i + 1), ox + (i + 0.5) * u, oy * 0.5);
      ctx.fillText(String(i + 1), ox * 0.45, oy + (i + 0.5) * u);
    }

    for (let c = 0; c < n; c++) {
      for (let r = 0; r < n; r++) {
        const [x, y] = at(c, r);
        const blocked = b.blocked[r * n + c];
        const fresh = f && f.type === 'prune' && f.var === c && f.values.includes(r) && !fin;
        const gone = v.assign[c] < 0 && !(v.dom[c] & (1 << r));
        ctx.fillStyle = blocked ? colors.wall : fresh ? colors.open : gone ? colors.pruned : (r + c) % 2 ? colors.sq2 : colors.sq1;
        ctx.fillRect(x, y, u + 0.5, u + 0.5);
        if (blocked || gone) {
          const k = u * 0.18;
          const [mx, my] = mid(c, r);
          ctx.strokeStyle = blocked ? colors.bg : colors.mute;
          ctx.lineWidth = Math.max(1, u * 0.05);
          ctx.beginPath();
          ctx.moveTo(mx - k, my - k);
          ctx.lineTo(mx + k, my + k);
          ctx.moveTo(mx + k, my - k);
          ctx.lineTo(mx - k, my + k);
          ctx.stroke();
        }
      }
    }

    // The column the solver is working on.
    if (f && !fin) {
      ctx.strokeStyle = colors.red;
      ctx.lineWidth = f.type === 'wipeout' || f.type === 'backtrack' ? 4 : 2.5;
      ctx.strokeRect(ox + f.var * u + 1.5, oy + 1.5, u - 3, n * u - 3);
    }

    // Pinned squares keep a frame, so they stay marked once a queen sits there.
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = Math.max(1.5, u * 0.045);
    for (let c = 0; c < n; c++) {
      if (b.pins[c] >= 0) ctx.strokeRect(ox + c * u + u * 0.08, oy + b.pins[c] * u + u * 0.08, u * 0.84, u * 0.84);
    }

    for (let c = 0; c < n; c++) {
      if (b.pins[c] >= 0 && v.assign[c] !== b.pins[c]) {
        const [mx, my] = mid(c, b.pins[c]);
        queen(ctx, mx, my, u, colors.ink, true);
      }
      if (v.assign[c] >= 0) {
        const [mx, my] = mid(c, v.assign[c]);
        queen(ctx, mx, my, u, solved ? colors.red : colors.ink, false);
      }
    }

    if (f && !fin && f.type === 'conflict') {
      const [mx, my] = mid(f.var, f.value);
      if (f.with >= 0 && v.assign[f.with] >= 0) {
        const [ax, ay] = mid(f.with, v.assign[f.with]);
        ctx.strokeStyle = colors.red;
        ctx.lineWidth = Math.max(2, u * 0.07);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(ax, ay);
        ctx.stroke();
      }
      queen(ctx, mx, my, u, colors.red, false);
    } else if (f && !fin && f.type === 'undo') {
      const [mx, my] = mid(f.var, f.value);
      ctx.globalAlpha = 0.45;
      queen(ctx, mx, my, u, colors.mute, false);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(ox, oy, n * u, n * u);

    // Rows left in each column's domain.
    const open = [];
    for (let c = 0; c < n; c++) if (v.assign[c] < 0) open.push(bits(v.dom[c]));
    const least = open.length ? Math.min(...open) : -1;
    const mrv = st.cfg[v.i] === 'macMrv';
    for (let c = 0; c < n; c++) {
      const k = bits(v.dom[c]);
      const hot = v.assign[c] < 0 && (k === 0 || (mrv && k === least));
      ctx.fillStyle = hot ? colors.red : colors.mute;
      ctx.font = (hot ? '800 ' : '600 ') + Math.round(Math.min(16, u * 0.36)) + 'px Archivo, system-ui, sans-serif';
      ctx.fillText(v.assign[c] >= 0 ? '·' : String(k), ox + (c + 0.5) * u, oy + n * u + 0.48 * u);
    }
  }

  /* ---------- Text ---------- */

  function say(v) {
    const name = st.cfg[v.i];
    const f = frames(v);
    const r = v.trace.result;
    const b = st.board;
    if (done(v)) {
      const tried = plural(v.tried[f.length], 'assignment');
      const checks = plural(f.length ? f[f.length - 1].checks : 0, 'constraint check');
      if (r.aborted) return 'Stopped after ' + num(f.length) + ' steps: this board is too big a search to replay here.';
      if (!r.found) return 'No solution: every branch failed, after ' + tried + ' and ' + checks + '.';
      let s = 'Solved after ' + tried + ' and ' + checks + ': rows ' + r.solution.map(x => x + 1).join(' ') + '.';
      if (name === 'macAsWritten') s += ' Its arc consistency removed nothing along the way.';
      return s;
    }
    if (!v.applied) {
      const edits = b.pins.some(p => p >= 0) || b.blocked.some(x => x);
      return 'Ready. No queens placed yet.' + (edits ? ' Pinned and blocked squares are unary constraints.' : ' Every column can take any row.');
    }
    const fr = f[v.applied - 1];
    const x = q(fr.var);
    if (fr.type === 'assign') {
      if (name === 'macAsWritten') return 'Try ' + x + ' in row ' + (fr.value + 1) + '. ac1 ran first and removed nothing.';
      return fr.narrow ? 'Place ' + x + ' in row ' + (fr.value + 1) + ', so its domain is just that row. Arc consistency runs next.' : 'Try ' + x + ' in row ' + (fr.value + 1) + '.';
    }
    if (fr.type === 'conflict') {
      const at = x + ' in row ' + (fr.value + 1);
      if (fr.kind === 'pin') return at + ' breaks its unary constraint: column ' + (fr.var + 1) + ' is pinned to row ' + (b.pins[fr.var] + 1) + '. Try the next row.';
      if (fr.kind === 'block') return at + ' breaks its unary constraint: that square is blocked. Try the next row.';
      return at + ' shares a ' + (fr.kind === 'row' ? 'row' : 'diagonal') + ' with ' + q(fr.with) + '. Try the next row.';
    }
    if (fr.type === 'undo') return 'Nothing works below ' + x + ' in row ' + (fr.value + 1) + '. Take it back.';
    if (fr.type === 'backtrack') return x + ' has no rows left to try. Back up to the previous column.';
    if (fr.type === 'wipeout') return x + ' has no rows left, so this branch is dead. Back up without placing another queen.';
    if (fr.by < 0) {
      return b.pins[fr.var] >= 0
        ? x + ' is pinned, so node consistency removes ' + rows(fr.values) + '.'
        : 'Node consistency removes ' + rows(fr.values) + ' from ' + x + ': blocked squares.';
    }
    const by = q(fr.by);
    return v.assign[fr.by] >= 0
      ? x + ' loses ' + rows(fr.values) + ': they share a row or diagonal with ' + by + ' in row ' + (v.assign[fr.by] + 1) + '.'
      : x + ' loses ' + rows(fr.values) + ': no row left for ' + by + ' is compatible with them.';
  }

  /* ---------- Panels ---------- */

  function panelHTML(i) {
    const opts = Object.keys(SOLVERS).map(k => '<option value="' + k + '">' + SOLVERS[k].name + '</option>').join('');
    return '<article class="panel">' +
      '<div class="phead">' +
      '<label class="vh" for="algo-' + i + '">Solver ' + (i + 1) + '</label>' +
      '<select id="algo-' + i + '">' + opts + '</select>' +
      '<a class="src" id="src-' + i + '" target="_blank" rel="noopener"></a>' +
      '</div>' +
      '<div class="rule"><span id="rt-' + i + '"></span></div>' +
      '<canvas class="board" id="cv-' + i + '" role="img" aria-label="Board ' + (i + 1) + '. Click a square to pin a queen or block it with the selected tool."></canvas>' +
      '<dl class="stats">' +
      '<div><dt>Assignments tried</dt><dd id="tried-' + i + '"></dd></div>' +
      '<div><dt>Backtracks</dt><dd id="backs-' + i + '"></dd></div>' +
      '<div><dt>Constraint checks</dt><dd id="checks-' + i + '"></dd></div>' +
      '</dl>' +
      '<p class="say" id="say-' + i + '"></p>' +
      '</article>';
  }

  function sizeCanvases() {
    const n = st.board.n;
    views.forEach(v => { v.canvas.style.aspectRatio = (n + 0.8) + ' / ' + (n + 1.6); });
  }

  function buildPanels() {
    $('panels').innerHTML = Array.from({ length: st.count }, (_, i) => panelHTML(i)).join('');
    views = Array.from({ length: st.count }, (_, i) => {
      const canvas = $('cv-' + i);
      const v = { i, canvas, ctx: canvas.getContext('2d') };
      $('algo-' + i).addEventListener('change', e => {
        st.cfg[i] = e.target.value;
        syncPanelHead(v);
        recompute();
      });
      bindEditing(canvas);
      syncPanelHead(v);
      compute(v);
      return v;
    });
    sizeCanvases();
    document.querySelectorAll('#count button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.count === st.count)));
  }

  function syncPanelHead(v) {
    const s = SOLVERS[st.cfg[v.i]];
    $('algo-' + v.i).value = st.cfg[v.i];
    const src = $('src-' + v.i);
    src.href = SRC + s.file;
    src.textContent = s.file;
    $('rt-' + v.i).textContent = s.rule;
  }

  function refreshPanel(v) {
    seek(v, st.t);
    draw(v);
    const f = frames(v);
    $('tried-' + v.i).textContent = num(v.tried[v.applied]);
    $('backs-' + v.i).textContent = num(v.backs[v.applied]);
    $('checks-' + v.i).textContent = num(v.applied ? f[v.applied - 1].checks : 0);
    $('say-' + v.i).textContent = say(v);
  }

  /* ---------- Results and guess ---------- */

  function refreshResults() {
    const list = views.map(v => {
      const f = frames(v);
      const n = f.length;
      return {
        name: SOLVERS[st.cfg[v.i]].label,
        tried: v.tried[v.applied],
        triedAll: v.tried[n],
        checks: v.applied ? f[v.applied - 1].checks : 0,
        checksAll: n ? f[n - 1].checks : 0,
        done: done(v),
        r: v.trace.result,
      };
    });
    const maxT = Math.max(1, ...list.map(x => x.triedAll));
    const maxC = Math.max(1, ...list.map(x => x.checksAll));
    $('rows').innerHTML = list.map(x =>
      '<div class="row"><div class="nm">' + x.name + '</div>' +
      '<div class="metric"><b>' + num(x.tried) + '</b><span>assignments tried' + (x.done ? '' : ' so far') + '</span>' +
      '<div class="track"><i style="width:' + (x.tried / maxT * 100).toFixed(1) + '%"></i></div></div>' +
      '<div class="metric cost"><b>' + num(x.checks) + '</b><span>constraint checks' + (x.done ? (x.r.aborted ? ', stopped' : x.r.found ? '' : ', no solution') : ' so far') + '</span>' +
      '<div class="track"><i style="width:' + (x.checks / maxC * 100).toFixed(1) + '%"></i></div></div></div>').join('');

    let finding;
    if (list.some(x => !x.done)) {
      finding = st.t ? 'Searching: step ' + num(st.t) + ' of ' + num(maxN()) : 'Press play to start the search';
    } else {
      const fewT = Math.min(...list.map(x => x.triedAll));
      const fewC = Math.min(...list.map(x => x.checksAll));
      const a = [...new Set(list.filter(x => x.triedAll === fewT).map(x => x.name))];
      const c = [...new Set(list.filter(x => x.checksAll === fewC).map(x => x.name))];
      const lead = list.some(x => x.r.found) ? '' : 'No solution. ';
      finding = lead + and(a) + ' tried the fewest assignments (' + num(fewT) + ')';
      finding += a.length === c.length && a.every(x => c.includes(x))
        ? ' and made the fewest constraint checks (' + num(fewC) + ')'
        : '; ' + and(c) + ' made the fewest constraint checks (' + num(fewC) + ')';
    }
    $('finding').textContent = finding;
  }

  function refreshGuess() {
    const opts = views.map(v => SOLVERS[st.cfg[v.i]].label).concat('A tie');
    const html = opts.map((o, i) =>
      '<button type="button" data-g="' + i + '" aria-pressed="' + (st.guess === i) + '">' + o + '</button>').join('');
    if ($('guessbtns').innerHTML !== html) $('guessbtns').innerHTML = html;
    const out = $('guessout');
    if (st.guess === null) {
      out.textContent = '';
      return;
    }
    if (views.some(v => !done(v))) {
      out.textContent = 'You picked ' + opts[st.guess] + '. Play to the end to find out.';
      return;
    }
    const totals = views.map(v => v.tried[frames(v).length]);
    const fewest = Math.min(...totals);
    const winners = totals.map((t, i) => (t === fewest ? i : -1)).filter(i => i >= 0);
    const right = st.guess === views.length ? winners.length > 1 : winners.length === 1 && winners[0] === st.guess;
    out.innerHTML = '<b>' + (right ? 'Right.' : 'Not this time.') + '</b> Assignments tried: ' +
      views.map((v, i) => opts[i] + ' ' + num(totals[i])).join(', ') + '.';
  }

  function refreshPlayer() {
    const n = maxN();
    $('play').textContent = st.playing ? 'Pause' : st.t >= n && n ? 'Replay' : 'Play';
    $('scrub').max = String(Math.max(1, n));
    $('scrub').value = String(st.t);
    $('stepout').textContent = 'Step ' + num(st.t) + ' of ' + num(n);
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
    const k = Math.floor(acc);
    if (k) {
      acc -= k;
      st.t = Math.min(maxN(), st.t + k);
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

  /* ---------- Board editing ---------- */

  function snapshot() {
    undo.push(Q.clone(st.board));
    if (undo.length > 60) undo.shift();
  }

  function markCustom() {
    st.preset = 'custom';
    $('preset').value = 'custom';
  }

  function cellAt(e, canvas) {
    const n = st.board.n;
    const rect = canvas.getBoundingClientRect();
    const u = rect.width / (n + 0.8);
    const c = Math.floor((e.clientX - rect.left) / u - 0.8);
    const r = Math.floor((e.clientY - rect.top) / u - 0.7);
    return c < 0 || r < 0 || c >= n || r >= n ? null : [c, r];
  }

  function bindEditing(canvas) {
    let stroke = null;
    const apply = ([c, r], first) => {
      const b = st.board;
      const i = r * b.n + c;
      if (first) {
        const mode = st.tool === 'pin' && b.pins[c] === r ? 'erase' : st.tool === 'block' && b.blocked[i] ? 'erase' : st.tool;
        stroke = { mode, before: Q.clone(b), changed: false, last: c + ',' + r };
      }
      const before = b.pins[c] + ',' + b.blocked[i];
      if (stroke.mode === 'pin') {
        b.pins[c] = r;
        b.blocked[i] = 0;
      } else if (stroke.mode === 'block') {
        b.blocked[i] = 1;
        if (b.pins[c] === r) b.pins[c] = -1;
      } else {
        if (b.pins[c] === r) b.pins[c] = -1;
        b.blocked[i] = 0;
      }
      if (before !== b.pins[c] + ',' + b.blocked[i]) {
        stroke.changed = true;
        views.forEach(draw);
      }
    };
    canvas.addEventListener('pointerdown', e => {
      const cell = cellAt(e, canvas);
      if (!cell || e.button > 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      apply(cell, true);
    });
    canvas.addEventListener('pointermove', e => {
      if (!stroke) return;
      const cell = cellAt(e, canvas);
      if (!cell || cell.join(',') === stroke.last) return;
      stroke.last = cell.join(',');
      apply(cell, false);
    });
    const end = () => {
      if (stroke && stroke.changed) {
        undo.push(stroke.before);
        if (undo.length > 60) undo.shift();
        markCustom();
        recompute();
      }
      stroke = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  function setBoard(b, preset) {
    snapshot();
    st.board = b;
    st.preset = preset;
    $('preset').value = preset;
    $('size').value = String(b.n);
    views.forEach(reset);
    sizeCanvases();
    recompute();
  }

  /* ---------- Saving ---------- */

  function data() {
    return { v: 1, map: Q.stringify(st.board), preset: st.preset, cfg: st.cfg, count: st.count, tool: st.tool, speed: st.speed };
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(data())); } catch (e) { /* storage unavailable */ }
  }

  function restore(d) {
    if (!d || d.v !== 1) return;
    try {
      const b = Q.parse(d.map);
      if (b.n < Q.MIN || b.n > Q.MAX) return;
      st.board = b;
    } catch (e) {
      return;
    }
    st.preset = Q.PRESETS.some(p => p.id === d.preset) ? d.preset : 'custom';
    if (Array.isArray(d.cfg) && d.cfg.length === 4 && d.cfg.every(c => SOLVERS[c])) st.cfg = d.cfg.slice();
    if (d.count === 2 || d.count === 4) st.count = d.count;
    if (['pin', 'block', 'erase'].includes(d.tool)) st.tool = d.tool;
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

    $('preset').innerHTML = Q.PRESETS.map(p => '<option value="' + p.id + '">' + p.name + '</option>').join('') +
      '<option value="custom" disabled>Your board</option>';
    $('preset').value = st.preset;
    $('preset').addEventListener('change', e => setBoard(Q.preset(e.target.value), e.target.value));
    const sizes = [];
    for (let n = Q.MIN; n <= Q.MAX; n++) sizes.push('<option value="' + n + '">' + n + ' × ' + n + '</option>');
    $('size').innerHTML = sizes.join('');
    $('size').value = String(st.board.n);
    $('size').addEventListener('change', e => setBoard(Q.create(+e.target.value), 'custom'));
    $('clear').addEventListener('click', () => setBoard(Q.create(st.board.n), 'custom'));
    const doUndo = () => {
      if (!undo.length) return;
      st.board = undo.pop();
      markCustom();
      $('size').value = String(st.board.n);
      views.forEach(reset);
      sizeCanvases();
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
    // Open mid-search: the fastest solver has just finished, the others are still going.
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
