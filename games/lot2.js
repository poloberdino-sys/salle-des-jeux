/* Salle des Jeux, lot 2 : jeux jusqu'à 4 joueurs, 3D et solo. */
(function () {
"use strict";
const S = window.SDJ;
if (!S || !S.lib) return;
const { h, seg, stat, store, tok, rr, makeCanvas, overlay, GAME_KEYS } = S;
const { rafLoop, keyState, best, loadThree, make3D, rand, irand, shuffle, touchPads } = S.lib;
const PCOL = ["--coral", "--sun", "--teal", "--violet"];
const PNAME = ["Rouge", "Jaune", "Vert", "Violet"];
const countSeg = (n, min, onPick) => seg([[2, "2 joueurs"], [3, "3"], [4, "4"]].filter(([v]) => v >= min), n, onPick);
const dot = (i) => h("span", { class: "dot", style: "background:var(" + PCOL[i] + ")" });

/* ===== Sprint à 4 ===== */
function mountSprint(stage) {
  const KEYS = ["s", "g", "k", "p"];
  let n = store.get("sprint-n", 2), bots = store.get("sprint-bots", false), pos, state, t0, winner, botNext = [];
  const runners = () => (bots || n === 1) ? 4 : n;
  const isBot = (i) => i >= n;
  const who = (i) => PNAME[i] + (isBot(i) ? " (ordi)" : "");
  const W = 640, H = 300, GOAL = 60;
  const { c, ctx } = makeCanvas(W, H);
  const status = h("div", { class: "status", "aria-live": "polite" });
  const zones = h("div", { class: "sprint-zones" });
  function buildZones() {
    zones.textContent = "";
    for (let i = 0; i < n; i++) {
      const b = h("button", { type: "button", style: "--pc: var(" + PCOL[i] + ")" }, h("b", {}, KEYS[i].toUpperCase()), h("small", {}, PNAME[i]));
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); press(i); });
      zones.append(b);
    }
  }
  function reset() { pos = Array(runners()).fill(0); botNext = pos.map(() => 0); state = "ready"; winner = -1; status.textContent = "Chacun tape sur sa touche le plus vite possible : " + KEYS.slice(0, n).map((k, i) => PNAME[i] + " = " + k.toUpperCase()).join(", ") + ". Sur tablette, chacun tape sa zone."; buildZones(); }
  function press(i) {
    if (state === "ready") { state = "count"; t0 = performance.now(); return; }
    if (state === "over") { reset(); return; }
    if (state !== "run" || i >= runners()) return;
    pos[i]++;
    if (pos[i] >= GOAL) { state = "over"; winner = i; status.textContent = who(i) + " gagne la course en " + ((performance.now() - t0 - 3000) / 1000).toFixed(2) + " s ! Une touche pour rejouer."; }
  }
  const onKey = (e) => { if (e.repeat) return; const i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0) press(i); else if (e.key === " ") { e.preventDefault(); press(-1); } };
  document.addEventListener("keydown", onKey);
  function draw() {
    if (state === "count" && performance.now() - t0 >= 3000) state = "run";
    if (state === "run") { const now = performance.now(); for (let i = n; i < runners(); i++) if (now >= botNext[i]) { botNext[i] = now + 105 + Math.random() * 75 + i * 6; press(i); if (state !== "run") break; } }
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    const R = runners(), lane = H / R;
    for (let i = 0; i < R; i++) {
      ctx.fillStyle = tok("--board-dim"); ctx.fillRect(0, i * lane + lane - 2, W, 2);
      const x = 30 + (W - 90) * pos[i] / GOAL, y = i * lane + lane / 2;
      ctx.fillStyle = tok(PCOL[i]); ctx.beginPath(); ctx.arc(x, y, Math.min(18, lane / 3), 0, 7); ctx.fill();
      ctx.fillStyle = tok("--board"); ctx.font = "700 14px " + tok("--f-body"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(isBot(i) ? "⚙" : KEYS[i].toUpperCase(), x, y + 1);
    }
    for (let y = 0; y < H; y += 12) { ctx.fillStyle = (y / 12) % 2 ? tok("--board-ink") : tok("--board"); ctx.fillRect(W - 40, y, 8, 12); }
    if (state === "ready") overlay(ctx, W, H, "SPRINT", "Une touche de joueur pour lancer le compte à rebours");
    if (state === "count") { const k = 3 - Math.floor((performance.now() - t0) / 1000); ctx.fillStyle = tok("--sun"); ctx.font = "90px " + tok("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(Math.max(1, k)), W / 2, H / 2); }
    if (state === "over") overlay(ctx, W, H, PNAME[winner].toUpperCase() + (isBot(winner) ? " (ORDI)" : "") + " GAGNE", "Une touche pour rejouer");
  }
  stage.append(h("div", { class: "bar" }, seg([[1, "1 joueur"], [2, "2"], [3, "3"], [4, "4"]], n, (v) => { n = v; store.set("sprint-n", v); reset(); }),
    seg([[true, "Avec ordis"], [false, "Sans ordis"]], bots, (v) => { bots = v; store.set("sprint-bots", v); reset(); })), h("div", { class: "canvas-box" }, c), zones, status);
  c.style.margin = "0 auto"; reset();
  const stop = rafLoop(draw);
  return () => { stop(); document.removeEventListener("keydown", onKey); };
}

/* ===== Sumo glacé ===== */
function mountSumo(stage) {
  const W = 560, H = 560, CX = W / 2, CY = H / 2, R0 = 240, PR = 22, WIN = 3;
  const { c, ctx } = makeCanvas(W, H);
  let n = store.get("sumo-n", 2), bots = store.get("sumo-bots", true), ps, arena, state, score, pause;
  const sEls = [0, 1, 2, 3].map(i => stat(PNAME[i], 0));
  const status = h("div", { class: "status", "aria-live": "polite" });
  const keys = keyState({ z: "u0", w: "u0", s: "d0", q: "l0", a: "l0", d: "r0", ArrowUp: "u1", ArrowDown: "d1", ArrowLeft: "l1", ArrowRight: "r1", i: "u2", k: "d2", j: "l2", l: "r2", "8": "u3", "5": "d3", "4": "l3", "6": "r3", " ": "go" });
  const statsBox = h("div", { class: "stats" });
  const SUMO_KEYS = [["z", "s", "q", "d"], ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"], ["i", "k", "j", "l"], ["8", "5", "4", "6"]];
  const tp = touchPads(c);
  function setup() {
    tp.set(Array.from({ length: n }, (_, i) => ({ name: PNAME[i], col: PCOL[i], up: SUMO_KEYS[i][0], down: SUMO_KEYS[i][1], left: SUMO_KEYS[i][2], right: SUMO_KEYS[i][3] })));
    statsBox.textContent = ""; score = Array(4).fill(0);
    for (let i = 0; i < 4; i++) { sEls[i].set(0); sEls[i].el.querySelector("small").textContent = PNAME[i] + (i >= n ? " (ordi)" : ""); if (i < n || bots) statsBox.append(sEls[i].el); }
    status.textContent = "Pousse les autres hors de la glace. Rouge : Z Q S D. Jaune : flèches. Vert : I J K L. Violet : 8 4 5 6. Espace pour commencer.";
    round(); state = "ready";
  }
  function round() {
    const total = bots ? 4 : n; arena = R0; pause = 0;
    ps = Array.from({ length: total }, (_, i) => { const a = i * Math.PI * 2 / total - Math.PI / 2; return { i, x: CX + Math.cos(a) * 140, y: CY + Math.sin(a) * 140, vx: 0, vy: 0, alive: true, bot: i >= n }; });
  }
  function control(p, dt) {
    let ax = 0, ay = 0;
    if (p.bot) {
      const others = ps.filter(o => o.alive && o !== p);
      const tgt = others.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      const dc = Math.hypot(p.x - CX, p.y - CY);
      if (dc > arena - 70) { ax = CX - p.x; ay = CY - p.y; }
      else if (tgt) { ax = tgt.x - p.x + (tgt.x - CX) * .3; ay = tgt.y - p.y + (tgt.y - CY) * .3; }
      const m = Math.hypot(ax, ay) || 1; ax /= m; ay /= m; ax *= .8; ay *= .8;
    } else {
      const k = keys.k; ax = (k["r" + p.i] ? 1 : 0) - (k["l" + p.i] ? 1 : 0); ay = (k["d" + p.i] ? 1 : 0) - (k["u" + p.i] ? 1 : 0);
    }
    p.vx += ax * 520 * dt; p.vy += ay * 520 * dt;
    p.vx *= Math.pow(.55, dt); p.vy *= Math.pow(.55, dt);
  }
  function step(dt) {
    if (keys.k.go && (state === "ready" || state === "over")) { if (state === "over") setup(); state = "run"; }
    if (state === "run") {
      if (pause > 0) { pause -= dt; if (pause <= 0) round(); }
      else {
        arena = Math.max(110, arena - dt * 6);
        ps.forEach(p => { if (p.alive) { control(p, dt); p.x += p.vx * dt; p.y += p.vy * dt; } });
        for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
          const A = ps[a], B = ps[b]; if (!A.alive || !B.alive) continue;
          const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
          if (d < PR * 2 && d > 0) {
            const nx = dx / d, ny = dy / d, ov = PR * 2 - d;
            A.x -= nx * ov / 2; A.y -= ny * ov / 2; B.x += nx * ov / 2; B.y += ny * ov / 2;
            const rel = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny;
            if (rel > 0) { const j = rel * 1.15; A.vx -= j * nx; A.vy -= j * ny; B.vx += j * nx; B.vy += j * ny; }
          }
        }
        ps.forEach(p => { if (p.alive && Math.hypot(p.x - CX, p.y - CY) > arena + PR * .3) p.alive = false; });
        const alive = ps.filter(p => p.alive);
        if (alive.length <= 1) {
          if (alive.length === 1) {
            const w = alive[0].i; score[w]++; sEls[w].set(score[w]);
            if (score[w] >= WIN) { state = "over"; status.textContent = PNAME[w] + (alive[0].bot ? " (ordi)" : "") + " gagne la partie ! Espace pour rejouer."; }
            else status.textContent = PNAME[w] + " gagne la manche.";
          } else status.textContent = "Tout le monde est tombé ! Manche nulle.";
          pause = 1.3;
        }
      }
    }
    draw();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = tok("--sky"); ctx.globalAlpha = .25; ctx.beginPath(); ctx.arc(CX, CY, arena, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = tok("--sky"); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(CX, CY, arena, 0, 7); ctx.stroke();
    ps.forEach(p => {
      if (!p.alive) return;
      ctx.fillStyle = tok(PCOL[p.i]); ctx.beginPath(); ctx.arc(p.x, p.y, PR, 0, 7); ctx.fill();
      ctx.fillStyle = tok("--board"); ctx.font = "700 13px " + tok("--f-body"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(p.bot ? "ordi" : "J" + (p.i + 1), p.x, p.y + 1);
    });
    if (state === "ready") overlay(ctx, W, H, "SUMO GLACÉ", "Espace pour commencer");
    if (state === "over") overlay(ctx, W, H, "FIN DE PARTIE", "Espace pour rejouer");
  }
  stage.append(h("div", { class: "bar" },
    seg([[1, "1 joueur"], [2, "2"], [3, "3"], [4, "4"]], n, (v) => { n = v; store.set("sumo-n", v); setup(); }),
    seg([[true, "Avec ordis"], [false, "Sans ordis"]], bots, (v) => { bots = v; store.set("sumo-bots", v); setup(); })),
    statsBox, h("div", { class: "canvas-box" }, c), status, tp.el, h("p", { class: "touch-only game-help" }, "Touche la glace pour commencer. À plusieurs, chacun prend un coin de l'écran."));
  c.style.margin = "0 auto";
  setup();
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); };
}

/* ===== Échelles et toboggans ===== */
function mountEchelles(stage) {
  const W = 500, H = 500, CS = 50;
  const { c, ctx } = makeCanvas(W, H);
  const LINKS = { 3: 22, 8: 30, 20: 41, 28: 76, 36: 57, 51: 67, 71: 92, 80: 99, 17: 4, 32: 10, 48: 26, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
  let n = store.get("lad-n", 2), cpu = store.get("lad-cpu", true), pos, turn, rolling, over, timer = null, die = 0, anim = null;
  const status = h("div", { class: "status", "aria-live": "polite" });
  const rollBtn = h("button", { class: "btn", type: "button" }, "Lancer le dé");
  rollBtn.addEventListener("click", () => roll());
  const isCpu = (i) => cpu && i > 0;
  function cell(k) { const r = Math.floor((k - 1) / 10), col = (k - 1) % 10, x = r % 2 ? 9 - col : col; return [x * CS + CS / 2, H - r * CS - CS / 2]; }
  function reset() { clearTimeout(timer); pos = Array(n).fill(1); turn = 0; over = false; rolling = false; die = 0; say(); draw(); if (isCpu(turn)) timer = setTimeout(roll, 700); }
  function say() { status.textContent = ""; status.append(dot(turn), " " + (isCpu(turn) ? PNAME[turn] + " (ordi) joue…" : "Au tour de " + PNAME[turn] + ". Lance le dé (ou Espace).")); rollBtn.disabled = over || rolling || isCpu(turn); }
  function roll() {
    if (over || rolling) return; rolling = true; die = irand(6) + 1; say();
    const from = pos[turn], to = from + die > 100 ? from : from + die;
    const path = []; for (let k = from + 1; k <= to; k++) path.push(k);
    let i = 0;
    const stepAnim = () => {
      if (i < path.length) { pos[turn] = path[i++]; draw(); timer = setTimeout(stepAnim, 160); return; }
      if (LINKS[pos[turn]]) { const up = LINKS[pos[turn]] > pos[turn]; pos[turn] = LINKS[pos[turn]]; status.textContent = PNAME[turn] + (up ? " grimpe une échelle !" : " glisse sur un toboggan !"); draw(); }
      if (pos[turn] === 100) { over = true; rolling = false; status.textContent = ""; status.append(dot(turn), " " + PNAME[turn] + (isCpu(turn) ? " (ordi)" : "") + " arrive en premier sur la case 100 !"); rollBtn.disabled = true; return; }
      timer = setTimeout(() => { rolling = false; if (die !== 6) turn = (turn + 1) % n; say(); if (isCpu(turn)) timer = setTimeout(roll, 600); }, LINKS[path[path.length - 1]] ? 700 : 250);
    };
    stepAnim();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    for (let k = 1; k <= 100; k++) { const [x, y] = cell(k); ctx.fillStyle = tok((k % 2) ? "--board-dim" : "--board"); ctx.fillRect(x - CS / 2, y - CS / 2, CS, CS); ctx.fillStyle = tok("--board-ink"); ctx.globalAlpha = .45; ctx.font = "11px " + tok("--f-body"); ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(String(k), x - CS / 2 + 4, y - CS / 2 + 3); ctx.globalAlpha = 1; }
    for (const [a, b] of Object.entries(LINKS)) {
      const [x1, y1] = cell(+a), [x2, y2] = cell(b), up = b > a;
      ctx.strokeStyle = tok(up ? "--teal" : "--pink"); ctx.lineWidth = up ? 4 : 7; ctx.lineCap = "round"; ctx.globalAlpha = .85;
      if (up) { const dx = y2 - y1, dy = x1 - x2, m = Math.hypot(dx, dy), ox = dx / m * 7, oy = dy / m * 7; ctx.beginPath(); ctx.moveTo(x1 + ox, y1 + oy); ctx.lineTo(x2 + ox, y2 + oy); ctx.moveTo(x1 - ox, y1 - oy); ctx.lineTo(x2 - ox, y2 - oy); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.bezierCurveTo(x1 + 60, (y1 + y2) / 2, x2 - 60, (y1 + y2) / 2, x2, y2); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    pos.forEach((k, i) => { const [x, y] = cell(k); ctx.fillStyle = tok(PCOL[i]); ctx.beginPath(); ctx.arc(x + (i % 2 ? 9 : -9), y + (i > 1 ? 9 : -2), 10, 0, 7); ctx.fill(); ctx.strokeStyle = tok("--board"); ctx.lineWidth = 2; ctx.stroke(); });
    if (die) { ctx.fillStyle = tok("--surface"); rr(ctx, W - 58, 8, 48, 48, 10); ctx.fillStyle = tok("--ink"); ctx.font = "28px " + tok("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(die), W - 34, 33); }
  }
  const onKey = (e) => { if (e.key === " ") { e.preventDefault(); if (!isCpu(turn)) roll(); } };
  document.addEventListener("keydown", onKey);
  stage.append(h("div", { class: "bar" }, countSeg(n, 2, (v) => { n = v; store.set("lad-n", v); reset(); }), seg([[true, "Contre l'ordi"], [false, "Que des humains"]], cpu, (v) => { cpu = v; store.set("lad-cpu", v); reset(); }), rollBtn),
    h("div", { class: "canvas-box" }, c), status);
  c.style.margin = "0 auto"; reset();
  return () => { clearTimeout(timer); document.removeEventListener("keydown", onKey); };
}

/* ===== Paires en famille ===== */
function mountFamille(stage) {
  const SYM = ["🐸","🦁","🐼","🐝","🦋","🐳","🍒","🍋","🍩","🎸","🎲","⚽","🌈","⭐","🚲","🎁","🧩","🪁"];
  let n = store.get("fam-n", 3), bots = store.get("fam-bots", false), deck, open, lock, turn, score, found, cards = [], mem = new Map(), botTimer = null;
  const isBot = (i) => bots && i > 0;
  const who = (i) => PNAME[i] + (isBot(i) ? " (ordi)" : "");
  const status = h("div", { class: "status", "aria-live": "polite" });
  const grid = h("div", { class: "pairs" }), statsBox = h("div", { class: "stats" });
  let sEls = [];
  function reset() {
    deck = shuffle(SYM.slice()).slice(0, 18); deck = shuffle(deck.concat(deck));
    open = []; lock = false; turn = 0; score = Array(n).fill(0); found = 0;
    statsBox.textContent = ""; sEls = Array.from({ length: n }, (_, i) => { const s = stat(who(i), 0); s.el.style.color = "var(" + PCOL[i] + ")"; statsBox.append(s.el); return s; });
    grid.style.gridTemplateColumns = "repeat(6, 1fr)"; grid.style.maxWidth = "560px"; grid.textContent = "";
    clearTimeout(botTimer); mem = new Map(); cards = [];
    deck.forEach((sym, i) => { const b = h("button", { type: "button", class: "pcard", "aria-label": "Carte cachée" }, h("span", { class: "face backf", "aria-hidden": "true" }), h("span", { class: "face front" }, sym)); b.addEventListener("click", () => { if (!isBot(turn)) flip(b, sym); }); grid.append(b); cards.push(b); });
    say();
  }
  function say() {
    status.textContent = ""; status.append(dot(turn), " Au tour de " + who(turn) + (isBot(turn) ? "…" : ". Une paire trouvée = un point et on rejoue.")); sEls.forEach((s, i) => s.el.classList.toggle("now", i === turn));
    if (isBot(turn) && found < 18) botTimer = setTimeout(botMove, 700);
  }
  function botMove() {
    const hidden = cards.map((b, i) => i).filter(i => !cards[i].classList.contains("open"));
    if (!hidden.length) return;
    const known = {}; let pair = null;
    hidden.forEach(i => { if (mem.has(i)) { const s = mem.get(i); if (known[s] !== undefined && pair === null) pair = [known[s], i]; else known[s] = i; } });
    let a, b;
    if (pair) [a, b] = pair;
    else {
      const unknown = hidden.filter(i => !mem.has(i)); a = (unknown.length ? unknown : hidden)[Math.floor(Math.random() * (unknown.length || hidden.length))];
    }
    flip(cards[a], deck[a]);
    botTimer = setTimeout(() => {
      if (b === undefined) { const match = hidden.find(i => i !== a && mem.get(i) === deck[a]); b = match !== undefined ? match : hidden.filter(i => i !== a)[Math.floor(Math.random() * (hidden.length - 1))]; }
      flip(cards[b], deck[b]);
      if (cards[b].classList.contains("done") && found < 18) botTimer = setTimeout(botMove, 800);
    }, 650);
  }
  function flip(b, sym) {
    if (lock || b.classList.contains("open")) return;
    b.classList.add("open"); b.setAttribute("aria-label", sym); open.push([b, sym]);
    const idx = cards.indexOf(b); if (Math.random() < .7) mem.set(idx, sym);
    if (open.length < 2) return;
    const [[b1, s1], [b2, s2]] = open; open = [];
    if (s1 === s2) {
      b1.classList.add("done"); b2.classList.add("done"); score[turn]++; sEls[turn].set(score[turn]); found++;
      if (found === 18) { const m = Math.max(...score), w = score.map((v, i) => v === m ? PNAME[i] : null).filter(Boolean); status.textContent = (w.length > 1 ? "Égalité entre " + w.join(" et ") : w[0] + " gagne") + " avec " + m + " paires !"; }
    } else {
      lock = true;
      setTimeout(() => { b1.classList.remove("open"); b2.classList.remove("open"); b1.setAttribute("aria-label", "Carte cachée"); b2.setAttribute("aria-label", "Carte cachée"); lock = false; turn = (turn + 1) % n; say(); }, 900);
    }
  }
  stage.append(h("div", { class: "bar" }, countSeg(n, 2, (v) => { n = v; store.set("fam-n", v); reset(); }), seg([[false, "Que des humains"], [true, "Toi contre des ordis"]], bots, (v) => { bots = v; store.set("fam-bots", v); reset(); }), h("button", { class: "btn", type: "button", onclick: reset }, "Nouvelle partie")), statsBox, grid, status);
  reset();
  return () => clearTimeout(botTimer);
}

/* ===== Escadrille ===== */
function mountEscadrille(stage) {
  const W = 400, H = 560;
  const { c, ctx } = makeCanvas(W, H);
  const sScore = stat("Score", 0), sLives = stat("Vies", 3), sBest = stat("Record", store.get("shmup-best", 0));
  const status = h("div", { class: "status" }, "Déplace ton avion à la souris, au doigt ou aux flèches. Il tire tout seul.");
  const keys = keyState({ ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d", q: "l", a: "l", d: "r", z: "u", w: "u", s: "d", " ": "go" });
  let ship, shots, foes, bullets, bonus, stars, score, lives, state, wave, fireT, spawnT, power, inv, target = null;
  function reset() { ship = { x: W / 2, y: H - 70 }; shots = []; foes = []; bullets = []; bonus = []; score = 0; lives = 3; wave = 0; fireT = 0; spawnT = 1; power = 1; inv = 0; sScore.set(0); sLives.set(3); }
  stars = Array.from({ length: 50 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(20, 80) }));
  function spawnWave() {
    wave++; const kind = wave % 3, count = 4 + Math.min(6, Math.floor(wave / 2));
    for (let i = 0; i < count; i++) foes.push({ x: kind === 0 ? 40 + i * (W - 80) / Math.max(1, count - 1) : W / 2, y: -30 - i * (kind ? 40 : 0), t: i * .35, kind, hp: wave > 6 && i % 3 === 0 ? 3 : 1, base: rand(60, W - 60), cd: rand(1, 3) });
  }
  function step(dt) {
    for (const s of stars) { s.y += s.s * dt; if (s.y > H) { s.y = 0; s.x = rand(0, W); } }
    if (keys.k.go && state !== "run") { if (state === "over") reset(); state = "run"; }
    if (state === "run") {
      const dx = (keys.k.r ? 1 : 0) - (keys.k.l ? 1 : 0), dy = (keys.k.d ? 1 : 0) - (keys.k.u ? 1 : 0);
      if (dx || dy) { ship.x += dx * 300 * dt; ship.y += dy * 300 * dt; target = null; }
      if (target) { ship.x += (target[0] - ship.x) * Math.min(1, dt * 12); ship.y += (target[1] - ship.y) * Math.min(1, dt * 12); }
      ship.x = Math.max(16, Math.min(W - 16, ship.x)); ship.y = Math.max(60, Math.min(H - 20, ship.y));
      fireT -= dt; if (fireT <= 0) { fireT = .16; for (let k = 0; k < power; k++) shots.push({ x: ship.x + (k - (power - 1) / 2) * 10, y: ship.y - 18, vx: (k - (power - 1) / 2) * 40 }); }
      shots.forEach(s => { s.y -= 520 * dt; s.x += s.vx * dt; }); shots = shots.filter(s => s.y > -10);
      spawnT -= dt; if (spawnT <= 0 && foes.length < 3) { spawnWave(); spawnT = 2.5; }
      for (const f of foes) {
        f.t += dt;
        if (f.kind === 0) f.y += 80 * dt;
        else if (f.kind === 1) { f.y += 90 * dt; f.x = f.base + Math.sin(f.t * 2.2) * 110; }
        else { f.y += 70 * dt; f.x = W / 2 + Math.cos(f.t * 1.6) * (W / 2 - 40); }
        f.cd -= dt; if (f.cd <= 0 && f.y > 0) { f.cd = rand(1.4, 3) - Math.min(.8, wave * .05); const a = Math.atan2(ship.y - f.y, ship.x - f.x); bullets.push({ x: f.x, y: f.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170 }); }
        for (const s of shots) if (!s.hit && Math.abs(s.x - f.x) < 16 && Math.abs(s.y - f.y) < 14) { s.hit = true; f.hp--; }
      }
      shots = shots.filter(s => !s.hit);
      foes = foes.filter(f => { if (f.hp <= 0) { score += 10 * (f.kind + 1); sScore.set(score); if (Math.random() < .08) bonus.push({ x: f.x, y: f.y }); return false; } return f.y < H + 40; });
      bullets.forEach(b => { b.x += b.vx * dt; b.y += b.vy * dt; }); bullets = bullets.filter(b => b.y < H + 10 && b.y > -10 && b.x > -10 && b.x < W + 10);
      bonus.forEach(b => b.y += 90 * dt);
      bonus = bonus.filter(b => { if (Math.hypot(b.x - ship.x, b.y - ship.y) < 22) { power = Math.min(3, power + 1); return false; } return b.y < H + 10; });
      inv -= dt;
      if (inv <= 0 && (bullets.some(b => Math.hypot(b.x - ship.x, b.y - ship.y) < 11) || foes.some(f => Math.hypot(f.x - ship.x, f.y - ship.y) < 22))) {
        lives--; sLives.set(lives); inv = 2; power = Math.max(1, power - 1); bullets = [];
        if (lives <= 0) { state = "over"; if (best("shmup-best", score)) { sBest.set(score); status.textContent = "Nouveau record : " + score + " points !"; } else status.textContent = "Abattu avec " + score + " points. Espace ou toucher pour rejouer."; }
      }
    }
    draw();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = tok("--board-dim"); stars.forEach(s => ctx.fillRect(s.x, s.y, 2, s.s / 25));
    ctx.fillStyle = tok("--sun"); shots.forEach(s => ctx.fillRect(s.x - 2, s.y - 6, 4, 10));
    for (const f of foes) { ctx.fillStyle = tok(f.hp > 1 ? "--violet" : ["--coral", "--pink", "--teal"][f.kind]); ctx.beginPath(); ctx.moveTo(f.x, f.y + 14); ctx.lineTo(f.x - 16, f.y - 10); ctx.lineTo(f.x, f.y - 4); ctx.lineTo(f.x + 16, f.y - 10); ctx.fill(); }
    ctx.fillStyle = tok("--coral"); bullets.forEach(b => { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, 7); ctx.fill(); });
    ctx.fillStyle = tok("--teal"); bonus.forEach(b => { rr(ctx, b.x - 8, b.y - 8, 16, 16, 4); });
    if (state === "run" && (inv <= 0 || Math.floor(inv * 10) % 2)) { ctx.fillStyle = tok("--sky"); ctx.beginPath(); ctx.moveTo(ship.x, ship.y - 18); ctx.lineTo(ship.x - 15, ship.y + 12); ctx.lineTo(ship.x, ship.y + 6); ctx.lineTo(ship.x + 15, ship.y + 12); ctx.fill(); }
    if (state === "ready") overlay(ctx, W, H, "ESCADRILLE", "Espace ou toucher pour décoller");
    if (state === "over") overlay(ctx, W, H, "ABATTU", "Score : " + score);
  }
  const toXY = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height - 40]; };
  c.addEventListener("pointerdown", (e) => { if (state !== "run") { if (state === "over") reset(); state = "run"; } target = toXY(e); });
  c.addEventListener("pointermove", (e) => { if (state === "run" && (e.pointerType === "mouse" || e.buttons)) target = toXY(e); });
  stage.append(h("div", { class: "stats" }, sScore.el, sLives.el, sBest.el), h("div", { class: "canvas-box" }, c), status);
  c.style.margin = "0 auto"; reset(); state = "ready";
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); };
}

/* ===== Code secret ===== */
function mountCode(stage) {
  const COLS = ["--coral", "--sun", "--teal", "--sky", "--violet", "--pink"], LEN = 4, TRIES = 10;
  let secret, rows, cur, over;
  const status = h("div", { class: "status", "aria-live": "polite" });
  const board = h("div", { class: "code-board" }), palette = h("div", { class: "code-pal" });
  COLS.forEach((c, i) => { const b = h("button", { type: "button", style: "background:var(" + c + ")", "aria-label": "Couleur " + (i + 1) }, String(i + 1)); b.addEventListener("click", () => add(i)); palette.append(b); });
  const back = h("button", { class: "btn ghost", type: "button" }, "Effacer"), ok = h("button", { class: "btn", type: "button" }, "Valider");
  back.addEventListener("click", () => { if (!over) { cur.pop(); render(); } }); ok.addEventListener("click", submit);
  function reset() { secret = Array.from({ length: LEN }, () => irand(COLS.length)); rows = []; cur = []; over = false; status.textContent = "Trouve le code de 4 couleurs (elles peuvent se répéter). Point plein : bonne couleur au bon endroit. Point creux : bonne couleur, mauvais endroit."; render(); }
  function add(i) { if (over || cur.length >= LEN) return; cur.push(i); render(); }
  function score(g) {
    let exact = 0, near = 0; const a = [], b = [];
    g.forEach((v, i) => { if (v === secret[i]) exact++; else { a.push(v); b.push(secret[i]); } });
    a.forEach(v => { const k = b.indexOf(v); if (k >= 0) { near++; b.splice(k, 1); } });
    return { exact, near };
  }
  function submit() {
    if (over || cur.length < LEN) return;
    const r = score(cur); rows.push({ g: cur, ...r }); cur = [];
    if (r.exact === LEN) { over = true; const won = rows.length; if (best("code-best", won, true)) status.textContent = "Code trouvé en " + won + " essais. Nouveau record !"; else status.textContent = "Code trouvé en " + won + " essais !"; }
    else if (rows.length >= TRIES) { over = true; status.textContent = "Perdu ! Le code était affiché en haut."; }
    render();
  }
  function render() {
    board.textContent = "";
    const top = h("div", { class: "code-row secret" });
    secret.forEach(v => top.append(h("span", { class: "peg", style: over ? "background:var(" + COLS[v] + ")" : "" }, over ? "" : "?")));
    board.append(top);
    for (let r = 0; r < TRIES; r++) {
      const row = rows[r], isCur = r === rows.length && !over, g = row ? row.g : (isCur ? cur : []);
      const el = h("div", { class: "code-row" + (isCur ? " cur" : "") });
      for (let k = 0; k < LEN; k++) el.append(h("span", { class: "peg", style: g[k] !== undefined ? "background:var(" + COLS[g[k]] + ")" : "" }));
      const fb = h("span", { class: "fb" });
      if (row) { for (let k = 0; k < row.exact; k++) fb.append(h("i", { class: "x" })); for (let k = 0; k < row.near; k++) fb.append(h("i", { class: "n" })); }
      el.append(fb); board.append(el);
    }
  }
  const onKey = (e) => { const d = parseInt(e.key, 10); if (d >= 1 && d <= 6) add(d - 1); else if (e.key === "Backspace") { cur.pop(); render(); } else if (e.key === "Enter") submit(); };
  document.addEventListener("keydown", onKey);
  stage.append(h("div", { class: "bar" }, h("button", { class: "btn ghost", type: "button", onclick: reset }, "Nouveau code")), board, palette, h("div", { class: "bar" }, back, ok), status);
  reset();
  return () => document.removeEventListener("keydown", onKey);
}

/* ===== Sudoku ===== */
function mountSudoku(stage) {
  let lvl = store.get("sudo-lvl", "facile"), sol, puz, cur, sel = -1, t0, tick, done;
  const HOLES = { facile: 38, moyen: 48, difficile: 54 };
  const sTime = stat("Temps", "0:00"), sBest = stat("Record", "–");
  const status = h("div", { class: "status", "aria-live": "polite" });
  const grid = h("div", { class: "sudo" }), pad = h("div", { class: "sudo-pad" });
  const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const ok = (g, i, v) => { const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3; for (let k = 0; k < 9; k++) { if (g[r * 9 + k] === v || g[k * 9 + c] === v || g[(br + Math.floor(k / 3)) * 9 + bc + k % 3] === v) return false; } return true; };
  function fill(g) { const i = g.indexOf(0); if (i < 0) return true; for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) { if (ok(g, i, v)) { g[i] = v; if (fill(g)) return true; g[i] = 0; } } return false; }
  function count(g, lim) { const i = g.indexOf(0); if (i < 0) return 1; let n = 0; for (let v = 1; v <= 9 && n < lim; v++) if (ok(g, i, v)) { g[i] = v; n += count(g, lim - n); g[i] = 0; } return n; }
  function make() {
    sol = Array(81).fill(0); fill(sol); puz = sol.slice();
    let holes = 0;
    for (const i of shuffle([...Array(81).keys()])) { if (holes >= HOLES[lvl]) break; const v = puz[i]; puz[i] = 0; if (count(puz.slice(), 2) !== 1) puz[i] = v; else holes++; }
    cur = puz.slice(); sel = -1; done = false; clearInterval(tick); t0 = Date.now(); sTime.set("0:00");
    tick = setInterval(() => sTime.set(fmt(Math.floor((Date.now() - t0) / 1000))), 500);
    const b = store.get("sudo-best-" + lvl, null); sBest.set(b ? fmt(b) : "–");
    status.textContent = "Remplis la grille : chaque ligne, colonne et carré de 3×3 contient 1 à 9 une seule fois.";
    render();
  }
  function render() {
    grid.textContent = "";
    const sv = sel >= 0 ? cur[sel] : 0;
    cur.forEach((v, i) => {
      const r = Math.floor(i / 9), c = i % 9, fixed = puz[i] !== 0;
      const clash = v && !fixed && !cur.every((w, j) => j === i || w !== v || (Math.floor(j / 9) !== r && j % 9 !== c && !(Math.floor(j / 27) === Math.floor(i / 27) && Math.floor(c / 3) === Math.floor((j % 9) / 3))));
      const rel = sel >= 0 && (Math.floor(sel / 9) === r || sel % 9 === c);
      const cls = [fixed ? "fx" : "", i === sel ? "sel" : "", rel ? "rel" : "", sv && v === sv ? "same" : "", clash ? "bad" : "", c % 3 === 2 && c < 8 ? "br" : "", r % 3 === 2 && r < 8 ? "bb" : ""].filter(Boolean).join(" ");
      const b = h("button", { type: "button", class: cls, "aria-label": "Ligne " + (r + 1) + " colonne " + (c + 1) + (v ? ", " + v : ", vide") }, v ? String(v) : "");
      b.addEventListener("click", () => { sel = i; render(); }); grid.append(b);
    });
  }
  function put(v) {
    if (done || sel < 0 || puz[sel]) return; cur[sel] = v; render();
    if (cur.every((x, i) => x === sol[i])) {
      done = true; clearInterval(tick); const s = Math.floor((Date.now() - t0) / 1000);
      if (best("sudo-best-" + lvl, s, true)) { sBest.set(fmt(s)); status.textContent = "Grille réussie en " + fmt(s) + ". Nouveau record !"; } else status.textContent = "Grille réussie en " + fmt(s) + " !";
    }
  }
  for (let v = 1; v <= 9; v++) { const b = h("button", { type: "button" }, String(v)); b.addEventListener("click", () => put(v)); pad.append(b); }
  const er = h("button", { type: "button", "aria-label": "Effacer" }, "⌫"); er.addEventListener("click", () => put(0)); pad.append(er);
  const onKey = (e) => {
    const d = parseInt(e.key, 10); if (d >= 1 && d <= 9) return put(d);
    if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") return put(0);
    const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (mv !== undefined) { e.preventDefault(); sel = sel < 0 ? 0 : Math.max(0, Math.min(80, sel + mv)); render(); }
  };
  document.addEventListener("keydown", onKey);
  stage.append(h("div", { class: "bar" }, seg([["facile", "Facile"], ["moyen", "Moyen"], ["difficile", "Difficile"]], lvl, (v) => { lvl = v; store.set("sudo-lvl", v); make(); }), h("button", { class: "btn", type: "button", onclick: make }, "Nouvelle grille")),
    h("div", { class: "stats" }, sTime.el, sBest.el), grid, pad, status);
  make();
  return () => { clearInterval(tick); document.removeEventListener("keydown", onKey); };
}

/* ===== Bowling 3D ===== */
function mountBowling(stage, opts) {
  let dead = false, cleanup = () => {};
  const enLigne = opts && opts.surScore;
  let n = enLigne ? 1 : store.get("bowl-n", 1);
  const status = h("div", { class: "status", "aria-live": "polite" }, "Chargement de la 3D…");
  const table = h("div", { class: "bowl-table" });
  stage.append(enLigne ? "" : h("div", { class: "bar" }, seg([[1, "1 joueur"], [2, "2"], [3, "3"], [4, "4"]], n, (v) => { n = v; store.set("bowl-n", v); if (window.__bowlReset) window.__bowlReset(); })), enLigne ? "" : table, status);
  loadThree().then((THREE) => {
    if (dead) return;
    const v = make3D(stage, THREE, .62); stage.insertBefore(v.box, status);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(tok("--board"));
    const cam = new THREE.PerspectiveCamera(55, 1 / .62, .1, 100);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, .9));
    const dl = new THREE.DirectionalLight(0xffffff, .6); dl.position.set(2, 6, 3); scene.add(dl);
    const LW = 2.2, LL = 20;
    const lane = new THREE.Mesh(new THREE.BoxGeometry(LW, .1, LL), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--sun")) })); lane.position.set(0, -.05, -LL / 2); scene.add(lane);
    [-1, 1].forEach(s => { const g = new THREE.Mesh(new THREE.BoxGeometry(.3, .08, LL), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--board-dim")) })); g.position.set(s * (LW / 2 + .15), -.08, -LL / 2); scene.add(g); });
    const ballM = new THREE.Mesh(new THREE.SphereGeometry(.22, 24, 16), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--violet")) })); scene.add(ballM);
    const pinGeo = new THREE.CylinderGeometry(.06, .1, .5, 12), pinMat = new THREE.MeshLambertMaterial({ color: 0xf6f6f6 }), stripe = new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--coral")) });
    const PIN_POS = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) PIN_POS.push([(k - r / 2) * .34, -17 - r * .3]);
    const pins = PIN_POS.map(() => { const g = new THREE.Group(); const body = new THREE.Mesh(pinGeo, pinMat); body.position.y = .25; const band = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .06, 12), stripe); band.position.y = .4; g.add(body, band); scene.add(g); return { g, x: 0, z: 0, vx: 0, vz: 0, down: false, tilt: 0, out: false }; });
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(.1, .4, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(tok("--coral")) })); arrow.rotation.x = -Math.PI / 2; scene.add(arrow);
    let phase, aimX, aimA, t, ball, player, frame, roll, scores, frameScore;
    const FRAMES = 5;
    function rackPins(all) { pins.forEach((p, i) => { if (all || !p.down) { p.x = PIN_POS[i][0]; p.z = PIN_POS[i][1]; p.vx = p.vz = 0; p.tilt = 0; p.out = false; if (all) p.down = false; } p.g.visible = !p.down; p.g.position.set(p.x, 0, p.z); p.g.rotation.set(0, 0, 0); }); }
    function newGame() { player = 0; frame = 0; roll = 0; scores = Array.from({ length: n }, () => Array(FRAMES).fill(null)); frameScore = 0; rackPins(true); ready(); renderTable(); }
    function ready() { phase = "pos"; t = 0; ball = { x: 0, z: -.5, vx: 0, vz: 0, on: false }; status.textContent = (enLigne ? "Manche " : PNAME[player] + ", manche ") + (frame + 1) + " sur " + FRAMES + ", lancer " + (roll + 1) + ". Clique (ou Espace) pour choisir ta position, puis ta direction."; }
    function renderTable() {
      table.textContent = "";
      for (let p = 0; p < n; p++) {
        const row = h("div", { class: "bowl-row" + (p === player ? " now" : "") }, h("b", { style: "color:var(" + PCOL[p] + ")" }, PNAME[p]));
        let tot = 0; for (let f = 0; f < FRAMES; f++) { const s = scores[p][f]; if (s !== null) tot += s; row.append(h("span", {}, s === null ? "·" : String(s))); }
        row.append(h("strong", {}, String(tot))); table.append(row);
      }
    }
    window.__bowlReset = () => { n = store.get("bowl-n", 1); newGame(); };
    function click() {
      if (phase === "pos") { phase = "dir"; t = 0; return; }
      if (phase === "dir") { phase = "roll"; const sp = 11; ball.vx = Math.sin(aimA) * sp; ball.vz = -Math.cos(aimA) * sp; ball.on = true; return; }
      if (phase === "end" && !enLigne) newGame();
    }
    function settle() {
      const fallen = pins.filter(p => !p.down && (p.out || p.tilt > .5)).length;
      pins.forEach(p => { if (p.out || p.tilt > .5) p.down = true; });
      frameScore += fallen;
      const all = pins.every(p => p.down);
      let msg = fallen + " quille" + (fallen > 1 ? "s" : "") + ".";
      if (all && roll === 0) { msg = "STRIKE ! +5 bonus."; frameScore += 5; }
      else if (all) { msg = "SPARE ! +3 bonus."; frameScore += 3; }
      if (all || roll === 1) {
        scores[player][frame] = frameScore; if (enLigne) opts.surScore(frameScore); frameScore = 0; roll = 0; player++;
        if (player >= n) { player = 0; frame++; }
        rackPins(true);
        if (frame >= FRAMES) { phase = "end"; renderTable(); const tots = scores.map(r => r.reduce((a, b) => a + (b || 0), 0)); const m = Math.max(...tots); status.textContent = msg + " Partie finie ! " + (n > 1 ? PNAME[tots.indexOf(m)] + " gagne avec " + m + " points." : "Score : " + m + " points.") + (enLigne ? " Attends que les autres finissent." : " Clique pour rejouer."); if (n === 1 && best("bowl-best", m)) status.textContent += " Nouveau record !"; return; }
      } else { roll = 1; rackPins(false); }
      renderTable(); ready(); status.textContent = msg + " " + status.textContent;
    }
    newGame();
    const onKey = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); click(); } };
    document.addEventListener("keydown", onKey);
    v.el.addEventListener("pointerdown", click);
    const ro = new ResizeObserver(() => v.size()); ro.observe(v.box); v.size();
    let still = 0;
    const stop = rafLoop((dt) => {
      t += dt;
      if (phase === "pos") { aimX = Math.sin(t * 2.2) * (LW / 2 - .3); ball.x = aimX; aimA = 0; }
      if (phase === "dir") aimA = Math.sin(t * 2.6) * .12;
      arrow.visible = phase === "pos" || phase === "dir";
      arrow.position.set(ball.x + Math.sin(aimA) * .7, .15, ball.z - Math.cos(aimA) * .7); arrow.rotation.z = -aimA;
      if (phase === "roll") {
        const sub = 4, d = dt / sub;
        for (let s = 0; s < sub; s++) {
          if (ball.on) { ball.x += ball.vx * d; ball.z += ball.vz * d; if (Math.abs(ball.x) > LW / 2 + .1) { ball.vx = 0; ball.x = Math.sign(ball.x) * (LW / 2 + .25); } if (ball.z < -19.5) ball.on = false; }
          for (const p of pins) {
            if (p.down) continue;
            if (ball.on) { const dx = p.x - ball.x, dz = p.z - ball.z, dd = Math.hypot(dx, dz); if (dd < .32 && dd > 0) { const nx = dx / dd, nz = dz / dd; const sp = Math.hypot(ball.vx, ball.vz); p.vx += nx * sp * .9; p.vz += nz * sp * .9; ball.vx *= .97; ball.vz *= .97; p.tilt = Math.max(p.tilt, .01); } }
            for (const q of pins) { if (q === p || q.down) continue; const dx = q.x - p.x, dz = q.z - p.z, dd = Math.hypot(dx, dz); if (dd < .2 && dd > 0) { const nx = dx / dd, nz = dz / dd, rel = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz; if (rel > 0) { p.vx -= rel * nx * .9; p.vz -= rel * nz * .9; q.vx += rel * nx * .9; q.vz += rel * nz * .9; q.tilt = Math.max(q.tilt, .01); } q.x += nx * (.2 - dd) / 2; q.z += nz * (.2 - dd) / 2; } }
          }
          for (const p of pins) { if (p.down) continue; p.x += p.vx * d; p.z += p.vz * d; p.vx *= Math.pow(.2, d); p.vz *= Math.pow(.2, d); if (p.tilt > 0) p.tilt = Math.min(1.5, p.tilt + d * 6); if (Math.abs(p.x) > LW / 2 + .1 || p.z < -19.9) p.out = true; }
        }
        const moving = ball.on || pins.some(p => !p.down && Math.hypot(p.vx, p.vz) > .05);
        still = moving ? 0 : still + dt;
        if (still > .6 || (!ball.on && still > .3)) { still = 0; phase = "wait"; setTimeout(() => { if (!dead) settle(); }, 500); }
      }
      ballM.position.set(ball.x, .22, ball.z); ballM.rotation.x -= ball.vz * dt * 2;
      pins.forEach(p => { p.g.visible = !p.down; p.g.position.set(p.x, 0, p.z); p.g.rotation.x = -Math.min(1.5, p.tilt); });
      const follow = phase === "roll" || phase === "wait";
      const cz = follow ? Math.max(-14, ball.z + 4) : 3.5;
      cam.position.set(0, follow ? 2 : 2.3, cz); cam.lookAt(0, 0, cz - 7);
      v.renderer.render(scene, cam);
    });
    cleanup = () => { stop(); ro.disconnect(); document.removeEventListener("keydown", onKey); v.renderer.dispose(); delete window.__bowlReset; };
  }).catch(() => { status.textContent = "La 3D n'a pas pu se charger. Vérifie ta connexion puis recharge la page."; });
  return () => { dead = true; cleanup(); };
}

/* ===== Circuit 3D ===== */
function mountCircuit(stage) {
  let dead = false, cleanup = () => {};
  const LAPS = 3;
  const sLap = stat("Tour", "1/" + LAPS), sPos = stat("Place", "–"), sBest = stat("Record", "–");
  const status = h("div", { class: "status", "aria-live": "polite" }, "Chargement de la 3D…");
  stage.append(h("div", { class: "stats" }, sLap.el, sPos.el, sBest.el), status);
  loadThree().then((THREE) => {
    if (dead) return;
    const v = make3D(stage, THREE, .58); stage.insertBefore(v.box, status);
    const pad = h("div", { class: "drive-pad touch-only" });
    const tb = (lbl, k) => { const b = h("button", { type: "button" }, lbl); b.addEventListener("pointerdown", (e) => { e.preventDefault(); touch[k] = true; }); ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, () => { touch[k] = false; })); return b; };
    const touch = {};
    pad.append(tb("◀", "l"), tb("▶", "r")); stage.insertBefore(pad, status);
    const scene = new THREE.Scene(), bg = new THREE.Color(tok("--board")); scene.background = bg; scene.fog = new THREE.Fog(bg, 30, 90);
    const cam = new THREE.PerspectiveCamera(65, 1 / .58, .1, 200);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, .9)); const dl = new THREE.DirectionalLight(0xffffff, .5); dl.position.set(10, 20, 5); scene.add(dl);
    const A = 42, B = 26, TW = 9;
    const trackPt = (u) => [Math.cos(u) * A * (1 + .18 * Math.sin(2 * u)), Math.sin(u) * B];
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--teal")) })); grass.rotation.x = -Math.PI / 2; grass.position.y = -.02; scene.add(grass);
    const segs = 160, road = new THREE.BufferGeometry(), vtx = [], idx = [];
    for (let i = 0; i <= segs; i++) { const u = i / segs * Math.PI * 2, [x, z] = trackPt(u), [x2, z2] = trackPt(u + .01), tx = x2 - x, tz = z2 - z, m = Math.hypot(tx, tz), nx = -tz / m, nz = tx / m; vtx.push(x + nx * TW / 2, 0, z + nz * TW / 2, x - nx * TW / 2, 0, z - nz * TW / 2); if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    road.setAttribute("position", new THREE.Float32BufferAttribute(vtx, 3)); road.setIndex(idx); road.computeVertexNormals();
    scene.add(new THREE.Mesh(road, new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--board-dim")), side: THREE.DoubleSide })));
    const [sx0, sz0] = trackPt(0); const line = new THREE.Mesh(new THREE.BoxGeometry(TW, .02, .8), new THREE.MeshBasicMaterial({ color: 0xffffff })); line.position.set(sx0, .01, sz0); scene.add(line);
    for (let i = 0; i < 40; i++) { const u = i / 40 * Math.PI * 2, [x, z] = trackPt(u), s = i % 2 ? 1 : -1; const cone = new THREE.Mesh(new THREE.ConeGeometry(.35, .9, 8), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok(i % 4 < 2 ? "--coral" : "--board-ink")) })); const r = 1 + s * (TW / 2 + 1) / Math.hypot(x, z); cone.position.set(x * r, .45, z * r); scene.add(cone); }
    function car(col) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, .5, 2.4), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok(col)) })); body.position.y = .45; const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, .4, 1.1), new THREE.MeshLambertMaterial({ color: 0x222833 })); top.position.set(0, .85, .1); g.add(body, top); scene.add(g); return g; }
    const progress = (x, z) => { let a = Math.atan2(z / B, x / A); if (a < 0) a += Math.PI * 2; return a; };
    let cars, state, t0, cd;
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    const keys = keyState({ ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d", q: "l", a: "l", d: "r", z: "u", w: "u", s: "d", " ": "go" });
    function reset() {
      if (cars) cars.forEach(c => scene.remove(c.m));
      cars = ["--sun", "--coral", "--sky", "--violet"].map((col, i) => { const u = -0.05 - Math.floor(i / 2) * .09, [x, z] = trackPt(u), off = (i % 2 ? 1.8 : -1.8); const m = car(col); const c = { m, x: x + off, z: z, a: 0, sp: 0, lap: 0, prog: progress(x, z), total: 0, bot: i > 0, skill: [0, .93, .97, 1.0][i], lane: off * .6, done: false }; c.a = Math.atan2(-(trackPt(u + .01)[0] - x), -(trackPt(u + .01)[1] - z)); return c; });
      state = "ready"; cd = 0; sLap.set("1/" + LAPS); sPos.set("–"); const b = store.get("circuit-best", null); sBest.set(b ? b.toFixed(1) + " s" : "–");
      status.textContent = "Flèche haut pour accélérer, gauche et droite pour tourner. Trois tours contre trois voitures. Espace ou toucher pour démarrer.";
    }
    reset();
    const go = () => { if (state === "ready") { state = "count"; cd = 3; } else if (state === "over") reset(); };
    v.el.addEventListener("pointerdown", go);
    const ro = new ResizeObserver(() => v.size()); ro.observe(v.box); v.size();
    const stop = rafLoop((dt) => {
      if (keys.k.go) go();
      if (state === "count") { cd -= dt; status.textContent = cd > 0 ? "Départ dans " + Math.ceil(cd) + "…" : "Partez !"; if (cd <= 0) { state = "run"; t0 = performance.now(); } }
      if (state === "run") {
        for (const c of cars) {
          if (c.done) { c.sp *= Math.pow(.3, dt); }
          else if (c.bot) {
            const u = c.prog + .12, [tx, tz] = trackPt(u), [nx2, nz2] = trackPt(u + .01); const ddx = nz2 - tz, ddz = -(nx2 - tx), mm = Math.hypot(ddx, ddz);
            const gx = tx + ddx / mm * c.lane, gz = tz + ddz / mm * c.lane;
            const want = Math.atan2(-(gx - c.x), -(gz - c.z)); let diff = want - c.a; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
            c.a += Math.max(-2.2 * dt, Math.min(2.2 * dt, diff)); c.sp += (19 * c.skill - c.sp) * dt * .8;
          } else {
            const auto = coarse && !keys.k.d;
            if (keys.k.u || auto) c.sp += 16 * dt; else if (keys.k.d) c.sp -= 22 * dt; else c.sp -= 5 * dt;
            c.sp = Math.max(-5, Math.min(21, c.sp));
            const steer = ((keys.k.l || touch.l) ? 1 : 0) - ((keys.k.r || touch.r) ? 1 : 0);
            c.a += steer * 2.1 * dt * Math.min(1, Math.abs(c.sp) / 6) * Math.sign(c.sp || 1);
          }
          const [px, pz] = trackPt(c.prog), off = Math.hypot(c.x - px, c.z - pz);
          if (off > TW / 2 + .5) c.sp = Math.min(c.sp, 7);
          c.x -= Math.sin(c.a) * c.sp * dt; c.z -= Math.cos(c.a) * c.sp * dt;
          const np = progress(c.x, c.z); let dp = np - c.prog; if (dp < -Math.PI) dp += Math.PI * 2; if (dp > Math.PI) dp -= Math.PI * 2;
          c.total += dp; c.prog = np;
          const lap = Math.floor(c.total / (Math.PI * 2));
          if (lap > c.lap) { c.lap = lap; if (c.lap >= LAPS && !c.done) { c.done = true; c.time = (performance.now() - t0) / 1000; } }
        }
        for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) { const a = cars[i], b = cars[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 1.8 && d > 0) { const push = (1.8 - d) / 2; a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push; a.sp *= .985; b.sp *= .985; } }
        const me = cars[0], order = cars.slice().sort((a, b) => (b.done ? 1e6 - b.time : b.total) - (a.done ? 1e6 - a.time : a.total));
        const place = order.indexOf(me) + 1; sPos.set(place + (place === 1 ? "er" : "e")); sLap.set(Math.min(LAPS, me.lap + 1) + "/" + LAPS);
        if (me.done && state === "run") {
          state = "over"; const finishers = cars.filter(c => c.done).length;
          let msg = "Arrivée en " + finishers + (finishers === 1 ? "re" : "e") + " position, en " + me.time.toFixed(1) + " s.";
          if (best("circuit-best", me.time, true)) { sBest.set(me.time.toFixed(1) + " s"); msg += " Nouveau record !"; }
          status.textContent = msg + " Espace ou toucher pour rejouer.";
        }
      }
      cars.forEach(c => { c.m.position.set(c.x, 0, c.z); c.m.rotation.y = c.a; });
      const me = cars[0];
      const cx = me.x + Math.sin(me.a) * 7, cz = me.z + Math.cos(me.a) * 7;
      cam.position.x += (cx - cam.position.x) * Math.min(1, dt * 5); cam.position.z += (cz - cam.position.z) * Math.min(1, dt * 5); cam.position.y = 3.6;
      cam.lookAt(me.x - Math.sin(me.a) * 4, .8, me.z - Math.cos(me.a) * 4);
      v.renderer.render(scene, cam);
    });
    cleanup = () => { stop(); ro.disconnect(); keys.off(); v.renderer.dispose(); };
  }).catch(() => { status.textContent = "La 3D n'a pas pu se charger. Vérifie ta connexion puis recharge la page."; });
  return () => { dead = true; cleanup(); };
}

/* ===== Styles ===== */
document.head.append(h("style", {}, `
.sprint-zones { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; width: 100%; max-width: 640px; }
.sprint-zones button { min-height: 90px; border: 3px solid var(--hard); border-radius: 14px; background: var(--pc); color: #1A2240; display: flex; flex-direction: column; align-items: center; justify-content: center; touch-action: manipulation; }
.sprint-zones b { font-family: var(--f-display); font-size: 2rem; font-weight: 400; line-height: 1; }
.stat.now b { text-decoration: underline wavy; text-underline-offset: 6px; }
.code-board { display: flex; flex-direction: column; gap: 6px; background: var(--board); padding: 10px; border-radius: 14px; }
.code-row { display: flex; gap: 8px; align-items: center; padding: 3px 6px; border-radius: 10px; }
.code-row.cur { background: var(--board-dim); } .code-row.secret { border-bottom: 2px dashed var(--board-dim); padding-bottom: 8px; margin-bottom: 4px; }
.peg { width: 30px; height: 30px; border-radius: 50%; background: color-mix(in srgb, var(--board-ink) 12%, transparent); display: grid; place-items: center; color: var(--board-ink); font-weight: 700; }
.fb { display: grid; grid-template-columns: repeat(2, 10px); gap: 3px; margin-left: 8px; min-width: 23px; }
.fb i { width: 10px; height: 10px; border-radius: 50%; } .fb i.x { background: var(--board-ink); } .fb i.n { border: 2px solid var(--board-ink); }
.code-pal { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.code-pal button { width: 46px; height: 46px; border-radius: 50%; border: 3px solid var(--hard); color: #1A2240; font-weight: 700; }
.sudo { display: grid; grid-template-columns: repeat(9, 1fr); width: min(100%, 450px); border: 3px solid var(--hard); border-radius: 8px; overflow: hidden; background: var(--surface); }
.sudo button { aspect-ratio: 1; border: 0; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); background: var(--surface); color: var(--sky); font-size: clamp(1rem, 4.5vw, 1.4rem); font-weight: 600; padding: 0; }
.sudo button.fx { color: var(--ink); font-weight: 700; }
.sudo button.rel { background: color-mix(in srgb, var(--sky) 10%, var(--surface)); }
.sudo button.same { background: color-mix(in srgb, var(--sun) 35%, var(--surface)); }
.sudo button.sel { background: color-mix(in srgb, var(--sky) 35%, var(--surface)); }
.sudo button.bad { color: var(--coral); }
.sudo button.br { border-right: 3px solid var(--hard); } .sudo button.bb { border-bottom: 3px solid var(--hard); }
.sudo-pad { display: grid; grid-template-columns: repeat(10, 1fr); gap: 5px; width: min(100%, 450px); }
.sudo-pad button { border: 2px solid var(--hard); border-radius: 8px; background: var(--bg); padding: 8px 0; font-weight: 700; font-size: 1.05rem; }
.bowl-table { display: flex; flex-direction: column; gap: 4px; font-variant-numeric: tabular-nums; }
.bowl-row { display: grid; grid-template-columns: 70px repeat(5, 32px) 44px; gap: 4px; align-items: center; padding: 3px 8px; border-radius: 8px; }
.bowl-row.now { background: var(--bg); } .bowl-row span { text-align: center; } .bowl-row strong { text-align: right; }
.drive-pad { display: flex; gap: 12px; } .drive-pad button { width: 90px; height: 64px; border: 3px solid var(--hard); border-radius: 14px; background: var(--bg); font-size: 1.4rem; touch-action: none; }
`));

/* ===== Vignettes ===== */
const art = {
  sprint(ctx, W, H, T) { PCOL.forEach((c, i) => { ctx.fillStyle = T("--board-dim"); ctx.fillRect(20, 24 + i * 24, 260, 2); ctx.fillStyle = T(c); ctx.beginPath(); ctx.arc(60 + [150, 110, 190, 80][i], 14 + i * 24, 9, 0, 7); ctx.fill(); }); },
  sumo(ctx, W, H, T) { ctx.strokeStyle = T("--sky"); ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(150, 60, 110, 46, 0, 0, 7); ctx.stroke(); [[110, 50], [150, 72], [190, 48], [235, 86]].forEach(([x, y], i) => { ctx.fillStyle = T(PCOL[i]); ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fill(); }); },
  echelles(ctx, W, H, T) { for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = T((i + j) % 2 ? "--board-dim" : "--board"); ctx.fillRect(60 + i * 30, 15 + j * 30, 30, 30); } ctx.strokeStyle = T("--teal"); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(80, 100); ctx.lineTo(120, 25); ctx.moveTo(92, 104); ctx.lineTo(132, 29); ctx.stroke(); ctx.strokeStyle = T("--pink"); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(210, 25); ctx.bezierCurveTo(250, 60, 170, 70, 200, 100); ctx.stroke(); },
  famille(ctx, W, H, T, rr) { for (let i = 0; i < 6; i++) { ctx.fillStyle = T(PCOL[i % 4]); ctx.globalAlpha = i === 1 || i === 4 ? 1 : .55; rr(ctx, 46 + i * 36, 34, 30, 52, 6); } ctx.globalAlpha = 1; },
  escadrille(ctx, W, H, T) { ctx.fillStyle = T("--sky"); ctx.beginPath(); ctx.moveTo(150, 72); ctx.lineTo(135, 102); ctx.lineTo(150, 96); ctx.lineTo(165, 102); ctx.fill(); ctx.fillStyle = T("--sun"); [50, 36].forEach(y => ctx.fillRect(148, y, 4, 10)); [["--coral", 90, 30], ["--pink", 210, 24], ["--teal", 150, 12]].forEach(([c, x, y]) => { ctx.fillStyle = T(c); ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x - 13, y - 8); ctx.lineTo(x, y - 3); ctx.lineTo(x + 13, y - 8); ctx.fill(); }); },
  code(ctx, W, H, T) { [["--coral", "--sky", "--sun", "--teal"], ["--violet", "--sky", "--pink", "--sun"]].forEach((row, r) => row.forEach((c, i) => { ctx.fillStyle = T(c); ctx.beginPath(); ctx.arc(95 + i * 30, 40 + r * 36, 11, 0, 7); ctx.fill(); })); },
  sudoku(ctx, W, H, T) { ctx.strokeStyle = T("--board-dim"); for (let i = 0; i <= 9; i++) { ctx.lineWidth = i % 3 ? 1 : 2.5; ctx.beginPath(); ctx.moveTo(105 + i * 10, 15); ctx.lineTo(105 + i * 10, 105); ctx.stroke(); ctx.beginPath(); ctx.moveTo(105, 15 + i * 10); ctx.lineTo(195, 15 + i * 10); ctx.stroke(); } ctx.fillStyle = T("--board-ink"); ctx.font = "8px " + T("--f-body"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; [[0, 0, 5], [2, 1, 3], [4, 4, 9], [7, 2, 1], [5, 7, 8], [8, 8, 2], [1, 6, 7]].forEach(([x, y, n]) => ctx.fillText(String(n), 110 + x * 10, 20 + y * 10)); },
  bowling(ctx, W, H, T) { ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.moveTo(130, 10); ctx.lineTo(170, 10); ctx.lineTo(230, 120); ctx.lineTo(70, 120); ctx.fill(); ctx.fillStyle = "#f4f4f4"; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) { ctx.beginPath(); ctx.arc(150 + (k - r / 2) * 9, 14 + (3 - r) * 7, 3, 0, 7); ctx.fill(); } ctx.fillStyle = T("--violet"); ctx.beginPath(); ctx.arc(148, 96, 12, 0, 7); ctx.fill(); },
  circuit(ctx, W, H, T) { ctx.fillStyle = T("--teal"); ctx.globalAlpha = .5; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.strokeStyle = T("--board-dim"); ctx.lineWidth = 16; ctx.beginPath(); ctx.ellipse(150, 60, 110, 40, 0, 0, 7); ctx.stroke(); [["--sun", 60, 50], ["--coral", 230, 44], ["--sky", 160, 98]].forEach(([c, x, y]) => { ctx.fillStyle = T(c); ctx.fillRect(x - 8, y - 5, 16, 10); }); }
};

[
  { id: "sprint", title: "Sprint à 4", players: ["solo", "deux", "groupe"], genre: "Adresse", color: "--coral", tags: ["2 à 4 joueurs", "Tactile"], drawArt: art.sprint,
    desc: "Chaque joueur a sa touche. Tape le plus vite possible pour faire avancer ton pion jusqu'à l'arrivée.",
    help: "Touches S, G, K et P, ou chacun sa zone sur tablette. Compte à rebours de 3 secondes avant le départ.", mount: mountSprint },
  { id: "sumo", title: "Sumo glacé", players: ["solo", "deux", "groupe"], genre: "Arcade", color: "--sky", tags: ["1 à 4 joueurs", "Clavier ou tactile"], drawArt: art.sumo,
    desc: "Une patinoire qui rétrécit et jusqu'à quatre palets. Pousse les autres dehors, le dernier debout gagne la manche.",
    help: "Rouge : Z Q S D. Jaune : flèches. Vert : I J K L. Violet : 8 4 5 6. Les places vides sont prises par des ordis si tu veux. Premier à 3 manches.", mount: mountSumo },
  { id: "echelles", title: "Échelles et toboggans", players: ["deux", "groupe", "solo"], genre: "Réflexion", color: "--teal", tags: ["2 à 4 joueurs", "Dé"], drawArt: art.echelles,
    desc: "Lance le dé et file vers la case 100. Les échelles font monter, les toboggans font redescendre.",
    help: "Chacun son tour, lance le dé (bouton ou Espace). Un 6 fait rejouer. Tu peux remplir les places avec l'ordi.", mount: mountEchelles },
  { id: "famille", title: "Paires en famille", players: ["solo", "deux", "groupe"], genre: "Mémoire", color: "--violet", tags: ["2 à 4 joueurs", "Tour par tour"], drawArt: art.famille,
    desc: "Le jeu de paires, mais à plusieurs : chacun son tour, et celui qui trouve une paire rejoue.",
    help: "36 cartes, 18 paires. Le joueur dont c'est le tour est souligné. Celui qui a le plus de paires à la fin gagne.", mount: mountFamille },
  { id: "escadrille", title: "Escadrille", players: ["solo"], genre: "Arcade", color: "--sky", tags: ["Tir", "Record"], drawArt: art.escadrille,
    desc: "Pilote ton avion entre les tirs ennemis. Ramasse les cubes verts pour tirer en double, puis en triple.",
    help: "Souris, doigt ou flèches pour bouger. Le tir est automatique. Trois vies.", mount: mountEscadrille },
  { id: "code", title: "Code secret", players: ["solo"], genre: "Réflexion", color: "--violet", tags: ["Logique", "10 essais"], drawArt: art.code,
    desc: "Devine la combinaison de quatre couleurs. Après chaque essai, des indices te disent si tu chauffes.",
    help: "Clique les couleurs (ou tape 1 à 6), puis Valider (ou Entrée). Point plein : bien placé. Point creux : bonne couleur au mauvais endroit.", mount: mountCode },
  { id: "sudoku", title: "Sudoku", players: ["solo"], genre: "Mots et calcul", color: "--sun", tags: ["Logique", "3 niveaux"], drawArt: art.sudoku,
    desc: "Chaque ligne, colonne et carré contient les chiffres de 1 à 9 une seule fois. Une nouvelle grille à chaque partie.",
    help: "Clique une case puis un chiffre (ou tape-le). Les erreurs évidentes s'affichent en rouge. Flèches pour se déplacer.", mount: mountSudoku },
  { id: "bowling", title: "Bowling 3D", players: ["solo", "deux", "groupe"], genre: "Sport", dim: "3D", color: "--sun", tags: ["3D", "1 à 4 joueurs"], drawArt: art.bowling,
    desc: "Choisis ta position, vise, et renverse les dix quilles. Cinq manches, jusqu'à quatre joueurs chacun son tour.",
    help: "Premier clic (ou Espace) : position. Deuxième clic : direction. Strike = +5, spare = +3.", mount: mountBowling },
  { id: "circuit", title: "Circuit 3D", players: ["solo"], genre: "Sport", dim: "3D", color: "--teal", tags: ["3D", "Course", "Record"], drawArt: art.circuit,
    desc: "Trois tours de piste contre trois voitures pilotées par l'ordi. Sors de la route et tu ralentis.",
    help: "Flèche haut pour accélérer, bas pour freiner, gauche et droite pour tourner. Sur téléphone, la voiture accélère toute seule : utilise les boutons.", mount: mountCircuit }
].forEach(S.register);
S.lib.mountBowling = mountBowling;
})();
