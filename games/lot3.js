/* Salle des Jeux, lot 3 : jeux de plateau (contre l'ordi, à plusieurs et en ligne), arcade, mots et 3D. */
(function () {
"use strict";
const S = window.SDJ;
if (!S || !S.lib) return;
const { h, seg, stat, store, tok, rr, makeCanvas, overlay } = S;
const { rafLoop, keyState, best, loadThree, make3D, rand, irand, shuffle, touchPads } = S.lib;
const PCOL = ["--coral", "--sun", "--teal", "--violet"];
const PNAME = ["Rouge", "Jaune", "Vert", "Violet"];
const dot = (i) => h("span", { class: "dot", style: "background:var(" + PCOL[i] + ")" });

/* Règles partagées avec le jeu en ligne : S.rules[id] = { title, min, max, init(n), play(st, mv, seat, n), board(st, seat, canPlay, onMove, nameOf), info(st, nameOf) } */
S.rules = S.rules || {};

/* ---------- Jeu au tour par tour, en local (humains et ordis) ---------- */
function turnGame(id, bot) {
  return function mount(stage) {
    const R = S.rules[id];
    let n = R.max > 2 ? store.get(id + "-n", 2) : 2, cpu = store.get(id + "-cpu", true), st, turn, over, timer = null;
    const status = h("div", { class: "status", "aria-live": "polite" }), info = h("div", { class: "status" }), boardBox = h("div", { class: "board-box" });
    const isCpu = (i) => cpu && i > 0;
    const nameOf = (i) => PNAME[i] + (isCpu(i) ? " (ordi)" : "");
    function reset() { clearTimeout(timer); st = R.init(n); turn = 0; over = false; render(); next(); }
    function apply(mv) {
      if (over) return;
      const r = R.play(st, mv, turn, n);
      if (!r) return;
      st = r.state;
      if (r.winner !== null && r.winner !== undefined) { over = true; turn = -1; status.textContent = ""; status.append(r.winner === -1 ? "Égalité !" : h("span", {}, dot(r.winner), " " + nameOf(r.winner) + " gagne !")); render(); return; }
      turn = r.next; render(); next();
    }
    function next() { if (!over && isCpu(turn)) timer = setTimeout(() => apply(bot(st, turn, n)), R.botDelay || 600); }
    function render() {
      boardBox.textContent = "";
      boardBox.append(R.board(st, over ? 0 : turn, !over && !isCpu(turn), apply, nameOf));
      info.textContent = R.info ? R.info(st, nameOf, n) : "";
      if (!over) { status.textContent = ""; status.append(dot(turn), " " + (isCpu(turn) ? nameOf(turn) + " réfléchit…" : "Au tour de " + PNAME[turn] + ".")); }
    }
    const bar = h("div", { class: "bar" });
    if (R.max > 2) bar.append(seg([[2, "2 joueurs"], [3, "3"], [4, "4"]].filter(([v]) => v <= R.max), n, (v) => { n = v; store.set(id + "-n", v); reset(); }));
    bar.append(seg([[true, R.max > 2 ? "Avec ordis" : "Contre l'ordi"], [false, R.max > 2 ? "Que des humains" : "À deux"]], cpu, (v) => { cpu = v; store.set(id + "-cpu", v); reset(); }),
      h("button", { class: "btn ghost", type: "button", onclick: reset }, "Nouvelle partie"));
    stage.append(bar, info, boardBox, status);
    reset();
    return () => clearTimeout(timer);
  };
}

S.lib.turnGame = turnGame;

/* ===== Retourne-tout (8 x 8) ===== */
const RV_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function rvFlips(b, i, p) {
  if (b[i]) return [];
  const x = i % 8, y = Math.floor(i / 8), out = [];
  for (const [dx, dy] of RV_DIRS) {
    const line = []; let cx = x + dx, cy = y + dy;
    while (cx >= 0 && cy >= 0 && cx < 8 && cy < 8 && b[cy * 8 + cx] && b[cy * 8 + cx] !== p) { line.push(cy * 8 + cx); cx += dx; cy += dy; }
    if (line.length && cx >= 0 && cy >= 0 && cx < 8 && cy < 8 && b[cy * 8 + cx] === p) out.push(...line);
  }
  return out;
}
const rvMoves = (b, p) => { const m = []; for (let i = 0; i < 64; i++) if (rvFlips(b, i, p).length) m.push(i); return m; };
S.rules.retourne = { title: "Retourne-tout", min: 2, max: 2,
  init: () => { const b = Array(64).fill(0); b[27] = b[36] = 2; b[28] = b[35] = 1; return { b, last: -1 }; },
  play(st, i, seat) {
    const p = seat + 1, fl = typeof i === "number" ? rvFlips(st.b, i, p) : [];
    if (!fl.length) return null;
    const b = st.b.slice(); b[i] = p; fl.forEach(k => { b[k] = p; });
    const foe = 1 - seat, state = { b, last: i };
    if (rvMoves(b, foe + 1).length) return { state, next: foe, winner: null };
    if (rvMoves(b, p).length) return { state, next: seat, winner: null };
    const a = b.filter(v => v === 1).length, c = b.filter(v => v === 2).length;
    return { state, next: foe, winner: a === c ? -1 : (a > c ? 0 : 1) };
  },
  info: (st, nameOf) => nameOf(0) + " : " + st.b.filter(v => v === 1).length + " · " + nameOf(1) + " : " + st.b.filter(v => v === 2).length,
  board(st, seat, canPlay, onMove) {
    const g = h("div", { class: "rv" }), legal = canPlay && seat >= 0 ? new Set(rvMoves(st.b, seat + 1)) : new Set();
    st.b.forEach((v, i) => {
      const b = h("button", { type: "button", class: (legal.has(i) ? "ok" : "") + (st.last === i ? " last" : ""), "aria-label": "Case " + (i % 8 + 1) + "," + (Math.floor(i / 8) + 1) }, v ? h("i", { class: "p" + v }) : "");
      b.disabled = !legal.has(i); b.addEventListener("click", () => onMove(i)); g.append(b);
    });
    return g;
  } };
const RV_T = [[100, -20, 10, 5], [-20, -40, -2, -2], [10, -2, 1, 1], [5, -2, 1, 0]];
const rvWeight = (i) => { const x = i % 8, y = Math.floor(i / 8); return RV_T[y < 4 ? y : 7 - y][x < 4 ? x : 7 - x]; };
function rvBot(st, seat) {
  const p = seat + 1, moves = rvMoves(st.b, p);
  let bestM = moves[0], bestS = -1e9;
  for (const m of moves) {
    const b = st.b.slice(); b[m] = p; rvFlips(st.b, m, p).forEach(k => { b[k] = p; });
    const foeMob = rvMoves(b, 3 - p).length;
    const sc = rvWeight(m) * 3 + rvFlips(st.b, m, p).length - foeMob * 2 + Math.random() * 3;
    if (sc > bestS) { bestS = sc; bestM = m; }
  }
  return bestM;
}

/* ===== Graines (semailles sur 12 trous) ===== */
S.rules.graines = { title: "Graines", min: 2, max: 2,
  init: () => ({ pits: Array(12).fill(4), store: [0, 0], moves: 0, last: -1 }),
  play(st, i, seat) {
    if (typeof i !== "number" || i < seat * 6 || i >= seat * 6 + 6 || !st.pits[i]) return null;
    const pits = st.pits.slice(), store = st.store.slice();
    let seeds = pits[i]; pits[i] = 0; let k = i;
    while (seeds) { k = (k + 1) % 12; if (k === i) continue; pits[k]++; seeds--; }
    const foeSide = (j) => Math.floor(j / 6) !== seat;
    while (foeSide(k) && (pits[k] === 2 || pits[k] === 3)) { store[seat] += pits[k]; pits[k] = 0; k = (k + 11) % 12; }
    const moves = st.moves + 1, foe = 1 - seat;
    const sideEmpty = (s) => pits.slice(s * 6, s * 6 + 6).every(v => !v);
    let winner = null;
    if (store[0] > 24 || store[1] > 24 || sideEmpty(foe) || moves >= 200) {
      for (let j = 0; j < 12; j++) { store[Math.floor(j / 6)] += pits[j]; pits[j] = 0; }
      winner = store[0] === store[1] ? -1 : (store[0] > store[1] ? 0 : 1);
    }
    return { state: { pits, store, moves, last: i }, next: foe, winner };
  },
  info: (st, nameOf) => "Graines gagnées : " + nameOf(0) + " " + st.store[0] + " · " + nameOf(1) + " " + st.store[1],
  board(st, seat, canPlay, onMove, nameOf) {
    const pit = (j) => {
      const b = h("button", { type: "button", class: "pit s" + Math.floor(j / 6) + (st.last === j ? " last" : ""), "aria-label": "Trou avec " + st.pits[j] + " graines" },
        h("span", { class: "seedbox" }, ...Array.from({ length: Math.min(st.pits[j], 12) }, () => h("i", {}))), h("b", {}, String(st.pits[j])));
      b.disabled = !canPlay || Math.floor(j / 6) !== seat || !st.pits[j]; b.addEventListener("click", () => onMove(j)); return b;
    };
    const top = h("div", { class: "pits" }), bot = h("div", { class: "pits" });
    for (let j = 11; j >= 6; j--) top.append(pit(j));
    for (let j = 0; j < 6; j++) bot.append(pit(j));
    return h("div", { class: "seeds-board" }, h("small", {}, nameOf(1)), top, bot, h("small", {}, nameOf(0)));
  } };
function grainesBot(st, seat) {
  let bestM = -1, bestS = -1e9;
  for (let i = seat * 6; i < seat * 6 + 6; i++) {
    if (!st.pits[i]) continue;
    const r = S.rules.graines.play(st, i, seat);
    let sc = r.state.store[seat] - st.store[seat];
    let worst = 0;
    for (let j = (1 - seat) * 6; j < (1 - seat) * 6 + 6; j++) if (r.state.pits[j]) { const r2 = S.rules.graines.play(r.state, j, 1 - seat); worst = Math.max(worst, r2.state.store[1 - seat] - r.state.store[1 - seat]); }
    sc = sc * 2 - worst * 1.5 + Math.random();
    if (sc > bestS) { bestS = sc; bestM = i; }
  }
  return bestM;
}

/* ===== Cinq en ligne (13 x 13) ===== */
const GN = 13;
function fiveLine(b, i, p) {
  const x = i % GN, y = Math.floor(i / GN);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const l = [i];
    for (const s of [1, -1]) for (let k = 1; k < 5; k++) { const nx = x + dx * k * s, ny = y + dy * k * s; if (nx < 0 || ny < 0 || nx >= GN || ny >= GN || b[ny * GN + nx] !== p) break; l.push(ny * GN + nx); }
    if (l.length >= 5) return l;
  }
  return null;
}
S.rules.cinq = { title: "Cinq en ligne", min: 2, max: 2,
  init: () => ({ b: Array(GN * GN).fill(0), last: -1, line: null }),
  play(st, i, seat) {
    if (typeof i !== "number" || i < 0 || i >= GN * GN || st.b[i]) return null;
    const b = st.b.slice(); b[i] = seat + 1;
    const line = fiveLine(b, i, seat + 1);
    return { state: { b, last: i, line }, next: 1 - seat, winner: line ? seat : (b.every(Boolean) ? -1 : null) };
  },
  board(st, seat, canPlay, onMove) {
    const g = h("div", { class: "gm" }), win = new Set(st.line || []);
    st.b.forEach((v, i) => {
      const b = h("button", { type: "button", class: (st.last === i ? "last" : "") + (win.has(i) ? " win" : ""), "aria-label": "Case " + (i % GN + 1) + "," + (Math.floor(i / GN) + 1) }, v ? h("i", { class: "p" + v }) : "");
      b.disabled = !canPlay || !!v; b.addEventListener("click", () => onMove(i)); g.append(b);
    });
    return g;
  } };
function cinqBot(st, seat) {
  const p = seat + 1, o = 2 - seat, b = st.b;
  if (b.every(v => !v)) return Math.floor(GN * GN / 2);
  const runScore = (i, who) => {
    const x = i % GN, y = Math.floor(i / GN); let total = 0;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let cnt = 1, open = 0;
      for (const s of [1, -1]) {
        let k = 1;
        for (; k < 5; k++) { const nx = x + dx * k * s, ny = y + dy * k * s; if (nx < 0 || ny < 0 || nx >= GN || ny >= GN) break; const v = b[ny * GN + nx]; if (v === who) cnt++; else { if (!v) open++; break; } }
        if (k === 5) open++;
      }
      total += cnt >= 5 ? 100000 : cnt === 4 ? (open === 2 ? 20000 : open ? 3000 : 0) : cnt === 3 ? (open === 2 ? 1500 : open ? 200 : 0) : cnt === 2 ? (open === 2 ? 60 : open ? 10 : 0) : open;
    }
    return total;
  };
  let bestM = -1, bestS = -1;
  for (let i = 0; i < b.length; i++) {
    if (b[i]) continue;
    const x = i % GN, y = Math.floor(i / GN); let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < GN && ny < GN && b[ny * GN + nx]) { near = true; break; } }
    if (!near) continue;
    const sc = runScore(i, p) * 1.1 + runScore(i, o) + Math.random() * 5;
    if (sc > bestS) { bestS = sc; bestM = i; }
  }
  return bestM;
}

/* ===== Banco ! (dés, 2 à 4) ===== */
S.rules.banco = { title: "Banco !", min: 2, max: 4, botDelay: 750,
  init: (n) => ({ scores: Array(n).fill(0), pot: 0, die: 0, who: -1, bust: false }),
  play(st, mv, seat, n) {
    const scores = st.scores.slice();
    if (mv === "roll") {
      const die = 1 + Math.floor(Math.random() * 6);
      if (die === 1) return { state: { scores, pot: 0, die, who: seat, bust: true }, next: (seat + 1) % n, winner: null };
      const pot = st.pot + die;
      if (scores[seat] + pot >= 100) { scores[seat] += pot; return { state: { scores, pot: 0, die, who: seat, bust: false }, next: seat, winner: seat }; }
      return { state: { scores, pot, die, who: seat, bust: false }, next: seat, winner: null };
    }
    if (mv === "stop" && st.pot > 0) { scores[seat] += st.pot; return { state: { scores, pot: 0, die: 0, who: seat, bust: false }, next: (seat + 1) % n, winner: null }; }
    return null;
  },
  board(st, seat, canPlay, onMove, nameOf) {
    const n = st.scores.length;
    const bars = h("div", { class: "banco-bars" }, ...st.scores.map((s, i) => h("div", { class: "banco-row" + (i === seat ? " now" : "") }, dot(i), h("span", {}, nameOf(i)),
      h("span", { class: "banco-track" }, h("i", { style: "width:" + Math.min(100, s) + "%;background:var(" + PCOL[i] + ")" }), i === seat && st.pot ? h("i", { class: "pot", style: "left:" + Math.min(100, s) + "%;width:" + Math.min(100 - Math.min(100, s), st.pot) + "%;background:var(" + PCOL[i] + ")" }) : null),
      h("b", {}, String(s)))));
    const face = h("div", { class: "banco-die" + (st.bust ? " bust" : "") }, st.die ? String(st.die) : "?");
    const msg = st.who < 0 ? "Lance le dé. Arrête-toi avant de tomber sur 1 !" : st.bust ? nameOf(st.who) + " fait 1 : tout est perdu pour ce tour !" : st.die ? "Ce tour : " + st.pot + " points en jeu." : nameOf(st.who) + " met ses points en banque.";
    const roll = h("button", { class: "btn", type: "button" }, "Lancer"), stop = h("button", { class: "btn ghost", type: "button" }, "Banco ! (garder " + st.pot + ")");
    roll.disabled = !canPlay; stop.disabled = !canPlay || !st.pot;
    roll.addEventListener("click", () => onMove("roll")); stop.addEventListener("click", () => onMove("stop"));
    void n;
    return h("div", { class: "board-col" }, bars, face, h("div", { class: "status" }, msg), h("div", { class: "bar" }, roll, stop));
  } };
function bancoBot(st, seat) {
  const lead = Math.max(...st.scores.filter((_, i) => i !== seat));
  const target = lead >= 80 ? 30 : st.scores[seat] > 80 ? 100 - st.scores[seat] : 20;
  return st.pot >= target ? "stop" : "roll";
}

/* ===== Bulles ===== */
function mountBulles(stage) {
  const GW = 10, GH = 12, CSZ = 40, W = GW * CSZ, H = GH * CSZ;
  const { c, ctx } = makeCanvas(W, H);
  const COLS = ["--coral", "--sun", "--teal", "--violet", "--sky"];
  let lv = store.get("bulles-lv", 4), g, score, over, hover = [];
  const sScore = stat("Score", 0), sBest = stat("Record", store.get("bulles-best-" + lv, 0)), status = h("div", { class: "status" });
  function reset() { g = Array.from({ length: GW }, () => Array.from({ length: GH }, () => irand(lv))); score = 0; over = false; hover = []; sScore.set(0); sBest.set(store.get("bulles-best-" + lv, 0)); status.textContent = "Touche un groupe d'au moins deux bulles de la même couleur."; draw(); }
  function group(x, y) {
    const col = g[x] && g[x][y]; if (col === undefined || col === null) return [];
    const seen = new Set([x + "," + y]), q = [[x, y]];
    while (q.length) { const [a, b] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = a + dx, ny = b + dy, k = nx + "," + ny; if (!seen.has(k) && g[nx] && g[nx][ny] === col) { seen.add(k); q.push([nx, ny]); } } }
    return [...seen].map(k => k.split(",").map(Number));
  }
  const anyMove = () => g.some((col, x) => col.some((v, y) => v !== null && group(x, y).length > 1));
  function pop(x, y) {
    if (over) { reset(); return; }
    const gr = group(x, y); if (gr.length < 2) return;
    gr.forEach(([a, b]) => { g[a][b] = null; });
    score += (gr.length - 1) * (gr.length - 1); sScore.set(score);
    g = g.map(col => { const k = col.filter(v => v !== null); return Array.from({ length: GH }, (_, i) => i < GH - k.length ? null : k[i - (GH - k.length)]); });
    g = g.filter(col => col.some(v => v !== null)); while (g.length < GW) g.push(Array(GH).fill(null));
    hover = [];
    if (!anyMove()) {
      over = true; const left = g.flat().filter(v => v !== null).length;
      if (!left) { score += 500; sScore.set(score); }
      let msg = left ? "Plus aucun groupe. Il reste " + left + " bulle" + (left > 1 ? "s" : "") + "." : "Tout est vidé ! Bonus de 500 points.";
      if (best("bulles-best-" + lv, score)) { sBest.set(score); msg += " Nouveau record !"; }
      status.textContent = msg + " Touche la grille pour rejouer.";
    }
    draw();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    const hs = new Set(hover.map(([a, b]) => a + "," + b));
    g.forEach((col, x) => col.forEach((v, y) => {
      if (v === null) return;
      const cx = x * CSZ + CSZ / 2, cy = y * CSZ + CSZ / 2, r = CSZ * (hs.has(x + "," + y) ? .46 : .4);
      ctx.fillStyle = tok(COLS[v]); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(cx - r * .35, cy - r * .35, r * .25, 0, 7); ctx.fill();
    }));
    if (over) overlay(ctx, W, H, "FIN", score + " points");
  }
  const cell = (e) => { const r = c.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * GW), Math.floor((e.clientY - r.top) / r.height * GH)]; };
  c.addEventListener("click", (e) => pop(...cell(e)));
  c.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || over) return; const gr = group(...cell(e)); hover = gr.length > 1 ? gr : []; draw(); });
  c.addEventListener("pointerleave", () => { hover = []; draw(); });
  c.style.margin = "0 auto"; c.style.cursor = "pointer";
  stage.append(h("div", { class: "bar" }, seg([[3, "Facile"], [4, "Moyen"], [5, "Difficile"]], lv, (v) => { lv = v; store.set("bulles-lv", v); reset(); }), h("button", { class: "btn ghost", type: "button", onclick: reset }, "Nouvelle grille")),
    h("div", { class: "stats" }, sScore.el, sBest.el), h("div", { class: "canvas-box" }, c), status);
  reset();
  return () => {};
}

/* ===== Alunissage ===== */
function mountAlunissage(stage) {
  const W = 640, H = 420;
  const { c, ctx } = makeCanvas(W, H);
  const keys = keyState({ ArrowLeft: "l", q: "l", a: "l", ArrowRight: "r", d: "r", ArrowUp: "t", z: "t", w: "t", " ": "t" });
  const sLv = stat("Niveau", 1), sFuel = stat("Carburant", 100), sBest = stat("Record", store.get("lune-best", 0) + " niv.");
  const status = h("div", { class: "status", "aria-live": "polite" });
  let lv, ship, ground, pad, state, fuel, stars, wait = 0;
  function terrain() {
    const pts = [], N = 24, padW = Math.max(3, 6 - Math.floor(lv / 2)), padAt = 2 + irand(N - padW - 4);
    let y = rand(H * .62, H * .8);
    for (let i = 0; i <= N; i++) {
      if (i > padAt && i <= padAt + padW) { pts.push([i * W / N, y]); continue; }
      y = Math.max(H * .45, Math.min(H - 20, y + rand(-1, 1) * (30 + lv * 4))); pts.push([i * W / N, y]);
    }
    ground = pts; pad = [padAt * W / N, (padAt + padW) * W / N, pts[padAt][1]];
    for (let i = padAt; i <= padAt + padW; i++) ground[i][1] = pad[2];
  }
  function level(n) {
    lv = n; sLv.set(n); terrain(); fuel = 100; sFuel.set(100);
    ship = { x: rand(80, W - 80), y: 40, vx: rand(-25, 25), vy: 0, a: 0 };
    stars = Array.from({ length: 40 }, () => [rand(0, W), rand(0, H * .5), Math.random()]);
    state = "ready"; status.textContent = "Pose-toi doucement sur la plateforme jaune, bien droit. Flèche haut ou Espace : moteur. Gauche et droite : tourner.";
  }
  const gy = (x) => { for (let i = 0; i < ground.length - 1; i++) if (x >= ground[i][0] && x <= ground[i + 1][0]) { const t = (x - ground[i][0]) / (ground[i + 1][0] - ground[i][0]); return ground[i][1] + (ground[i + 1][1] - ground[i][1]) * t; } return H; };
  function step(dt) {
    const k = keys.k;
    if (state === "ready") { if (k.t) state = "run"; draw(false); return; }
    if (state === "crash" || state === "landed") { wait -= dt; if (wait <= 0 && k.t) { if (state === "landed") level(lv + 1); else level(1); } draw(false); return; }
    const grav = 18 + lv * 2.2;
    if (k.l) ship.a -= 2.6 * dt; if (k.r) ship.a += 2.6 * dt;
    ship.a = Math.max(-1.4, Math.min(1.4, ship.a));
    const burn = k.t && fuel > 0;
    if (burn) { ship.vx += Math.sin(ship.a) * 62 * dt; ship.vy -= Math.cos(ship.a) * 62 * dt; fuel = Math.max(0, fuel - 9 * dt); sFuel.set(Math.round(fuel)); }
    ship.vy += grav * dt; ship.x += ship.vx * dt; ship.y += ship.vy * dt;
    if (ship.x < 0) ship.x += W; if (ship.x > W) ship.x -= W;
    if (ship.y + 12 >= gy(ship.x)) {
      const onPad = ship.x - 9 >= pad[0] && ship.x + 9 <= pad[1], soft = ship.vy < 40 && Math.abs(ship.vx) < 22 && Math.abs(ship.a) < .3;
      ship.y = gy(ship.x) - 12;
      if (onPad && soft) {
        state = "landed"; wait = .6; let msg = "Bien posé ! Niveau " + lv + " réussi.";
        if (best("lune-best", lv)) { sBest.set(lv + " niv."); msg += " Nouveau record !"; }
        status.textContent = msg + " Moteur pour le niveau suivant.";
      } else { state = "crash"; wait = .8; status.textContent = (onPad ? "Trop vite ou penché : c'est le crash." : "Raté, il faut se poser sur la plateforme.") + " Moteur pour recommencer au niveau 1."; }
    }
    draw(burn);
  }
  function draw(burn) {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    stars.forEach(([x, y, b]) => { ctx.fillStyle = "rgba(255,255,255," + (.3 + b * .5) + ")"; ctx.fillRect(x, y, 2, 2); });
    ctx.fillStyle = tok("--board-dim"); ctx.beginPath(); ctx.moveTo(0, H); ground.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.lineTo(W, H); ctx.fill();
    ctx.fillStyle = tok("--sun"); ctx.fillRect(pad[0], pad[2] - 3, pad[1] - pad[0], 5);
    ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.a);
    if (state === "crash") { ctx.fillStyle = tok("--coral"); for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(Math.cos(i) * 12, Math.sin(i * 2) * 8, 5, 0, 7); ctx.fill(); } }
    else {
      if (burn) { ctx.fillStyle = tok("--sun"); ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(0, 10 + rand(12, 22)); ctx.lineTo(5, 10); ctx.fill(); }
      ctx.fillStyle = tok("--board-ink"); rr(ctx, -9, -12, 18, 18, 5);
      ctx.fillStyle = tok("--sky"); ctx.beginPath(); ctx.arc(0, -4, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = tok("--board-ink"); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, 5); ctx.lineTo(-12, 12); ctx.moveTo(8, 5); ctx.lineTo(12, 12); ctx.stroke();
    }
    ctx.restore();
    const ok = (v, lim) => Math.abs(v) < lim ? tok("--teal") : tok("--coral");
    ctx.font = "600 13px " + tok("--f-body"); ctx.textAlign = "left";
    ctx.fillStyle = ok(ship.vy, 40); ctx.fillText("Chute " + Math.round(ship.vy), 12, 22);
    ctx.fillStyle = ok(ship.vx, 22); ctx.fillText("Dérive " + Math.round(ship.vx), 12, 40);
    ctx.fillStyle = ok(ship.a, .3); ctx.fillText("Pente " + Math.round(ship.a * 57) + "°", 12, 58);
    if (state === "ready") overlay(ctx, W, H, "ALUNISSAGE", "Moteur pour commencer");
  }
  const tp = touchPads(null);
  tp.set([{ name: "Fusée", col: "--sky", left: "ArrowLeft", right: "ArrowRight", fire: "ArrowUp", fireLabel: "Moteur" }]);
  c.style.margin = "0 auto";
  stage.append(h("div", { class: "stats" }, sLv.el, sFuel.el, sBest.el), h("div", { class: "canvas-box" }, c), status, tp.el);
  level(1);
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); };
}

/* ===== Mots mêlés ===== */
const THEMES = {
  "Animaux": ["CHAT", "LAPIN", "TIGRE", "ZEBRE", "HIBOU", "REQUIN", "TORTUE", "CHEVAL", "PANDA", "RENARD", "LOUP", "GIRAFE", "CASTOR", "MOUTON"],
  "Fruits": ["POMME", "POIRE", "CERISE", "BANANE", "FRAISE", "MANGUE", "ORANGE", "CITRON", "KIWI", "PRUNE", "MELON", "RAISIN", "ANANAS", "FIGUE"],
  "Sports": ["FOOT", "TENNIS", "JUDO", "RUGBY", "BOXE", "SKI", "SURF", "VOILE", "GOLF", "KARATE", "BASKET", "ESCRIME", "AVIRON", "HANDBALL"],
  "Espace": ["LUNE", "SOLEIL", "COMETE", "ETOILE", "FUSEE", "MARS", "ORBITE", "GALAXIE", "PLANETE", "SATURNE", "CRATERE", "ASTRE", "VENUS", "METEORE"]
};
function mountMots(stage) {
  const N = 10;
  let theme = store.get("mots-theme", "Animaux"), grid, words, found, sel = null, t0, timer = null, done;
  const sFound = stat("Trouvés", "0/8"), sTime = stat("Temps", "0 s"), sBest = stat("Record", "–");
  const status = h("div", { class: "status", "aria-live": "polite" }), gridEl = h("div", { class: "mm" }), listEl = h("div", { class: "mm-list" });
  function build() {
    for (let tries = 0; tries < 50; tries++) {
      const g = Array(N * N).fill(""), pool = shuffle(THEMES[theme].slice()), placed = [];
      for (const w of pool) {
        if (placed.length === 8) break;
        let ok = false;
        for (let a = 0; a < 120 && !ok; a++) {
          const [dx, dy] = [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1], [1, -1], [-1, 1], [-1, -1]][irand(placed.length < 4 ? 3 : 8)];
          const x = irand(N), y = irand(N), ex = x + dx * (w.length - 1), ey = y + dy * (w.length - 1);
          if (ex < 0 || ey < 0 || ex >= N || ey >= N) continue;
          let fits = true; for (let k = 0; k < w.length; k++) { const v = g[(y + dy * k) * N + x + dx * k]; if (v && v !== w[k]) { fits = false; break; } }
          if (!fits) continue;
          const cells = []; for (let k = 0; k < w.length; k++) { const i = (y + dy * k) * N + x + dx * k; g[i] = w[k]; cells.push(i); }
          placed.push({ w, cells }); ok = true;
        }
      }
      if (placed.length === 8) { const A = "ABCDEFGHIJKLMNOPRSTUVE"; grid = g.map(v => v || A[irand(A.length)]); words = placed; return; }
    }
  }
  function reset() {
    clearInterval(timer); build(); found = new Set(); sel = null; done = false; t0 = performance.now();
    sFound.set("0/8"); sBest.set(store.get("mots-best", null) ? store.get("mots-best", 0) + " s" : "–");
    timer = setInterval(() => { if (!done) sTime.set(Math.floor((performance.now() - t0) / 1000) + " s"); }, 500);
    status.textContent = "Touche la première lettre d'un mot, puis la dernière. Les mots peuvent être à l'envers ou en diagonale.";
    render();
  }
  function lineCells(a, b) {
    const ax = a % N, ay = Math.floor(a / N), bx = b % N, by = Math.floor(b / N), dx = Math.sign(bx - ax), dy = Math.sign(by - ay);
    const len = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    if (!(ax === bx || ay === by || Math.abs(bx - ax) === Math.abs(by - ay))) return null;
    return Array.from({ length: len + 1 }, (_, k) => (ay + dy * k) * N + ax + dx * k);
  }
  function tap(i) {
    if (done) return;
    if (sel === null) { sel = i; render(); return; }
    const cells = lineCells(sel, i); sel = null;
    if (cells) {
      const key = cells.join(), rev = cells.slice().reverse().join();
      const w = words.find(x => !found.has(x.w) && (x.cells.join() === key || x.cells.join() === rev));
      if (w) {
        found.add(w.w); sFound.set(found.size + "/8");
        if (found.size === 8) {
          done = true; const t = Math.round((performance.now() - t0) / 1000);
          let msg = "Bravo, les 8 mots en " + t + " s !"; if (best("mots-best", t, true)) { sBest.set(t + " s"); msg += " Nouveau record !"; }
          status.textContent = msg;
        }
      }
    }
    render();
  }
  function render() {
    gridEl.textContent = ""; const fc = new Set(); words.filter(w => found.has(w.w)).forEach(w => w.cells.forEach(i => fc.add(i)));
    grid.forEach((L, i) => { const b = h("button", { type: "button", class: (fc.has(i) ? "f" : "") + (sel === i ? " sel" : "") }, L); b.addEventListener("click", () => tap(i)); gridEl.append(b); });
    listEl.textContent = ""; words.forEach(w => listEl.append(h("span", { class: found.has(w.w) ? "got" : "" }, w.w)));
  }
  stage.append(h("div", { class: "bar" }, seg(Object.keys(THEMES).map(k => [k, k]), theme, (v) => { theme = v; store.set("mots-theme", v); reset(); }), h("button", { class: "btn ghost", type: "button", onclick: reset }, "Nouvelle grille")),
    h("div", { class: "stats" }, sFound.el, sTime.el, sBest.el), gridEl, listEl, status);
  reset();
  return () => clearInterval(timer);
}

/* ===== Taupes en folie (1 à 4, chacun sa couleur) ===== */
function mountTaupes(stage) {
  const W = 560, H = 420, COLS = 4, ROWS = 3, DUR = 40;
  const { c, ctx } = makeCanvas(W, H);
  let n = store.get("taupes-n", 1), bots = store.get("taupes-bots", true), holes, score, state, t, spawnT, botT;
  const sEls = [0, 1, 2, 3].map(i => stat(PNAME[i], 0)), statsBox = h("div", { class: "stats" }), sTime = stat("Temps", DUR);
  const status = h("div", { class: "status", "aria-live": "polite" });
  const players = () => n === 1 && !bots ? 1 : (bots ? 4 : n);
  const isBot = (i) => i >= n;
  function setup() {
    holes = Array.from({ length: COLS * ROWS }, (_, i) => ({ x: 70 + (i % COLS) * 140, y: 110 + Math.floor(i / COLS) * 120, who: -1, up: 0, life: 0, gold: false }));
    score = [0, 0, 0, 0]; state = "ready"; t = DUR; spawnT = 0; botT = Array(4).fill(0);
    statsBox.textContent = ""; for (let i = 0; i < players(); i++) { sEls[i].set(0); sEls[i].el.querySelector("small").textContent = PNAME[i] + (isBot(i) ? " (ordi)" : ""); statsBox.append(sEls[i].el); } statsBox.append(sTime.el); sTime.set(DUR);
    status.textContent = players() === 1 ? "Tape les taupes avant qu'elles ne replongent. Les dorées valent 3 points." : "Chacun tape les taupes de SA couleur (+1, dorée +3). Tape celles des ordis pour les empêcher de marquer. Touchez l'écran pour commencer.";
  }
  function whack(hole, by) {
    if (hole.who < 0 || hole.up < .5) return false;
    score[by] += hole.gold ? 3 : 1; sEls[by].set(score[by]);
    hole.who = -1; hole.up = 0; return true;
  }
  function step(dt) {
    if (state === "run") {
      t -= dt; sTime.set(Math.max(0, Math.ceil(t)));
      spawnT -= dt;
      const rate = .55 - (1 - t / DUR) * .25;
      if (spawnT <= 0) { spawnT = rate * (players() > 1 ? .7 : 1); const free = holes.filter(o => o.who < 0); if (free.length) { const o = free[irand(free.length)]; o.who = irand(players()); o.life = rand(.9, 1.5) - (1 - t / DUR) * .4; o.gold = Math.random() < .1; } }
      holes.forEach(o => { if (o.who >= 0) { o.up = Math.min(1, o.up + dt * 6); o.life -= dt; if (o.life <= 0) { o.who = -1; o.up = 0; } } });
      for (let i = 0; i < players(); i++) if (isBot(i)) {
        botT[i] -= dt;
        if (botT[i] <= 0) { botT[i] = rand(.35, .8); const target = holes.find(o => o.who === i && o.up >= .5); if (target && Math.random() < .8) whack(target, i); }
      }
      if (t <= 0) {
        state = "over"; const p = players();
        if (p === 1) { let msg = "Temps écoulé : " + score[0] + " points."; if (best("taupes-best", score[0])) msg += " Nouveau record !"; status.textContent = msg + " Touchez l'écran pour rejouer."; }
        else { const m = Math.max(...score.slice(0, p)), w = score.slice(0, p).map((s, i) => s === m ? i : -1).filter(i => i >= 0); status.textContent = (w.length > 1 ? "Égalité entre " + w.map(i => PNAME[i]).join(" et ") : PNAME[w[0]] + (isBot(w[0]) ? " (ordi)" : "") + " gagne avec " + m + " points") + ". Touchez l'écran pour rejouer."; }
      }
    }
    draw();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    holes.forEach(o => {
      ctx.fillStyle = "#0b0f1e"; ctx.beginPath(); ctx.ellipse(o.x, o.y + 30, 48, 16, 0, 0, 7); ctx.fill();
      if (o.who >= 0) {
        const lift = o.up * 46; ctx.save(); ctx.beginPath(); ctx.rect(o.x - 60, o.y - 80, 120, 110); ctx.clip();
        ctx.fillStyle = o.gold ? tok("--sun") : tok(players() === 1 ? "--violet" : PCOL[o.who]);
        ctx.beginPath(); ctx.ellipse(o.x, o.y + 40 - lift, 30, 36, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(o.x - 10, o.y + 26 - lift, 6, 0, 7); ctx.arc(o.x + 10, o.y + 26 - lift, 6, 0, 7); ctx.fill();
        ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(o.x - 9, o.y + 27 - lift, 3, 0, 7); ctx.arc(o.x + 11, o.y + 27 - lift, 3, 0, 7); ctx.fill();
        ctx.fillStyle = "#f3a6b7"; ctx.beginPath(); ctx.arc(o.x, o.y + 38 - lift, 5, 0, 7); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = tok("--board-dim"); ctx.beginPath(); ctx.ellipse(o.x, o.y + 34, 52, 12, 0, 0, Math.PI); ctx.fill();
    });
    if (state === "ready") overlay(ctx, W, H, "TAUPES EN FOLIE", "Touche l'écran ou clique pour commencer");
    if (state === "over") overlay(ctx, W, H, "FINI !", "Touche pour rejouer");
  }
  c.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state !== "run") { if (state === "over") setup(); state = "run"; return; }
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    const o = holes.find(o => Math.abs(o.x - x) < 55 && y > o.y - 50 && y < o.y + 45);
    if (!o || o.who < 0) return;
    if (players() === 1) whack(o, 0);
    else if (o.who < n) whack(o, o.who);
    else { o.who = -1; o.up = 0; }
  });
  c.style.margin = "0 auto"; c.style.touchAction = "none";
  stage.append(h("div", { class: "bar" },
    seg([[1, "1 joueur"], [2, "2"], [3, "3"], [4, "4"]], n, (v) => { n = v; store.set("taupes-n", v); setup(); }),
    seg([[true, "Avec ordis"], [false, "Sans ordis"]], bots, (v) => { bots = v; store.set("taupes-bots", v); setup(); })),
    statsBox, h("div", { class: "canvas-box" }, c), status);
  setup();
  const stop = rafLoop(step);
  return () => stop();
}

/* ===== Empileur 3D ===== */
function mountEmpileur(stage) {
  const sH = stat("Étages", 0), sBest = stat("Record", store.get("empile-best", 0));
  const status = h("div", { class: "status", "aria-live": "polite" }, "Chargement de la 3D…");
  stage.append(h("div", { class: "stats" }, sH.el, sBest.el), status);
  let dead = false, cleanup = () => {};
  loadThree().then((THREE) => {
    if (dead) return;
    const v = make3D(stage, THREE, .75); stage.insertBefore(v.box, status);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(tok("--board"));
    const cam = new THREE.PerspectiveCamera(45, 4 / 3, .1, 200);
    scene.add(new THREE.AmbientLight(0xffffff, .55)); const sun = new THREE.DirectionalLight(0xffffff, .8); sun.position.set(6, 12, 8); scene.add(sun);
    const BH = 1;
    let stack, moving, axis, dir, speed, state, falling, camY;
    const color = (i) => new THREE.Color().setHSL((0.55 + i * 0.035) % 1, .55, .58);
    function block(w, d, x, y, z, i) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, BH, d), new THREE.MeshLambertMaterial({ color: color(i) })); m.position.set(x, y, z); scene.add(m); return { m, w, d, x, z }; }
    function reset() {
      [...(stack || []), ...(falling || []).map(f => f.b)].forEach(b => { scene.remove(b.m); b.m.geometry.dispose(); });
      if (moving) { scene.remove(moving.m); moving.m.geometry.dispose(); }
      stack = [block(5, 5, 0, 0, 0, 0)]; falling = []; moving = null; axis = "x"; speed = 4.5; state = "ready"; camY = 6; sH.set(0);
      status.textContent = "Touche l'écran, clique ou Espace pour poser le bloc. Ce qui dépasse tombe.";
      spawn();
    }
    function spawn() {
      const top = stack[stack.length - 1], i = stack.length;
      axis = i % 2 ? "x" : "z"; dir = 1;
      moving = block(top.w, top.d, axis === "x" ? -7 : top.x, i * BH, axis === "z" ? -7 : top.z, i);
    }
    function drop() {
      if (state === "over") { reset(); return; }
      if (state === "ready") state = "run";
      const top = stack[stack.length - 1], m = moving;
      const delta = axis === "x" ? m.m.position.x - top.x : m.m.position.z - top.z, size = axis === "x" ? top.w : top.d, keep = size - Math.abs(delta);
      if (keep <= 0.05) { state = "over"; falling.push({ b: m, vy: 0 }); moving = null; finish(); return; }
      const nx = axis === "x" ? top.x + delta / 2 : top.x, nz = axis === "z" ? top.z + delta / 2 : top.z;
      scene.remove(m.m); m.m.geometry.dispose();
      const perfect = Math.abs(delta) < .12, w = axis === "x" ? (perfect ? top.w : keep) : top.w, d = axis === "z" ? (perfect ? top.d : keep) : top.d;
      const placed = block(w, d, perfect ? top.x : nx, stack.length * BH, perfect ? top.z : nz, stack.length); stack.push(placed);
      if (!perfect) {
        const cut = size - keep, cx = axis === "x" ? nx + Math.sign(delta) * (keep / 2 + cut / 2) : top.x, cz = axis === "z" ? nz + Math.sign(delta) * (keep / 2 + cut / 2) : top.z;
        falling.push({ b: block(axis === "x" ? cut : top.w, axis === "z" ? cut : top.d, cx, (stack.length - 1) * BH, cz, stack.length - 1), vy: 0 });
      }
      sH.set(stack.length - 1); speed = Math.min(9, speed + .15);
      if (perfect) status.textContent = "Parfait !";
      spawn();
    }
    function finish() {
      const sc = stack.length - 1; let msg = sc + " étage" + (sc > 1 ? "s" : "") + ".";
      if (best("empile-best", sc)) { sBest.set(sc); msg += " Nouveau record !"; }
      status.textContent = msg + " Touche pour rejouer.";
    }
    const onKey = (e) => { if (e.key === " ") { e.preventDefault(); drop(); } };
    document.addEventListener("keydown", onKey);
    v.el.addEventListener("pointerdown", (e) => { e.preventDefault(); drop(); });
    const ro = new ResizeObserver(() => { v.size(); }); ro.observe(v.box); v.size();
    reset();
    const stop = rafLoop((dt) => {
      if (moving && state !== "over") {
        const p = moving.m.position, k = axis === "x" ? "x" : "z";
        if (state === "run") { p[k] += dir * speed * dt; if (Math.abs(p[k]) > 7) { p[k] = Math.sign(p[k]) * 7; dir *= -1; } }
      }
      falling.forEach(f => { f.vy -= 20 * dt; f.b.m.position.y += f.vy * dt; f.b.m.rotation.x += dt; });
      falling = falling.filter(f => { if (f.b.m.position.y < -30) { scene.remove(f.b.m); f.b.m.geometry.dispose(); return false; } return true; });
      camY += ((stack.length) * BH + 6 - camY) * Math.min(1, dt * 3);
      cam.position.set(9, camY, 9); cam.lookAt(0, camY - 6, 0);
      v.renderer.render(scene, cam);
    });
    cleanup = () => { stop(); ro.disconnect(); document.removeEventListener("keydown", onKey); v.renderer.dispose(); };
  }).catch(() => { status.textContent = "La 3D n'a pas pu se charger. Vérifie ta connexion puis recharge la page."; });
  return () => { dead = true; cleanup(); };
}

/* ===== Tir à l'arc 3D (1 à 4, chacun son tour) ===== */
function mountArc(stage, opts) {
  const ARROWS = 5, enLigne = opts && opts.surScore;
  let n = enLigne ? 1 : store.get("arc-n", 1);
  const status = h("div", { class: "status", "aria-live": "polite" }, "Chargement de la 3D…");
  const scoreBox = h("div", { class: "stats" });
  stage.append(enLigne ? "" : h("div", { class: "bar" }, seg([[1, "1 joueur"], [2, "2"], [3, "3"], [4, "4"]], n, (v) => { n = v; store.set("arc-n", v); if (restart) restart(); })), enLigne ? "" : scoreBox, status);
  let dead = false, cleanup = () => {}, restart = null;
  loadThree().then((THREE) => {
    if (dead) return;
    const v = make3D(stage, THREE, .62); stage.insertBefore(v.box, status);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(tok("--sky"));
    const cam = new THREE.PerspectiveCamera(50, 1 / .62, .1, 300); cam.position.set(0, 1.6, 0); cam.lookAt(0, 1.6, -40);
    scene.add(new THREE.AmbientLight(0xffffff, .65)); const sun = new THREE.DirectionalLight(0xffffff, .7); sun.position.set(-10, 20, 10); scene.add(sun);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--teal")) })); grass.rotation.x = -Math.PI / 2; scene.add(grass);
    const DIST = 30, TY = 1.6, target = new THREE.Group();
    const ringCols = ["#ffffff", "#ffffff", "#222a44", "#222a44", "#3b82f6", "#3b82f6", "#ef4444", "#ef4444", "#facc15", "#facc15"];
    for (let k = 0; k < 10; k++) { const r = 1.5 * (10 - k) / 10; const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: ringCols[k] })); m.position.z = k * .002; target.add(m); }
    const stand = new THREE.Mesh(new THREE.BoxGeometry(.2, 1.6, .2), new THREE.MeshLambertMaterial({ color: 0x8b5a2b })); stand.position.set(0, -1.3, -.2); target.add(stand);
    target.position.set(0, TY, -DIST); scene.add(target);
    const sight = new THREE.Mesh(new THREE.RingGeometry(.07, .1, 24), new THREE.MeshBasicMaterial({ color: 0x111111 })); scene.add(sight);
    const arrowGeo = new THREE.CylinderGeometry(.02, .02, .9, 6); arrowGeo.rotateX(Math.PI / 2);
    let scores, shots, turn, phase, aimX, aimY, t, wind, flying, stuck = [];
    const sEls = [0, 1, 2, 3].map(i => stat(PNAME[i], 0));
    function reset() {
      stuck.forEach(a => scene.remove(a)); stuck = [];
      scores = Array(n).fill(0); shots = Array(n).fill(0); turn = 0; scoreBox.textContent = "";
      for (let i = 0; i < n; i++) { sEls[i].set(0); scoreBox.append(sEls[i].el); }
      newShot();
    }
    restart = reset;
    function newShot() {
      phase = "x"; t = 0; aimX = 0; aimY = 0; wind = rand(-1, 1) * 1.4; flying = null;
      say();
    }
    function say() {
      const who = n > 1 ? PNAME[turn] + ", flèche " + (shots[turn] + 1) + "/" + ARROWS + ". " : "Flèche " + (shots[turn] + 1) + "/" + ARROWS + ". ";
      const w = Math.abs(wind) < .2 ? "Pas de vent." : "Vent vers la " + (wind > 0 ? "droite" : "gauche") + " (" + (Math.abs(wind) < .7 ? "léger" : "fort") + ").";
      status.textContent = who + w + (phase === "x" ? " Touche pour fixer la visée de gauche à droite." : phase === "y" ? " Touche pour fixer la hauteur et tirer." : "");
    }
    function act() {
      if (phase === "x") { phase = "y"; t = 0; say(); }
      else if (phase === "y") {
        phase = "fly";
        const a = new THREE.Mesh(arrowGeo, new THREE.MeshLambertMaterial({ color: new THREE.Color(tok(PCOL[turn])) }));
        a.position.set(0, 1.5, -1); scene.add(a);
        flying = { m: a, tx: aimX + wind * .9, ty: TY + aimY, p: 0 };
      } else if (phase === "done") {
        if (shots.every(s => s >= ARROWS)) { if (!enLigne) reset(); return; }
        do { turn = (turn + 1) % n; } while (shots[turn] >= ARROWS);
        newShot();
      }
    }
    const onKey = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); act(); } };
    document.addEventListener("keydown", onKey);
    v.el.addEventListener("pointerdown", (e) => { e.preventDefault(); act(); });
    const ro = new ResizeObserver(() => v.size()); ro.observe(v.box); v.size();
    reset();
    const stop = rafLoop((dt) => {
      t += dt;
      if (phase === "x") aimX = Math.sin(t * 2.2) * 2.2;
      if (phase === "y") aimY = Math.sin(t * 2.6) * 2.2;
      sight.position.set(aimX, TY + aimY, -DIST + .05); sight.visible = phase === "x" || phase === "y";
      if (flying) {
        flying.p = Math.min(1, flying.p + dt * 1.6);
        const p = flying.p, z = -1 - (DIST - 1.05) * p, x = flying.tx * p, y = 1.5 + (flying.ty - 1.5) * p + Math.sin(p * Math.PI) * .5;
        flying.m.position.set(x, y, z); flying.m.lookAt(x * 1.01, y, z - 1);
        if (p >= 1) {
          const d = Math.hypot(flying.tx, flying.ty - TY), pts = d > 1.5 ? 0 : Math.min(10, 10 - Math.floor(d / .15));
          scores[turn] += pts; shots[turn]++; sEls[turn].set(scores[turn]); stuck.push(flying.m); flying = null; phase = "done";
          if (enLigne) opts.surScore(pts);
          let msg = (pts ? pts + " point" + (pts > 1 ? "s" : "") + " !" : "À côté !");
          if (shots.every(s => s >= ARROWS)) {
            if (n === 1) { msg += " Total : " + scores[0] + "/" + ARROWS * 10 + "."; if (best("arc-best", scores[0])) msg += " Nouveau record !"; }
            else { const m = Math.max(...scores), w = scores.map((s, i) => s === m ? i : -1).filter(i => i >= 0); msg += " " + (w.length > 1 ? "Égalité !" : PNAME[w[0]] + " gagne avec " + m + " points !"); }
            msg += enLigne ? " Attends que les autres finissent." : " Touche pour rejouer.";
          } else msg += " Touche pour continuer.";
          status.textContent = msg;
        }
      }
      v.renderer.render(scene, cam);
    });
    cleanup = () => { stop(); ro.disconnect(); document.removeEventListener("keydown", onKey); v.renderer.dispose(); };
  }).catch(() => { status.textContent = "La 3D n'a pas pu se charger. Vérifie ta connexion puis recharge la page."; });
  return () => { dead = true; cleanup(); };
}

/* ===== Styles ===== */
document.head.append(h("style", {}, `
.rv { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; width: min(100%, 440px); padding: 8px; background: color-mix(in srgb, var(--teal) 55%, var(--board)); border-radius: 14px; border: 3px solid var(--hard); }
.rv button { aspect-ratio: 1; border: 0; border-radius: 6px; background: color-mix(in srgb, var(--teal) 75%, #0b3d2e); display: grid; place-items: center; padding: 0; }
.rv button.ok { box-shadow: inset 0 0 0 3px rgba(255,255,255,.35); cursor: pointer; }
.rv button.last { box-shadow: inset 0 0 0 3px var(--sun); }
.rv i, .gm i { width: 78%; height: 78%; border-radius: 50%; display: block; }
.rv i.p1, .gm i.p1 { background: var(--coral); box-shadow: inset -3px -3px 0 rgba(0,0,0,.2); } .rv i.p2, .gm i.p2 { background: var(--sun); box-shadow: inset -3px -3px 0 rgba(0,0,0,.2); }
.gm { display: grid; grid-template-columns: repeat(13, 1fr); width: min(100%, 470px); background: var(--board); border: 3px solid var(--hard); border-radius: 12px; padding: 6px; }
.gm button { aspect-ratio: 1; border: 0; padding: 0; display: grid; place-items: center; background: linear-gradient(var(--board-dim), var(--board-dim)) center / 100% 1px no-repeat, linear-gradient(var(--board-dim), var(--board-dim)) center / 1px 100% no-repeat; }
.gm button.last i { outline: 2px solid var(--board-ink); } .gm button.win i { outline: 3px solid var(--teal); }
.seeds-board { box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; align-items: center; padding: 12px; background: color-mix(in srgb, var(--sun) 30%, var(--board)); border: 3px solid var(--hard); border-radius: 40px; width: min(100%, 560px); }
.seeds-board small { color: var(--board-ink); font-weight: 700; }
.pits { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: clamp(3px, 1.5vw, 8px); width: 100%; }
.pit { min-width: 0; aspect-ratio: 1; border-radius: 50%; border: 2px solid rgba(0,0,0,.25); background: rgba(0,0,0,.28); display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--board-ink); padding: 4px; }
.pit:not(:disabled) { cursor: pointer; box-shadow: 0 0 0 3px var(--board-ink); }
.pit.last { outline: 3px dashed var(--board-ink); }
.pit b { font-size: .85rem; }
.seedbox { display: flex; flex-wrap: wrap; gap: 2px; justify-content: center; max-width: 80%; }
.seedbox i { width: clamp(4px, 1.4vw, 7px); height: clamp(4px, 1.4vw, 7px); border-radius: 50%; background: var(--sun); }
.banco-bars { display: flex; flex-direction: column; gap: 6px; width: min(100%, 460px); }
.board-col { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; }
.banco-row { display: grid; grid-template-columns: 14px minmax(70px, 110px) 1fr 36px; gap: 8px; align-items: center; padding: 4px 8px; border-radius: 10px; }
.banco-row.now { background: var(--bg); }
.banco-track { position: relative; height: 14px; background: var(--bg); border: 2px solid var(--line); border-radius: 999px; overflow: hidden; }
.banco-track i { position: absolute; left: 0; top: 0; bottom: 0; } .banco-track i.pot { opacity: .4; }
.banco-die { width: 80px; height: 80px; border: 3px solid var(--hard); border-radius: 18px; display: grid; place-items: center; font-family: var(--f-display); font-size: 2.4rem; background: var(--surface); box-shadow: 4px 4px 0 var(--hard); }
.banco-die.bust { background: var(--coral); color: #fff; }
.mm { display: grid; grid-template-columns: repeat(10, 1fr); gap: 3px; width: min(100%, 440px); }
.mm button { aspect-ratio: 1; border: 2px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); font-weight: 700; font-size: clamp(.8rem, 3.6vw, 1.1rem); padding: 0; }
.mm button.f { background: color-mix(in srgb, var(--teal) 40%, var(--surface)); }
.mm button.sel { background: var(--sun); color: #1A2240; border-color: var(--hard); }
.mm-list { display: flex; flex-wrap: wrap; gap: 6px 12px; justify-content: center; max-width: 460px; }
.mm-list span { font-weight: 600; letter-spacing: .05em; } .mm-list span.got { text-decoration: line-through; opacity: .5; }
`));

/* ===== Vignettes ===== */
const art = {
  retourne(ctx, W, H, T) { ctx.fillStyle = T("--teal"); ctx.fillRect(90, 0, 120, 120); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = [[0, 1, 2, 0], [1, 1, 2, 2], [0, 2, 1, 0], [0, 0, 2, 1]][j][i]; if (!v) continue; ctx.fillStyle = T(v === 1 ? "--coral" : "--sun"); ctx.beginPath(); ctx.arc(105 + i * 30, 15 + j * 30, 11, 0, 7); ctx.fill(); } },
  graines(ctx, W, H, T, rr) { ctx.fillStyle = T("--sun"); ctx.globalAlpha = .35; rr(ctx, 30, 22, 240, 76, 38); ctx.globalAlpha = 1; for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.arc(62 + i * 35, 44 + r * 34, 13, 0, 7); ctx.fill(); ctx.fillStyle = T("--sun"); for (let k = 0; k < (i + r * 2) % 5 + 1; k++) { ctx.beginPath(); ctx.arc(57 + i * 35 + (k % 3) * 5, 41 + r * 34 + Math.floor(k / 3) * 6, 2.5, 0, 7); ctx.fill(); } } },
  cinq(ctx, W, H, T) { ctx.strokeStyle = T("--board-dim"); for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(80 + i * 18, 6); ctx.lineTo(80 + i * 18, 114); ctx.stroke(); ctx.beginPath(); ctx.moveTo(70, 12 + i * 13); ctx.lineTo(230, 12 + i * 13); ctx.stroke(); } [[2, 2], [3, 3], [4, 4], [5, 5], [6, 6]].forEach(([x, y]) => { ctx.fillStyle = T("--coral"); ctx.beginPath(); ctx.arc(80 + x * 18, 12 + y * 13, 6, 0, 7); ctx.fill(); }); [[3, 2], [5, 3], [4, 6], [2, 5]].forEach(([x, y]) => { ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.arc(80 + x * 18, 12 + y * 13, 6, 0, 7); ctx.fill(); }); },
  banco(ctx, W, H, T, rr) { ctx.fillStyle = T("--surface"); rr(ctx, 115, 25, 70, 70, 14); ctx.fillStyle = T("--ink"); [[135, 45], [165, 45], [150, 60], [135, 75], [165, 75]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }); PCOL.forEach((c, i) => { ctx.fillStyle = T(c); ctx.fillRect(20, 20 + i * 22, 30 + i * 12, 10); }); },
  bulles(ctx, W, H, T) { const C = ["--coral", "--sun", "--teal", "--violet"]; for (let x = 0; x < 12; x++) for (let y = 0; y < 5; y++) { ctx.fillStyle = T(C[(x * 7 + y * 3 + (x > 5 ? 1 : 0)) % 4]); ctx.beginPath(); ctx.arc(40 + x * 20, 20 + y * 20, 9, 0, 7); ctx.fill(); } },
  alunissage(ctx, W, H, T) { ctx.fillStyle = T("--board-dim"); ctx.beginPath(); ctx.moveTo(0, 120); [[0, 90], [60, 70], [100, 95], [150, 95], [200, 60], [250, 85], [300, 70], [300, 120]].forEach(([x, y]) => ctx.lineTo(x, y)); ctx.fill(); ctx.fillStyle = T("--sun"); ctx.fillRect(100, 93, 50, 4); ctx.fillStyle = T("--board-ink"); ctx.fillRect(117, 40, 16, 16); ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.moveTo(120, 56); ctx.lineTo(125, 70); ctx.lineTo(130, 56); ctx.fill(); },
  mots(ctx, W, H, T) { const L = "LUNECHATKIWIPOMMEZEBRESOLEIL"; ctx.font = "700 13px " + T("--f-body"); ctx.textAlign = "center"; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { ctx.fillStyle = j === 1 && i < 4 ? T("--sun") : T("--board-ink"); ctx.fillText(L[(i * 4 + j) % L.length], 100 + i * 20, 30 + j * 22); } },
  taupes(ctx, W, H, T) { [[70, "--coral"], [150, "--sun"], [230, "--teal"]].forEach(([x, c], i) => { ctx.fillStyle = "#0b0f1e"; ctx.beginPath(); ctx.ellipse(x, 90, 34, 11, 0, 0, 7); ctx.fill(); ctx.fillStyle = T(c); ctx.beginPath(); ctx.ellipse(x, 78 - i * 6, 20, 24, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 20, 78 - i * 6, 40, 10); }); },
  empileur(ctx, W, H, T) { for (let i = 0; i < 6; i++) { ctx.fillStyle = "hsl(" + (200 + i * 12) + ",55%," + (52 + i * 3) + "%)"; ctx.fillRect(110 + (i % 2 ? 6 : -4) + i, 100 - i * 15, 80 - i * 4, 14); } },
  arc(ctx, W, H, T) { ["#facc15", "#ef4444", "#3b82f6", "#222a44", "#ffffff"].reverse().forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(150, 60, 50 - i * 10, 0, 7); ctx.fill(); }); ctx.strokeStyle = T("--board-ink"); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(156, 56); ctx.lineTo(230, 20); ctx.stroke(); }
};

[
  { id: "retourne", title: "Retourne-tout", players: ["solo", "deux"], genre: "Réflexion", color: "--teal", tags: ["Stratégie", "Ordi ou à deux"], drawArt: art.retourne,
    desc: "Encercle les pions adverses pour les retourner à ta couleur. À la fin, celui qui a le plus de pions gagne.",
    help: "Pose un pion pour coincer une ligne de pions adverses entre deux des tiens : ils changent de couleur. Les cases possibles sont entourées.", mount: turnGame("retourne", rvBot) },
  { id: "graines", title: "Graines", players: ["solo", "deux"], genre: "Réflexion", color: "--sun", tags: ["Semailles", "Ordi ou à deux"], drawArt: art.graines,
    desc: "Prends les graines d'un de tes trous et sème-les une par une. Fais 2 ou 3 graines chez l'autre pour les gagner.",
    help: "Tes trous sont en bas. Les graines tournent vers la droite puis remontent chez l'adversaire. Le premier à 25 graines gagne.", mount: turnGame("graines", grainesBot) },
  { id: "cinq", title: "Cinq en ligne", players: ["solo", "deux"], genre: "Réflexion", color: "--coral", tags: ["Grand plateau", "Ordi ou à deux"], drawArt: art.cinq,
    desc: "Comme le morpion, mais sur un grand plateau : il faut aligner cinq pions, dans n'importe quel sens.",
    help: "Chacun son tour, pose un pion. Le premier qui en aligne cinq gagne. Pense à bloquer l'autre !", mount: turnGame("cinq", cinqBot) },
  { id: "banco", title: "Banco !", players: ["solo", "deux", "groupe"], genre: "Réflexion", color: "--violet", tags: ["Dés", "2 à 4 joueurs"], drawArt: art.banco,
    desc: "Lance le dé autant que tu veux pour gagner des points… mais si tu fais 1, tu perds tout ce tour. Premier à 100.",
    help: "« Lancer » ajoute le dé à ton tour. « Banco ! » met les points en sécurité. Un 1 efface les points du tour.", mount: turnGame("banco", bancoBot) },
  { id: "bulles", title: "Bulles", players: ["solo"], genre: "Arcade", color: "--pink", tags: ["Tactile", "Record"], drawArt: art.bulles,
    desc: "Éclate les groupes de bulles de même couleur. Plus le groupe est gros, plus ça rapporte.",
    help: "Touche un groupe d'au moins deux bulles collées. Les bulles tombent et se tassent vers la gauche. Vide tout pour un bonus.", mount: mountBulles },
  { id: "alunissage", title: "Alunissage", players: ["solo"], genre: "Adresse", color: "--sky", tags: ["Niveaux", "Clavier ou tactile"], drawArt: art.alunissage,
    desc: "Pose ta fusée en douceur sur la plateforme. Chaque niveau, la gravité augmente et la plateforme rétrécit.",
    help: "Flèche haut ou Espace : moteur. Gauche et droite : tourner. Les chiffres en haut passent au vert quand tu peux te poser.", mount: mountAlunissage },
  { id: "mots-meles", title: "Mots mêlés", players: ["solo"], genre: "Mots et calcul", color: "--teal", tags: ["4 thèmes", "Chrono"], drawArt: art.mots,
    desc: "Retrouve les 8 mots cachés dans la grille, dans tous les sens, même en diagonale et à l'envers.",
    help: "Touche la première lettre du mot, puis la dernière.", mount: mountMots },
  { id: "taupes", title: "Taupes en folie", players: ["solo", "deux", "groupe"], genre: "Adresse", color: "--violet", tags: ["1 à 4 joueurs", "Tactile"], drawArt: art.taupes,
    desc: "Tape les taupes de ta couleur avant qu'elles ne replongent. À plusieurs sur une tablette, c'est la bagarre !",
    help: "Seul : toutes les taupes sont pour toi. À plusieurs : chacun tape sa couleur (+1, la dorée vaut 3). Taper la taupe d'un ordi l'empêche de marquer. 40 secondes.", mount: mountTaupes },
  { id: "empileur", title: "Empileur 3D", players: ["solo"], genre: "3D", dim: "3D", color: "--sky", tags: ["3D", "Une touche"], drawArt: art.empileur,
    desc: "Pose chaque bloc pile sur le précédent. Ce qui dépasse tombe, et la tour devient de plus en plus fine.",
    help: "Touche l'écran, clique ou Espace pour poser le bloc qui glisse.", mount: mountEmpileur },
  { id: "tir-arc", title: "Tir à l'arc 3D", players: ["solo", "deux", "groupe"], genre: "Sport", dim: "3D", color: "--sun", tags: ["3D", "1 à 4 joueurs"], drawArt: art.arc,
    desc: "Vise le centre de la cible malgré le vent. Cinq flèches chacun, chacun son tour.",
    help: "Premier appui : la visée gauche-droite s'arrête. Deuxième appui : la hauteur, et la flèche part. Le vent la pousse un peu.", mount: mountArc }
].forEach(S.register);
S.lib.mountArc = mountArc;
})();
