{
  const B = window.Baskets;
  const M = window.Miners;
  const $ = id => document.getElementById(id);

  const MINERS = {
    apriori: { label: 'Apriori', name: 'Apriori', file: 'Apriori.java', rule: 'Joins frequent itemsets, prunes candidates with an infrequent part, counts the rest.' },
    countAll: { label: 'Count every itemset', name: 'Count every itemset', file: null, rule: 'Counts every possible itemset, smallest first. A baseline, not in the Java code.' },
  };
  const SRC = 'https://github.com/BoualamHamza/AI-desicionMaking/blob/main/src/datamining/';
  const SPEEDS = [0.5, 1, 2, 3, 5, 8, 12, 20, 40];
  const COLOR_KEYS = ['ink', 'bg', 'red', 'mute', 'hair', 'pruned', 'sq2'];
  const STORE = 'apriori-v1';
  const ROW = 54;
  const NODE = 38;
  const GAP = 6;
  const SHOWN_RULES = 30;

  const st = {
    data: B.preset('groceries'),
    preset: 'groceries',
    cfg: [{ miner: 'apriori', min: 3 }, { miner: 'countAll', min: 3 }],
    speed: 3,
    conf: 60,
    t: 0,
    playing: false,
    guess: null,
    allRules: false,
  };
  const undo = [];
  let views = [];
  let colors = {};
  let raf = 0;
  let last = 0;
  let acc = 0;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const and = list => (list.length < 3 ? list.join(' and ') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]);
  const set = mask => '{' + B.names(st.data, mask).join(', ') + '}';
  const total = () => (1 << st.data.items.length) - 1;
  const frames = v => v.trace.frames;
  const done = v => v.applied === frames(v).length;
  const maxN = () => Math.max(0, ...views.map(v => frames(v).length));
  const label = i => MINERS[st.cfg[i].miner].label + (st.cfg[0].min !== st.cfg[1].min ? ' (min ' + st.cfg[i].min + ')' : '');

  /* ---------- Mining runs ---------- */

  function compute(v) {
    const c = st.cfg[v.i];
    c.min = Math.max(1, Math.min(st.data.baskets.length, c.min));
    v.trace = M.mine(c.miner, st.data, c.min);
    const f = frames(v);
    v.counted = new Int32Array(f.length + 1);
    v.pruned = new Int32Array(f.length + 1);
    v.found = new Int32Array(f.length + 1);
    f.forEach((fr, i) => {
      v.counted[i + 1] = v.counted[i] + (fr.type === 'count' ? 1 : 0);
      v.pruned[i + 1] = v.pruned[i] + (fr.type === 'prune' ? 1 : 0);
      v.found[i + 1] = v.found[i] + (fr.type === 'count' && fr.frequent ? 1 : 0);
    });
    v.status = new Int8Array(64);
    v.count = new Int16Array(64);
    v.applied = 0;
  }

  function seek(v, t) {
    const target = Math.min(t, frames(v).length);
    if (target < v.applied) {
      v.status.fill(0);
      v.applied = 0;
    }
    while (v.applied < target) {
      const f = frames(v)[v.applied++];
      if (f.type === 'count') {
        v.status[f.mask] = f.frequent ? 4 : 3;
        v.count[f.mask] = f.count;
      } else if (f.type === 'candidate') v.status[f.mask] = 1;
      else if (f.type === 'prune') v.status[f.mask] = 2;
    }
  }

  function recompute() {
    const atEnd = st.t > 0 && st.t >= maxN();
    views.forEach(compute);
    st.t = atEnd ? maxN() : 0;
    if (!atEnd) pause();
    st.guess = null;
    buildTable();
    refresh();
    save();
  }

  /* ---------- Lattice ---------- */

  function readColors() {
    for (const el of $('swatches').children) colors[el.dataset.k] = getComputedStyle(el).color;
  }

  function layout(w) {
    const n = st.data.items.length;
    const levels = [];
    for (let k = 1; k <= n; k++) levels.push(M.combinations(n, k).map(list => list.reduce((m, i) => m | (1 << i), 0)));
    const widest = Math.max(...levels.map(l => l.length));
    const lw = w < 560 ? 30 : 62;
    const nw = Math.min(64, (w - lw - GAP * (widest - 1)) / widest);
    const pos = new Map();
    levels.forEach((row, k) => {
      const rowW = row.length * nw + (row.length - 1) * GAP;
      const x0 = lw + (w - lw - rowW) / 2;
      row.forEach((mask, j) => pos.set(mask, { x: x0 + j * (nw + GAP), y: 8 + k * ROW }));
    });
    return { n, lw, nw, pos, widest };
  }

  function sizeCanvases() {
    const n = st.data.items.length;
    let widest = 1;
    for (let k = 1; k <= n; k++) widest = Math.max(widest, M.combinations(n, k).length);
    views.forEach(v => {
      v.canvas.style.height = (12 + n * ROW) + 'px';
      v.canvas.style.minWidth = (30 + widest * (30 + GAP)) + 'px';
      // On a narrow screen the lattice scrolls sideways: start in the middle.
      const box = v.canvas.parentElement;
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    });
  }

  function draw(v) {
    const cv = v.canvas;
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
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);
    const L = layout(w);
    const letters = B.labels(st.data.items);
    const f = v.applied && !done(v) ? frames(v)[v.applied - 1] : null;
    const top = m => { const p = L.pos.get(m); return [p.x + L.nw / 2, p.y]; };
    const bottom = m => { const p = L.pos.get(m); return [p.x + L.nw / 2, p.y + NODE]; };

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 12px Archivo, system-ui, sans-serif';
    ctx.fillStyle = colors.mute;
    for (let k = 1; k <= L.n; k++) ctx.fillText(L.lw > 40 ? plural(k, 'item') : String(k), L.lw / 2, 8 + (k - 1) * ROW + NODE / 2);

    // What the current step looks at.
    ctx.lineWidth = 2;
    ctx.strokeStyle = colors.red;
    if (f && f.type === 'candidate') {
      for (const parent of f.from) {
        const [x1, y1] = bottom(parent);
        const [x2, y2] = top(f.mask);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    } else if (f && f.type === 'prune') {
      const [x1, y1] = bottom(f.missing);
      const [x2, y2] = top(f.mask);
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const p = L.pos.get(f.missing);
      ctx.strokeRect(p.x - 2, p.y - 2, L.nw + 4, NODE + 4);
      ctx.setLineDash([]);
    }

    for (const [mask, p] of L.pos) {
      const s = v.status[mask];
      const text = B.indices(mask).map(i => letters[i]).join('');
      ctx.setLineDash(s ? [] : [3, 3]);
      ctx.fillStyle = s === 4 ? colors.ink : s === 3 ? colors.sq2 : s === 2 ? colors.pruned : colors.bg;
      ctx.fillRect(p.x, p.y, L.nw, NODE);
      ctx.strokeStyle = s === 0 ? colors.hair : colors.ink;
      ctx.lineWidth = s === 1 ? 2 : 1;
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, L.nw - 1, NODE - 1);
      ctx.setLineDash([]);
      const size = Math.max(9, Math.min(14, (L.nw - 6) / (text.length * 0.66)));
      ctx.font = '800 ' + size.toFixed(1) + 'px Archivo, system-ui, sans-serif';
      ctx.fillStyle = s === 4 ? colors.bg : s === 0 ? colors.hair : s === 2 ? colors.mute : colors.ink;
      ctx.fillText(text, p.x + L.nw / 2, p.y + (s >= 3 ? 13 : NODE / 2));
      if (s >= 3) {
        ctx.font = '600 11px Archivo, system-ui, sans-serif';
        ctx.fillStyle = s === 4 ? colors.bg : colors.mute;
        ctx.fillText(String(v.count[mask]), p.x + L.nw / 2, p.y + 28);
      }
      if (s === 2) {
        ctx.strokeStyle = colors.mute;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x + 4, p.y + NODE - 4);
        ctx.lineTo(p.x + L.nw - 4, p.y + 4);
        ctx.stroke();
      }
    }

    if (f && f.mask) {
      const p = L.pos.get(f.mask);
      ctx.strokeStyle = colors.red;
      ctx.lineWidth = 3;
      ctx.strokeRect(p.x - 1.5, p.y - 1.5, L.nw + 3, NODE + 3);
    }
  }

  /* ---------- Baskets table ---------- */

  function buildTable() {
    const d = st.data;
    const letters = B.labels(d.items);
    $('legend').innerHTML = d.items.map((name, i) => '<b>' + esc(letters[i]) + '</b> ' + esc(name)).join(' · ');
    const head = '<thead><tr><th scope="col"><span class="vh">Basket</span></th>' +
      d.items.map((name, i) => '<th scope="col" id="col-' + i + '" title="' + esc(name) + '">' + esc(letters[i]) + '</th>').join('') +
      '<th scope="col"><span class="vh">Remove</span></th></tr></thead>';
    const body = '<tbody>' + d.baskets.map((m, r) => '<tr id="row-' + r + '"><th scope="row">' + (r + 1) + '</th>' +
      d.items.map((name, i) => '<td><button type="button" class="cell" data-r="' + r + '" data-i="' + i + '" aria-pressed="' + !!(m & (1 << i)) +
        '" aria-label="' + esc(name) + ' in basket ' + (r + 1) + '"></button></td>').join('') +
      '<td><button type="button" class="del" data-r="' + r + '" aria-label="Remove basket ' + (r + 1) + '"' + (d.baskets.length < 2 ? ' disabled' : '') + '>×</button></td></tr>').join('') + '</tbody>';
    const foot = '<tfoot><tr><th scope="row">in</th>' + d.items.map((_, i) => '<td>' + M.support(d, 1 << i) + '</td>').join('') + '<td></td></tr></tfoot>';
    $('baskets').innerHTML = head + body + foot;
    $('add').disabled = d.baskets.length >= B.MAX_BASKETS;
  }

  // Show which baskets hold the itemset a miner is looking at: the first
  // panel that is still running.
  function refreshTable() {
    const v = views.find(w => w.applied && !done(w));
    const f = v ? frames(v)[v.applied - 1] : null;
    const mask = f && f.mask ? f.mask : 0;
    const counting = f && f.type === 'count';
    const d = st.data;
    d.items.forEach((_, i) => $('col-' + i).classList.toggle('on', !!(mask & (1 << i))));
    let hits = 0;
    d.baskets.forEach((m, r) => {
      const hit = counting && (m & mask) === mask;
      if (hit) hits++;
      $('row-' + r).classList.toggle('hit', hit);
    });
    for (const cell of $('baskets').querySelectorAll('button.cell')) {
      const i = +cell.dataset.i;
      cell.classList.toggle('on', !!(mask & (1 << i)));
    }
    const who = v ? MINERS[st.cfg[v.i].miner].label : '';
    $('hits').textContent = counting
      ? who + ' counts ' + set(mask) + ': it is in ' + hits + ' of ' + d.baskets.length + ' baskets, the rows marked in red.'
      : mask
        ? who + ' is looking at ' + set(mask) + '.'
        : 'Click a square to put an item in a basket or take it out.';
  }

  /* ---------- Text ---------- */

  function say(v) {
    const c = st.cfg[v.i];
    const f = frames(v);
    const n = st.data.baskets.length;
    if (done(v)) {
      let s = 'Done: ' + plural(v.found[f.length], 'frequent itemset') + ' after counting ' + v.counted[f.length] + ' of the ' + total() + ' possible itemsets.';
      if (v.pruned[f.length]) s += ' ' + plural(v.pruned[f.length], 'candidate') + ' pruned without counting.';
      return s;
    }
    if (!v.applied) return 'Ready. Nothing counted yet, out of ' + total() + ' possible itemsets. Frequent means in at least ' + c.min + ' of ' + n + ' baskets.';
    const fr = f[v.applied - 1];
    if (fr.type === 'level') {
      return fr.k === 2
        ? 'Level 2: pair up the ' + fr.from + ' frequent items.'
        : 'Level ' + fr.k + ': join the ' + fr.from + ' frequent itemsets of ' + (fr.k - 1) + ' items that share their first ' + plural(fr.k - 2, 'item') + '.';
    }
    if (fr.type === 'candidate') return 'Join ' + set(fr.from[0]) + ' and ' + set(fr.from[1]) + ' into the candidate ' + set(fr.mask) + '.';
    if (fr.type === 'prune') return 'Prune ' + set(fr.mask) + ' without counting it: its part ' + set(fr.missing) + ' is not frequent, so it can\'t be either.';
    const k = M.bits(fr.mask);
    const lead = c.miner === 'apriori' && k > 1 ? 'All its parts are frequent, so count it: ' : '';
    let s = lead + set(fr.mask) + ' is in ' + fr.count + ' of ' + plural(n, 'basket');
    if (fr.frequent) return s + ', so it is frequent.';
    s += ', fewer than ' + c.min + '.';
    if (c.miner === 'apriori' && k === 1) s += ' No bigger itemset with ' + B.names(st.data, fr.mask)[0] + ' will be built.';
    return s;
  }

  /* ---------- Panels ---------- */

  function panelHTML(i) {
    const opts = Object.keys(MINERS).map(k => '<option value="' + k + '">' + MINERS[k].name + '</option>').join('');
    return '<article class="panel">' +
      '<div class="phead">' +
      '<label class="vh" for="algo-' + i + '">Miner ' + (i + 1) + '</label>' +
      '<select id="algo-' + i + '">' + opts + '</select>' +
      '<label class="wt"><span>Min support</span>' +
      '<input type="range" id="w-' + i + '" min="1" step="1" aria-label="Minimum support, in baskets">' +
      '<output id="wo-' + i + '" for="w-' + i + '"></output></label>' +
      '<a class="src" id="src-' + i + '" target="_blank" rel="noopener"></a>' +
      '</div>' +
      '<div class="rule"><span id="rt-' + i + '"></span></div>' +
      '<div class="lat"><canvas class="lattice" id="cv-' + i + '" role="img" aria-label="Itemset lattice ' + (i + 1) + ': every possible itemset, one row per size"></canvas></div>' +
      '<dl class="stats">' +
      '<div><dt>Itemsets counted</dt><dd id="counted-' + i + '"></dd></div>' +
      '<div><dt>Pruned unseen</dt><dd id="pruned-' + i + '"></dd></div>' +
      '<div><dt>Frequent</dt><dd id="found-' + i + '"></dd></div>' +
      '</dl>' +
      '<p class="say" id="say-' + i + '"></p>' +
      '</article>';
  }

  function buildPanels() {
    $('panels').innerHTML = [0, 1].map(panelHTML).join('');
    views = [0, 1].map(i => {
      const canvas = $('cv-' + i);
      const v = { i, canvas, ctx: canvas.getContext('2d') };
      $('algo-' + i).addEventListener('change', e => {
        st.cfg[i].miner = e.target.value;
        syncPanelHead(v);
        recompute();
      });
      $('w-' + i).addEventListener('input', e => {
        st.cfg[i].min = +e.target.value;
        syncPanelHead(v);
        recompute();
      });
      syncPanelHead(v);
      compute(v);
      return v;
    });
    sizeCanvases();
  }

  function syncPanelHead(v) {
    const c = st.cfg[v.i];
    const m = MINERS[c.miner];
    const n = st.data.baskets.length;
    $('algo-' + v.i).value = c.miner;
    $('w-' + v.i).max = String(n);
    $('w-' + v.i).value = String(c.min);
    $('wo-' + v.i).textContent = c.min + ' of ' + n;
    const src = $('src-' + v.i);
    if (m.file) {
      src.href = SRC + m.file;
      src.textContent = m.file;
    } else {
      src.removeAttribute('href');
      src.textContent = 'Not in the Java code';
    }
    $('rt-' + v.i).textContent = m.rule;
  }

  function refreshPanel(v) {
    seek(v, st.t);
    draw(v);
    $('counted-' + v.i).textContent = String(v.counted[v.applied]);
    $('pruned-' + v.i).textContent = String(v.pruned[v.applied]);
    $('found-' + v.i).textContent = String(v.found[v.applied]);
    $('say-' + v.i).textContent = say(v);
  }

  /* ---------- Results, rules and guess ---------- */

  function refreshResults() {
    const list = views.map(v => {
      const n = frames(v).length;
      return { name: label(v.i), counted: v.counted[v.applied], countedAll: v.counted[n], found: v.found[v.applied], foundAll: v.found[n], done: done(v) };
    });
    const all = total();
    const maxF = Math.max(1, ...list.map(x => x.foundAll));
    $('rows').innerHTML = list.map(x =>
      '<div class="row"><div class="nm">' + esc(x.name) + '</div>' +
      '<div class="metric"><b>' + x.counted + '</b><span>of ' + all + ' itemsets counted' + (x.done ? '' : ' so far') + '</span>' +
      '<div class="track"><i style="width:' + (x.counted / all * 100).toFixed(1) + '%"></i></div></div>' +
      '<div class="metric cost"><b>' + x.found + '</b><span>frequent itemsets' + (x.done ? '' : ' so far') + '</span>' +
      '<div class="track"><i style="width:' + (x.found / maxF * 100).toFixed(1) + '%"></i></div></div></div>').join('');

    let finding;
    if (list.some(x => !x.done)) {
      finding = st.t ? 'Mining: step ' + st.t + ' of ' + maxN() : 'Press play to start mining';
    } else {
      const fewest = Math.min(...list.map(x => x.countedAll));
      const names = [...new Set(list.filter(x => x.countedAll === fewest).map(x => x.name))];
      finding = names.length === list.length
        ? 'Both miners counted ' + fewest + ' of the ' + all + ' itemsets'
        : and(names) + ' counted ' + fewest + ' of the ' + all + ' itemsets, ' + list.filter(x => x.countedAll !== fewest).map(x => x.name + ' ' + x.countedAll).join(', ');
      finding += list[0].foundAll === list[1].foundAll
        ? '; both found the same ' + plural(list[0].foundAll, 'frequent itemset')
        : '; they found ' + list[0].foundAll + ' and ' + list[1].foundAll + ' frequent itemsets';
    }
    $('finding').textContent = finding;
  }

  function refreshRules() {
    const v = views[0];
    const freq = v.trace.result.frequent;
    const n = st.data.baskets.length;
    const rules = M.rules(freq, st.conf);
    $('confout').textContent = st.conf + '%';
    $('conf').value = String(st.conf);
    $('rules-note').textContent = 'From the ' + plural(freq.size, 'frequent itemset') + ' the top panel finds, with a minimum support of ' + st.cfg[0].min + ' of ' + n + ' baskets.';
    if (!rules.length) {
      $('rules').innerHTML = '<p class="model">No rule reaches ' + st.conf + '% confidence. Lower the minimum confidence or the minimum support.</p>';
      return;
    }
    const shown = st.allRules ? rules : rules.slice(0, SHOWN_RULES);
    $('rules').innerHTML = shown.map(r =>
      '<div class="rrow"><p class="rtext"><b>' + esc(B.names(st.data, r.premise).join(', ')) + '</b> → <b>' + esc(B.names(st.data, r.conclusion).join(', ')) + '</b></p>' +
      '<div class="rconf"><b>' + Math.round(r.confidence * 100) + '%</b><span>' + r.support + ' of ' + r.premiseSupport + ' baskets with the left side</span>' +
      '<div class="track"><i style="width:' + (r.confidence * 100).toFixed(1) + '%"></i></div></div></div>').join('') +
      (rules.length > SHOWN_RULES
        ? '<p class="more"><button type="button" id="morerules">' + (st.allRules ? 'Show the top ' + SHOWN_RULES : 'Show all ' + rules.length + ' rules') + '</button></p>'
        : '');
    const more = $('morerules');
    if (more) more.addEventListener('click', () => { st.allRules = !st.allRules; refreshRules(); });
  }

  function refreshGuess() {
    const opts = views.map(v => label(v.i)).concat('A tie');
    const html = opts.map((o, i) => '<button type="button" data-g="' + i + '" aria-pressed="' + (st.guess === i) + '">' + esc(o) + '</button>').join('');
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
    const totals = views.map(v => v.counted[frames(v).length]);
    const fewest = Math.min(...totals);
    const winners = totals.map((t, i) => (t === fewest ? i : -1)).filter(i => i >= 0);
    const right = st.guess === views.length ? winners.length > 1 : winners.length === 1 && winners[0] === st.guess;
    out.innerHTML = '<b>' + (right ? 'Right.' : 'Not this time.') + '</b> Itemsets counted: ' +
      views.map((v, i) => esc(opts[i]) + ' ' + totals[i]).join(', ') + '.';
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
  }

  function refresh() {
    views.forEach(refreshPanel);
    refreshTable();
    refreshResults();
    refreshRules();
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

  /* ---------- Editing ---------- */

  function snapshot() {
    undo.push(B.clone(st.data));
    if (undo.length > 60) undo.shift();
  }

  function changed(preset) {
    st.preset = preset;
    $('preset').value = preset;
    sizeCanvases();
    recompute();
    views.forEach(v => syncPanelHead(v));
  }

  /* ---------- Saving ---------- */

  function data() {
    return { v: 1, text: B.stringify(st.data), preset: st.preset, cfg: st.cfg, speed: st.speed, conf: st.conf };
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(data())); } catch (e) { /* storage unavailable */ }
  }

  function restore(d) {
    if (!d || d.v !== 1) return;
    try {
      const parsed = B.parse(d.text);
      if (parsed.items.length < 2 || parsed.items.length > B.MAX_ITEMS || !parsed.baskets.length || parsed.baskets.length > B.MAX_BASKETS) return;
      st.data = parsed;
    } catch (e) {
      return;
    }
    st.preset = B.PRESETS.some(p => p.id === d.preset) ? d.preset : 'custom';
    if (Array.isArray(d.cfg) && d.cfg.length === 2 && d.cfg.every(c => c && MINERS[c.miner] && Number.isInteger(c.min))) {
      st.cfg = d.cfg.map(c => ({ miner: c.miner, min: c.min }));
    }
    if (Number.isInteger(d.speed) && d.speed >= 0 && d.speed < SPEEDS.length) st.speed = d.speed;
    if (Number.isInteger(d.conf) && d.conf >= 0 && d.conf <= 100) st.conf = d.conf;
  }

  function loadLocal() {
    try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; }
  }

  /* ---------- Start ---------- */

  function start(hot) {
    restore(hot && hot.v ? hot : loadLocal());

    $('swatches').innerHTML = COLOR_KEYS.map(k => '<i data-k="' + k + '" style="color:var(--' + k + ')"></i>').join('');
    readColors();

    $('preset').innerHTML = B.PRESETS.map(p => '<option value="' + p.id + '">' + p.name + '</option>').join('') +
      '<option value="custom" disabled>Your baskets</option>';
    $('preset').value = st.preset;
    $('preset').addEventListener('change', e => {
      snapshot();
      const p = B.PRESETS.find(q => q.id === e.target.value);
      st.data = B.preset(p.id);
      st.cfg.forEach(c => { c.min = p.min; });
      changed(p.id);
    });
    $('add').addEventListener('click', () => {
      if (st.data.baskets.length >= B.MAX_BASKETS) return;
      snapshot();
      st.data.baskets.push(0);
      changed('custom');
    });
    $('clear').addEventListener('click', () => {
      snapshot();
      st.data.baskets = st.data.baskets.map(() => 0);
      changed('custom');
    });
    const doUndo = () => {
      if (!undo.length) return;
      st.data = undo.pop();
      changed('custom');
    };
    $('undo').addEventListener('click', doUndo);
    $('baskets').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const r = +b.dataset.r;
      snapshot();
      if (b.classList.contains('del')) st.data.baskets.splice(r, 1);
      else st.data.baskets[r] ^= 1 << +b.dataset.i;
      changed('custom');
      const again = document.querySelector('#baskets button[data-r="' + r + '"][data-i="' + b.dataset.i + '"]');
      if (again) again.focus();
    });
    $('conf').addEventListener('input', e => {
      st.conf = +e.target.value;
      refreshRules();
      save();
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
    buildTable();
    // Open mid-search: the faster miner has just finished, the other is still going.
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
