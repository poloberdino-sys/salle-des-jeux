/* Salle des Jeux, lot 1 : onze nouveaux jeux (dont deux en 3D). */
(function () {
"use strict";
const S = window.SDJ;
if (!S) return;
const { h, seg, stat, store, tok, rr, makeCanvas, overlay, GAME_KEYS } = S;
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = irand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function rafLoop(step) {
  let last = 0, id = 0, on = true;
  const f = (t) => { if (!on) return; const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t; step(dt); id = requestAnimationFrame(f); };
  id = requestAnimationFrame(f);
  return () => { on = false; cancelAnimationFrame(id); };
}
function keyState(map) {
  const k = {}, t = {};
  const on = (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (map[key] === undefined) return;
    if (GAME_KEYS.has(e.key) || e.key === "Enter") e.preventDefault();
    const n = map[key];
    if (e.type === "keydown") { k[n] = true; t[n] = performance.now(); }
    else if (performance.now() - (t[n] || 0) < 60) setTimeout(() => { if (performance.now() - t[n] >= 60) k[n] = false; }, 60);
    else k[n] = false;
  };
  document.addEventListener("keydown", on); document.addEventListener("keyup", on);
  return { k, off: () => { document.removeEventListener("keydown", on); document.removeEventListener("keyup", on); } };
}
function best(key, val, lower) {
  const b = store.get(key, null);
  if (b === null || (lower ? val < b : val > b)) { store.set(key, val); return true; }
  return false;
}

/* ===== Grimpette ===== */
function mountGrimpette(stage) {
  const W = 360, H = 540;
  const { c, ctx } = makeCanvas(W, H);
  const sScore = stat("Hauteur", 0), sBest = stat("Record", store.get("climb-best", 0));
  const status = h("div", { class: "status" }, "Flèches ou Q/D pour aller à gauche et à droite. Sur téléphone, touche le côté de l'écran.");
  let p, plats, camY, top, state, pointerDir = 0;
  const keys = keyState({ ArrowLeft: "l", ArrowRight: "r", q: "l", a: "l", d: "r", " ": "go" });
  function addPlat(y) {
    const lvl = Math.max(0, -y / 1200);
    const moving = Math.random() < Math.min(.45, lvl * .15), weak = Math.random() < Math.min(.25, lvl * .08);
    plats.push({ x: rand(10, W - 80), y, w: 70, vx: moving ? rand(40, 90) * (Math.random() < .5 ? -1 : 1) : 0, weak, broken: false, spring: !weak && Math.random() < .08 });
  }
  function reset() {
    p = { x: W / 2 - 14, y: H - 80, vx: 0, vy: -650, w: 28, h: 28 };
    plats = []; camY = 0; top = 0; state = "ready";
    plats.push({ x: W / 2 - 40, y: H - 40, w: 80, vx: 0 });
    for (let y = H - 120; y > -H; y -= rand(60, 95)) addPlat(y);
    sScore.set(0);
  }
  function step(dt) {
    if (keys.k.go && state !== "run") { if (state === "over") reset(); state = "run"; }
    if (state !== "run") { draw(); return; }
    const dir = (keys.k.r ? 1 : 0) - (keys.k.l ? 1 : 0) || pointerDir;
    p.vx += (dir * 1400 - p.vx * 6) * dt;
    p.x += p.vx * dt; if (p.x < -p.w) p.x = W; if (p.x > W) p.x = -p.w;
    p.vy += 1500 * dt; const prevY = p.y; p.y += p.vy * dt;
    for (const pl of plats) {
      if (pl.vx) { pl.x += pl.vx * dt; if (pl.x < 0 || pl.x + pl.w > W) pl.vx *= -1; }
      if (p.vy > 0 && !pl.broken && prevY + p.h <= pl.y && p.y + p.h >= pl.y && p.x + p.w > pl.x + 4 && p.x < pl.x + pl.w - 4) {
        if (pl.weak) { pl.broken = true; continue; }
        p.y = pl.y - p.h; p.vy = pl.spring ? -1050 : -650;
      }
    }
    if (p.y < camY + H * .4) camY = p.y - H * .4;
    const height = Math.max(0, Math.round((H - 80 - p.y) / 10));
    if (height > top) { top = height; sScore.set(top); }
    plats = plats.filter(pl => pl.y < camY + H + 40);
    let highest = Math.min(...plats.map(pl => pl.y));
    while (highest > camY - 100) { highest -= rand(60, 100 + Math.min(40, top / 40)); addPlat(highest); }
    if (p.y > camY + H) {
      state = "over";
      if (best("climb-best", top)) { sBest.set(top); status.textContent = "Nouveau record : " + top + " !"; }
      else status.textContent = "Tu es tombé à " + top + ". Espace ou touche l'écran pour rejouer.";
    }
    draw();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = tok("--board-dim");
    for (let i = 0; i < 12; i++) { const y = ((i * 97 - camY * .3) % H + H) % H; ctx.fillRect((i * 53) % W, y, 3, 3); }
    for (const pl of plats) {
      if (pl.broken) continue;
      ctx.fillStyle = tok(pl.weak ? "--coral" : pl.vx ? "--sky" : "--teal");
      ctx.globalAlpha = pl.weak ? .7 : 1; rr(ctx, pl.x, pl.y - camY, pl.w, 10, 5); ctx.globalAlpha = 1;
      if (pl.spring) { ctx.fillStyle = tok("--sun"); rr(ctx, pl.x + pl.w / 2 - 8, pl.y - camY - 8, 16, 8, 3); }
    }
    ctx.fillStyle = tok("--sun"); rr(ctx, p.x, p.y - camY, p.w, p.h, 8);
    ctx.fillStyle = tok("--board");
    ctx.beginPath(); ctx.arc(p.x + 9, p.y - camY + 11, 3, 0, 7); ctx.arc(p.x + 19, p.y - camY + 11, 3, 0, 7); ctx.fill();
    if (state === "ready") overlay(ctx, W, H, "GRIMPETTE", "Espace ou toucher pour commencer");
    if (state === "over") overlay(ctx, W, H, "PATATRAS", "Hauteur : " + top);
  }
  const ptr = (e) => { const r = c.getBoundingClientRect(); pointerDir = (e.clientX - r.left) < r.width / 2 ? -1 : 1; };
  c.addEventListener("pointerdown", (e) => { if (state !== "run") { if (state === "over") reset(); state = "run"; } ptr(e); });
  c.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "touch") ptr(e); });
  const up = () => { pointerDir = 0; };
  c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); c.addEventListener("pointerleave", up);
  stage.append(h("div", { class: "stats" }, sScore.el, sBest.el), h("div", { class: "canvas-box" }, c), status);
  c.style.margin = "0 auto";
  reset();
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); };
}

/* ===== Pop-ballons ===== */
function mountBallons(stage) {
  const W = 480, H = 400;
  const { c, ctx } = makeCanvas(W, H);
  const sScore = stat("Points", 0), sTime = stat("Temps", 45), sBest = stat("Record", store.get("pop-best", 0));
  const status = h("div", { class: "status" }, "Éclate un maximum de ballons en 45 secondes. Évite les ballons gris à mèche.");
  let balloons, sparks, score, left, state, spawn;
  const COLS = ["--coral", "--sky", "--teal", "--violet", "--pink"];
  function reset() { balloons = []; sparks = []; score = 0; left = 45; spawn = 0; state = "ready"; sScore.set(0); sTime.set(45); }
  function add() {
    const r = Math.random(), kind = r < .08 ? "gold" : r < .2 ? "bomb" : "norm";
    const rad = kind === "gold" ? 16 : rand(18, 26);
    balloons.push({ x: rand(rad, W - rad), y: H + rad, r: rad, vy: rand(60, 110) + (45 - left) * 2.2, sway: rand(0, 6), kind, col: COLS[irand(COLS.length)] });
  }
  function step(dt) {
    if (state === "run") {
      left -= dt; sTime.set(Math.max(0, Math.ceil(left)));
      spawn -= dt; if (spawn <= 0) { add(); spawn = Math.max(.22, .7 - (45 - left) * .01); }
      for (const b of balloons) { b.y -= b.vy * dt; b.sway += dt * 2; }
      balloons = balloons.filter(b => b.y > -b.r * 2);
      if (left <= 0) {
        state = "over";
        if (best("pop-best", score)) { sBest.set(score); status.textContent = "Nouveau record : " + score + " points !"; }
        else status.textContent = "Fini ! " + score + " points. Clique pour rejouer.";
      }
    }
    for (const s of sparks) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    sparks = sparks.filter(s => s.t > 0);
    draw();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    for (const b of balloons) {
      const x = b.x + Math.sin(b.sway) * 6;
      ctx.strokeStyle = tok("--board-dim"); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, b.y + b.r); ctx.lineTo(x + 3, b.y + b.r + 22); ctx.stroke();
      ctx.fillStyle = b.kind === "bomb" ? "#7A8194" : tok(b.kind === "gold" ? "--sun" : b.col);
      ctx.beginPath(); ctx.ellipse(x, b.y, b.r * .86, b.r, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(x - b.r * .3, b.y - b.r * .35, b.r * .18, b.r * .28, -.4, 0, 7); ctx.fill();
      if (b.kind === "bomb") { ctx.fillStyle = tok("--coral"); ctx.fillRect(x - 2, b.y - b.r - 7, 4, 7); }
      if (b.kind === "gold") { ctx.fillStyle = tok("--board"); ctx.font = "700 12px " + tok("--f-body"); ctx.textAlign = "center"; ctx.fillText("+5", x, b.y + 4); }
    }
    for (const s of sparks) { ctx.globalAlpha = Math.max(0, s.t * 2); ctx.fillStyle = tok(s.col); ctx.fillRect(s.x, s.y, 4, 4); }
    ctx.globalAlpha = 1;
    if (state === "ready") overlay(ctx, W, H, "POP-BALLONS", "Clique ou touche pour commencer");
    if (state === "over") overlay(ctx, W, H, score + " POINTS", "Clique pour rejouer");
  }
  c.addEventListener("pointerdown", (e) => {
    if (state !== "run") { reset(); state = "run"; return; }
    const r = c.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i], x = b.x + Math.sin(b.sway) * 6;
      if ((mx - x) ** 2 + (my - b.y) ** 2 < (b.r + 6) ** 2) {
        balloons.splice(i, 1);
        score = Math.max(0, score + (b.kind === "gold" ? 5 : b.kind === "bomb" ? -5 : 1)); sScore.set(score);
        for (let k = 0; k < 10; k++) sparks.push({ x, y: b.y, vx: rand(-120, 120), vy: rand(-120, 120), t: .5, col: b.kind === "bomb" ? "--coral" : b.kind === "gold" ? "--sun" : b.col });
        break;
      }
    }
  });
  stage.append(h("div", { class: "stats" }, sScore.el, sTime.el, sBest.el), h("div", { class: "canvas-box" }, c), status);
  c.style.margin = "0 auto";
  reset();
  return rafLoop(step);
}

/* ===== Taquin ===== */
function mountTaquin(stage) {
  let n = store.get("taquin-n", 4), tiles, moves, t0, tick;
  const sMoves = stat("Coups", 0), sTime = stat("Temps", "0:00"), sBest = stat("Record", "–");
  const status = h("div", { class: "status", "aria-live": "polite" });
  const grid = h("div", { class: "taquin" });
  const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  function showBest() { const b = store.get("taquin-best-" + n, null); sBest.set(b ? b + " coups" : "–"); }
  function solvable(a) {
    let inv = 0; const flat = a.filter(x => x);
    for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length; j++) if (flat[i] > flat[j]) inv++;
    if (n % 2) return inv % 2 === 0;
    const blankRowFromBottom = n - Math.floor(a.indexOf(0) / n);
    return (inv + blankRowFromBottom) % 2 === 1;
  }
  function reset() {
    clearInterval(tick); t0 = null; moves = 0; sMoves.set(0); sTime.set("0:00"); showBest();
    do { tiles = shuffle([...Array(n * n).keys()]); } while (!solvable(tiles) || done());
    status.textContent = "Remets les nombres dans l'ordre, la case vide en bas à droite.";
    render();
  }
  function done() { return tiles.every((v, i) => v === (i === n * n - 1 ? 0 : i + 1)); }
  function render() {
    grid.style.gridTemplateColumns = "repeat(" + n + ", 1fr)"; grid.textContent = "";
    tiles.forEach((v, i) => {
      const b = h("button", { type: "button", class: v ? (v === i + 1 ? "ok" : "") : "empty", "aria-label": v ? "Tuile " + v : "Case vide" }, v ? String(v) : "");
      b.disabled = !v; b.addEventListener("click", () => slide(i)); grid.append(b);
    });
  }
  function slide(i) {
    const e = tiles.indexOf(0), r = (x) => Math.floor(x / n), col = (x) => x % n;
    if (r(i) !== r(e) && col(i) !== col(e)) return;
    if (!t0) { t0 = Date.now(); tick = setInterval(() => sTime.set(fmt(Math.floor((Date.now() - t0) / 1000))), 500); }
    const stepIdx = r(i) === r(e) ? (i > e ? 1 : -1) : (i > e ? n : -n);
    let k = e; while (k !== i) { tiles[k] = tiles[k + stepIdx]; k += stepIdx; } tiles[i] = 0;
    moves++; sMoves.set(moves); render();
    if (done()) {
      clearInterval(tick);
      if (best("taquin-best-" + n, moves, true)) status.textContent = "Bravo ! Nouveau record : " + moves + " coups.";
      else status.textContent = "Bravo ! Résolu en " + moves + " coups.";
      showBest(); grid.querySelectorAll("button").forEach(b => b.disabled = true);
    }
  }
  function onKey(e) {
    const e0 = tiles.indexOf(0), map = { ArrowUp: e0 + n, ArrowDown: e0 - n, ArrowLeft: e0 + 1, ArrowRight: e0 - 1 };
    if (map[e.key] === undefined) return; e.preventDefault();
    const t = map[e.key];
    if (t < 0 || t >= n * n) return;
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && Math.floor(t / n) !== Math.floor(e0 / n)) return;
    slide(t);
  }
  document.addEventListener("keydown", onKey);
  stage.append(h("div", { class: "bar" }, seg([[3, "3 × 3"], [4, "4 × 4"], [5, "5 × 5"]], n, (v) => { n = v; store.set("taquin-n", v); reset(); }),
    h("button", { class: "btn", type: "button", onclick: reset }, "Mélanger")), h("div", { class: "stats" }, sMoves.el, sTime.el, sBest.el), grid, status);
  reset();
  return () => { clearInterval(tick); document.removeEventListener("keydown", onKey); };
}

/* ===== Mot mystère ===== */
const MOTS = ["ABRICOT","AVENTURE","BALEINE","BICYCLETTE","BOUSSOLE","CABANE","CAMELEON","CASCADE","CERISE","CHATEAU","CITROUILLE","COMETE","CORNICHON","CROCODILE","DAUPHIN","DINOSAURE","DRAGON","ECUREUIL","ESCARGOT","ETOILE","FANTOME","FLAMANT","FONTAINE","FOURMI","FUSEE","GIRAFE","GRENOUILLE","GUITARE","HAMSTER","HELICOPTERE","HERISSON","HIBOU","IGLOO","JARDIN","KANGOUROU","KAYAK","LABYRINTHE","LANTERNE","LICORNE","LUCIOLE","MAGICIEN","MANCHOT","MONTAGNE","MOUSTIQUE","NUAGE","OCEAN","ORAGE","ORDINATEUR","PAPILLON","PARAPLUIE","PELICAN","PIRATE","PINGOUIN","PIZZA","PLANETE","POMPIER","PYRAMIDE","RAQUETTE","REQUIN","ROBOT","SABLIER","SAPIN","SAUTERELLE","SERPENT","SOUS-MARIN","SQUELETTE","TAMBOUR","TELESCOPE","TOBOGGAN","TORTUE","TOUCAN","TRAMPOLINE","TRESOR","TROMPETTE","VOLCAN","WAGON","XYLOPHONE","YAOURT","ZEBRE","TRAMPOLINE","CHOCOLAT","BIBLIOTHEQUE","ASTRONAUTE","MARMOTTE","CAROTTE","PANTALON","CHAUSSETTE","ARC-EN-CIEL"];
function mountMot(stage) {
  const MAX = 7;
  let word, found, wrong, over, streak = 0;
  const sLives = stat("Essais", MAX), sStreak = stat("Série", 0), sBest = stat("Record", store.get("mot-best", 0));
  const status = h("div", { class: "status", "aria-live": "polite" });
  const wordEl = h("div", { class: "mot" }), hearts = h("div", { class: "hearts", "aria-hidden": "true" });
  const kb = h("div", { class: "kb" });
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const keysEl = {};
  letters.forEach(L => { const b = h("button", { type: "button" }, L); b.addEventListener("click", () => guess(L)); keysEl[L] = b; kb.append(b); });
  function render() {
    wordEl.textContent = "";
    word.split("").forEach(ch => wordEl.append(h("span", { class: /[A-Z]/.test(ch) ? (found.has(ch) || over ? "on" : "") : "sep" }, /[A-Z]/.test(ch) ? (found.has(ch) || over ? ch : "") : ch)));
    hearts.textContent = "";
    for (let i = 0; i < MAX; i++) hearts.append(h("span", { class: i < MAX - wrong ? "full" : "" }));
    sLives.set(MAX - wrong);
  }
  function next() {
    word = MOTS[irand(MOTS.length)]; found = new Set(); wrong = 0; over = false;
    Object.values(keysEl).forEach(b => { b.disabled = false; b.className = ""; });
    status.textContent = "Devine le mot lettre par lettre. " + MAX + " erreurs permises.";
    render();
  }
  function guess(L) {
    if (over || keysEl[L].disabled) return;
    keysEl[L].disabled = true;
    if (word.includes(L)) { found.add(L); keysEl[L].className = "hit"; }
    else { wrong++; keysEl[L].className = "miss"; }
    const won = word.split("").every(ch => !/[A-Z]/.test(ch) || found.has(ch));
    if (won) { over = true; streak++; sStreak.set(streak); if (best("mot-best", streak)) sBest.set(streak); status.textContent = "Trouvé ! Série de " + streak + ". Clique « Mot suivant »."; }
    else if (wrong >= MAX) { over = true; status.textContent = "Perdu, c'était " + word + ". Ta série retombe à 0."; streak = 0; sStreak.set(0); }
    render();
  }
  function onKey(e) { const L = e.key.toUpperCase(); if (/^[A-Z]$/.test(L)) guess(L); else if (e.key === "Enter" && over) next(); }
  document.addEventListener("keydown", onKey);
  stage.append(h("div", { class: "stats" }, sLives.el, sStreak.el, sBest.el), hearts, wordEl, kb, status, h("div", { class: "bar" }, h("button", { class: "btn", type: "button", onclick: next }, "Mot suivant")));
  next();
  return () => document.removeEventListener("keydown", onKey);
}

/* ===== Calcul éclair ===== */
function mountCalcul(stage) {
  const DUR = 60;
  let q, score, left, state, tick, combo;
  const sScore = stat("Bonnes", 0), sTime = stat("Temps", DUR), sBest = stat("Record", store.get("calc-best", 0));
  const status = h("div", { class: "status", "aria-live": "polite" }, "Un maximum de bonnes réponses en 60 secondes.");
  const qEl = h("div", { class: "calc-q" }, "? + ?");
  const input = h("input", { id: "calc-in", type: "text", inputmode: "numeric", autocomplete: "off", class: "calc-in", "aria-label": "Ta réponse" });
  const startBtn = h("button", { class: "btn", type: "button" }, "Commencer");
  function make() {
    const lvl = Math.min(4, Math.floor(score / 6));
    const ops = ["+", "−", "×", "÷"].slice(0, 2 + Math.min(2, Math.floor(lvl / 1.5)));
    const op = ops[irand(ops.length)], big = 10 + lvl * 15;
    let a, b, r;
    if (op === "+") { a = irand(big) + 1; b = irand(big) + 1; r = a + b; }
    else if (op === "−") { a = irand(big) + 5; b = irand(a); r = a - b; }
    else if (op === "×") { a = irand(8 + lvl) + 2; b = irand(9) + 2; r = a * b; }
    else { b = irand(8) + 2; r = irand(9 + lvl) + 1; a = b * r; }
    q = { text: a + " " + op + " " + b, r };
    qEl.textContent = q.text + " = ?"; input.value = "";
  }
  function start() {
    score = 0; combo = 0; left = DUR; state = "run"; sScore.set(0); sTime.set(DUR);
    input.disabled = false; input.focus(); make(); status.textContent = "Tape ta réponse, elle est validée toute seule.";
    clearInterval(tick);
    tick = setInterval(() => { left--; sTime.set(left); if (left <= 0) end(); }, 1000);
  }
  function end() {
    clearInterval(tick); state = "over"; input.disabled = true; qEl.textContent = "Temps écoulé !";
    if (best("calc-best", score)) { sBest.set(score); status.textContent = "Nouveau record : " + score + " bonnes réponses !"; }
    else status.textContent = score + " bonnes réponses. Clique « Commencer » pour retenter.";
  }
  input.addEventListener("input", () => {
    if (state !== "run") return;
    const v = input.value.trim();
    if (v === String(q.r)) { score++; combo++; sScore.set(score); if (combo % 5 === 0) { left += 3; status.textContent = "5 d'affilée : +3 secondes !"; } make(); }
    else if (v.length >= String(q.r).length && v !== String(q.r).slice(0, v.length)) { combo = 0; input.classList.add("bad"); setTimeout(() => { input.classList.remove("bad"); input.value = ""; }, 250); }
  });
  startBtn.addEventListener("click", start);
  input.disabled = true;
  stage.append(h("div", { class: "stats" }, sScore.el, sTime.el, sBest.el), qEl, input, h("div", { class: "bar" }, startBtn), status);
  return () => clearInterval(tick);
}

/* ===== Bataille navale ===== */
function mountNavale(stage) {
  const N = 8, FLEET = [4, 3, 3, 2, 2];
  let me, cpu, over, turn, hunt, timer = null;
  const status = h("div", { class: "status", "aria-live": "polite" });
  const sMe = stat("Tes bateaux", FLEET.length), sCpu = stat("Bateaux ennemis", FLEET.length);
  const gMe = h("div", { class: "sea" }), gCpu = h("div", { class: "sea target" });
  function place() {
    const g = { cell: Array(N * N).fill(-1), shot: Array(N * N).fill(false), ships: [] };
    FLEET.forEach((len, si) => {
      for (;;) {
        const hz = Math.random() < .5, x = irand(hz ? N - len + 1 : N), y = irand(hz ? N : N - len + 1);
        const cells = Array.from({ length: len }, (_, k) => (y + (hz ? 0 : k)) * N + x + (hz ? k : 0));
        if (cells.some(c => g.cell[c] !== -1)) continue;
        cells.forEach(c => g.cell[c] = si); g.ships.push({ cells, hits: 0 }); break;
      }
    });
    return g;
  }
  const alive = (g) => g.ships.filter(s => s.hits < s.cells.length).length;
  function fire(g, i) {
    g.shot[i] = true; const si = g.cell[i];
    if (si < 0) return "eau";
    const s = g.ships[si]; s.hits++;
    return s.hits === s.cells.length ? "coulé" : "touché";
  }
  function draw(el, g, mine) {
    el.textContent = "";
    for (let i = 0; i < N * N; i++) {
      const si = g.cell[i], sunk = si >= 0 && g.ships[si].hits === g.ships[si].cells.length;
      const cls = g.shot[i] ? (si >= 0 ? (sunk ? "sunk" : "hit") : "miss") : (mine && si >= 0 ? "ship" : "");
      const b = h("button", { type: "button", class: cls, "aria-label": "Case " + "ABCDEFGH"[i % N] + (Math.floor(i / N) + 1) });
      b.disabled = mine || g.shot[i] || over || turn !== "me";
      if (!mine) b.addEventListener("click", () => shoot(i));
      el.append(b);
    }
    sMe.set(alive(me)); sCpu.set(alive(cpu));
  }
  function render() { draw(gMe, me, true); draw(gCpu, cpu, false); }
  function shoot(i) {
    if (over || turn !== "me" || cpu.shot[i]) return;
    const r = fire(cpu, i);
    if (!alive(cpu)) { over = true; status.textContent = "Tu as coulé toute la flotte ennemie. Victoire !"; render(); return; }
    status.textContent = r === "eau" ? "Dans l'eau. L'ordi tire…" : r === "touché" ? "Touché ! Rejoue." : "Coulé ! Rejoue.";
    if (r === "eau") { turn = "cpu"; render(); timer = setTimeout(cpuShot, 650); } else render();
  }
  function cpuShot() {
    let i;
    hunt = hunt.filter(x => !me.shot[x]);
    if (hunt.length) i = hunt.shift();
    else { const free = [...Array(N * N).keys()].filter(x => !me.shot[x] && ((x % N) + Math.floor(x / N)) % 2 === 0); const any = free.length ? free : [...Array(N * N).keys()].filter(x => !me.shot[x]); i = any[irand(any.length)]; }
    const r = fire(me, i);
    if (r === "touché") { const x = i % N, y = Math.floor(i / N); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N) hunt.unshift(ny * N + nx); }); }
    if (r === "coulé") hunt = [];
    if (!alive(me)) { over = true; status.textContent = "L'ordi a coulé tous tes bateaux. Revanche ?"; render(); return; }
    if (r === "eau") { turn = "me"; status.textContent = "L'ordi a raté. À toi de tirer."; render(); }
    else { status.textContent = "L'ordi t'a " + r + " un bateau ! Il rejoue…"; render(); timer = setTimeout(cpuShot, 700); }
  }
  function reset() { clearTimeout(timer); me = place(); cpu = place(); over = false; turn = "me"; hunt = []; status.textContent = "Tire sur la grille de droite pour trouver les 5 bateaux de l'ordi."; render(); }
  stage.append(h("div", { class: "bar" }, h("button", { class: "btn", type: "button", onclick: reset }, "Nouvelle partie")), h("div", { class: "stats" }, sMe.el, sCpu.el),
    h("div", { class: "seas" }, h("div", { class: "sea-box" }, h("small", {}, "Ta flotte"), gMe), h("div", { class: "sea-box" }, h("small", {}, "Flotte ennemie : tire ici"), gCpu)), status);
  reset();
  return () => clearTimeout(timer);
}

/* ===== Chars à deux ===== */
function mountChars(stage) {
  const W = 640, H = 400, GOAL = 5;
  const { c, ctx } = makeCanvas(W, H);
  const s1 = stat("Rouge", 0), s2 = stat("Jaune", 0);
  const status = h("div", { class: "status" }, "Rouge : Z Q S D pour bouger, F pour tirer. Jaune : flèches pour bouger, Entrée ou L pour tirer. Premier à 5.");
  const keys = keyState({ z: "u1", w: "u1", s: "d1", q: "l1", a: "l1", d: "r1", f: "f1", ArrowUp: "u2", ArrowDown: "d2", ArrowLeft: "l2", ArrowRight: "r2", Enter: "f2", l: "f2", " ": "go" });
  const WALLS = [[150, 80, 20, 120], [470, 200, 20, 120], [290, 0, 60, 70], [290, 330, 60, 70], [240, 180, 160, 20], [80, 300, 100, 18], [460, 82, 100, 18]];
  let t1, t2, shells, state, wait, score = [0, 0], mode = store.get("chars-mode", "deux"), stuckT = 0, evade = 0, lastP = null;
  function botChars(dt) {
    const want = Math.atan2(t1.y - t2.y, t1.x - t2.x); let d = want - t2.a;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const dist = Math.hypot(t1.x - t2.x, t1.y - t2.y);
    if (lastP && Math.hypot(lastP[0] - t2.x, lastP[1] - t2.y) < .5) stuckT += dt; else stuckT = 0;
    lastP = [t2.x, t2.y];
    if (stuckT > .5) { evade = .7; stuckT = 0; }
    if (evade > 0) { evade -= dt; return { l: false, r: true, u: evade < .4, d: evade >= .4, f: false }; }
    return { l: d < -.08, r: d > .08, u: dist > 150, d: dist < 70, f: Math.abs(d) < .18 && Math.random() < .12 };
  }
  const hitWall = (x, y, r) => x < r || y < r || x > W - r || y > H - r || WALLS.some(([wx, wy, ww, wh]) => x + r > wx && x - r < wx + ww && y + r > wy && y - r < wy + wh);
  function spawn() { t1 = { x: 60, y: 60, a: 0, cd: 0, col: "--coral" }; t2 = { x: W - 60, y: H - 60, a: Math.PI, cd: 0, col: "--sun" }; shells = []; wait = .6; }
  function drive(t, u, d, l, r, f, dt) {
    t.a += ((r ? 1 : 0) - (l ? 1 : 0)) * 3.2 * dt;
    const sp = ((u ? 1 : 0) - (d ? 1 : 0)) * 140 * dt;
    const nx = t.x + Math.cos(t.a) * sp, ny = t.y + Math.sin(t.a) * sp;
    if (!hitWall(nx, t.y, 15)) t.x = nx; if (!hitWall(t.x, ny, 15)) t.y = ny;
    t.cd -= dt;
    if (f && t.cd <= 0 && shells.filter(s => s.owner === t).length < 3) { shells.push({ x: t.x + Math.cos(t.a) * 22, y: t.y + Math.sin(t.a) * 22, vx: Math.cos(t.a) * 320, vy: Math.sin(t.a) * 320, life: 3, bounces: 2, owner: t }); t.cd = .35; }
  }
  function step(dt) {
    if (keys.k.go && state !== "run") { if (state === "over") score = [0, 0]; s1.set(score[0]); s2.set(score[1]); spawn(); state = "run"; }
    if (state === "run") {
      if (wait > 0) wait -= dt;
      else {
        drive(t1, keys.k.u1, keys.k.d1, keys.k.l1, keys.k.r1, keys.k.f1, dt);
        if (mode === "ordi") { const ai = botChars(dt); drive(t2, ai.u, ai.d, ai.l, ai.r, ai.f, dt); }
        else drive(t2, keys.k.u2, keys.k.d2, keys.k.l2, keys.k.r2, keys.k.f2, dt);
        for (const s of shells) {
          s.life -= dt;
          const nx = s.x + s.vx * dt; if (hitWall(nx, s.y, 4)) { s.vx *= -1; s.bounces--; } else s.x = nx;
          const ny = s.y + s.vy * dt; if (hitWall(s.x, ny, 4)) { s.vy *= -1; s.bounces--; } else s.y = ny;
          for (const [t, i] of [[t1, 1], [t2, 0]]) {
            if (s.life > 0 && (s.x - t.x) ** 2 + (s.y - t.y) ** 2 < 17 ** 2 && (s.owner !== t || s.life < 2.85)) {
              s.life = 0; score[i]++; s1.set(score[0]); s2.set(score[1]);
              if (score[i] >= GOAL) { state = "over"; status.textContent = (i ? "Jaune" : "Rouge") + " gagne " + score[i] + " à " + score[1 - i] + " ! Espace pour rejouer."; }
              else spawn();
            }
          }
        }
        shells = shells.filter(s => s.life > 0 && s.bounces >= 0);
      }
    }
    draw();
  }
  function tank(t) {
    ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.a);
    ctx.fillStyle = tok(t.col); rr(ctx, -15, -12, 30, 24, 5);
    ctx.fillStyle = tok("--board"); rr(ctx, -6, -6, 12, 12, 3);
    ctx.fillStyle = tok(t.col); ctx.fillRect(4, -3, 18, 6);
    ctx.restore();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = tok("--board-dim"); WALLS.forEach(([x, y, w, hh]) => rr(ctx, x, y, w, hh, 4));
    if (t1) { tank(t1); tank(t2); }
    ctx.fillStyle = tok("--board-ink"); (shells || []).forEach(s => { ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, 7); ctx.fill(); });
    if (state === "ready") overlay(ctx, W, H, "CHARS À DEUX", "Espace pour commencer");
    if (state === "over") overlay(ctx, W, H, score[0] > score[1] ? "ROUGE GAGNE" : "JAUNE GAGNE", "Espace pour rejouer");
  }
  state = "ready"; spawn();
  const charsSeg = seg([["deux", "À deux"], ["ordi", "Contre l'ordi"]], mode, (v) => { mode = v; store.set("chars-mode", v); score = [0, 0]; s1.set(0); s2.set(0); state = "ready"; spawn(); s2.el.querySelector("small").textContent = v === "ordi" ? "Ordi" : "Jaune"; });
  s2.el.querySelector("small").textContent = mode === "ordi" ? "Ordi" : "Jaune";
  const tp = touchPads(c);
  const pads = () => tp.set([{ name: "Rouge", col: "--coral", up: "z", down: "s", left: "q", right: "d", fire: "f" }].concat(mode === "ordi" ? [] : [{ name: "Jaune", col: "--sun", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", fire: "Enter" }]));
  pads(); charsSeg.addEventListener("click", () => setTimeout(pads));
  stage.append(h("div", { class: "bar" }, charsSeg), h("div", { class: "stats" }, s1.el, s2.el), h("div", { class: "canvas-box" }, c), status, tp.el, h("p", { class: "touch-only game-help" }, "Touche le terrain pour commencer."));
  c.style.margin = "0 auto";
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); };
}

/* ===== Palet glissant ===== */
function mountPalet(stage) {
  const W = 640, H = 360, GOAL = 7, MR = 24, PR = 14, GOALH = 120;
  const { c, ctx } = makeCanvas(W, H);
  let mode = store.get("palet-mode", "deux");
  const s1 = stat("Gauche", 0), s2 = stat("Droite", 0);
  const status = h("div", { class: "status" });
  const keys = keyState({ z: "u1", w: "u1", s: "d1", q: "l1", a: "l1", d: "r1", ArrowUp: "u2", ArrowDown: "d2", ArrowLeft: "l2", ArrowRight: "r2", " ": "go" });
  let m1, m2, puck, score, state, ptrs = new Map();
  function help() { status.textContent = mode === "deux" ? "Gauche : Z Q S D. Droite : flèches. Sur tablette, chacun pilote avec un doigt sur sa moitié. Premier à 7." : "Pilote le palet de gauche à la souris, au doigt ou avec Z Q S D. Premier à 7."; s2.el.querySelector("small").textContent = mode === "deux" ? "Droite" : "Ordi"; }
  function serve(dir) { puck = { x: W / 2, y: H / 2, vx: 0, vy: 0 }; if (dir) { puck.vx = 60 * dir; puck.vy = rand(-40, 40); } }
  function reset() { m1 = { x: 80, y: H / 2, px: 80, py: H / 2, tx: null, ty: null }; m2 = { x: W - 80, y: H / 2, px: W - 80, py: H / 2, tx: null, ty: null }; score = [0, 0]; s1.set(0); s2.set(0); serve(0); state = "ready"; help(); }
  function moveM(m, u, d, l, r, minX, maxX, dt) {
    m.px = m.x; m.py = m.y;
    if (m.tx !== null) { m.x += (m.tx - m.x) * Math.min(1, dt * 18); m.y += (m.ty - m.y) * Math.min(1, dt * 18); }
    m.x += ((r ? 1 : 0) - (l ? 1 : 0)) * 380 * dt; m.y += ((d ? 1 : 0) - (u ? 1 : 0)) * 380 * dt;
    m.x = Math.max(minX + MR, Math.min(maxX - MR, m.x)); m.y = Math.max(MR, Math.min(H - MR, m.y));
  }
  function collide(m, dt) {
    const dx = puck.x - m.x, dy = puck.y - m.y, d = Math.hypot(dx, dy);
    if (d < MR + PR && d > 0) {
      const nx = dx / d, ny = dy / d;
      puck.x = m.x + nx * (MR + PR); puck.y = m.y + ny * (MR + PR);
      const mvx = (m.x - m.px) / dt, mvy = (m.y - m.py) / dt;
      const rel = (puck.vx - mvx) * nx + (puck.vy - mvy) * ny;
      if (rel < 0) { puck.vx -= 1.9 * rel * nx; puck.vy -= 1.9 * rel * ny; }
      const sp = Math.hypot(puck.vx, puck.vy); if (sp > 900) { puck.vx *= 900 / sp; puck.vy *= 900 / sp; }
    }
  }
  function step(dt) {
    if (keys.k.go && state !== "run") { if (state === "over") reset(); state = "run"; }
    if (state === "run") {
      moveM(m1, keys.k.u1, keys.k.d1, keys.k.l1, keys.k.r1, 0, W / 2, dt);
      if (mode === "deux") moveM(m2, keys.k.u2, keys.k.d2, keys.k.l2, keys.k.r2, W / 2, W, dt);
      else {
        const home = puck.x < W / 2;
        m2.tx = home ? W - 70 : Math.max(W / 2 + MR, puck.x + 18); m2.ty = home ? H / 2 + (puck.y - H / 2) * .5 : puck.y;
        const sp = 260 * dt; m2.px = m2.x; m2.py = m2.y;
        m2.x += Math.max(-sp, Math.min(sp, m2.tx - m2.x)); m2.y += Math.max(-sp, Math.min(sp, m2.ty - m2.y));
        m2.x = Math.max(W / 2 + MR, Math.min(W - MR, m2.x)); m2.y = Math.max(MR, Math.min(H - MR, m2.y));
      }
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        const d = dt / steps;
        puck.x += puck.vx * d; puck.y += puck.vy * d;
        if (puck.y < PR) { puck.y = PR; puck.vy = Math.abs(puck.vy); }
        if (puck.y > H - PR) { puck.y = H - PR; puck.vy = -Math.abs(puck.vy); }
        const inGoal = Math.abs(puck.y - H / 2) < GOALH / 2;
        if (puck.x < PR && !inGoal) { puck.x = PR; puck.vx = Math.abs(puck.vx); }
        if (puck.x > W - PR && !inGoal) { puck.x = W - PR; puck.vx = -Math.abs(puck.vx); }
        collide(m1, dt); collide(m2, dt);
      }
      puck.vx *= Math.pow(.6, dt); puck.vy *= Math.pow(.6, dt);
      if (puck.x < -PR || puck.x > W + PR) {
        const i = puck.x > W ? 0 : 1; score[i]++; s1.set(score[0]); s2.set(score[1]);
        if (score[i] >= GOAL) { state = "over"; status.textContent = (i ? (mode === "deux" ? "Droite" : "L'ordi") : "Gauche") + " gagne " + score[i] + " à " + score[1 - i] + " ! Espace ou toucher pour rejouer."; }
        serve(i ? 1 : -1);
      }
    }
    draw();
  }
  function draw() {
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = tok("--board-dim"); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 50, 0, 7); ctx.stroke();
    ctx.fillStyle = tok("--coral"); ctx.fillRect(0, H / 2 - GOALH / 2, 5, GOALH);
    ctx.fillStyle = tok("--sun"); ctx.fillRect(W - 5, H / 2 - GOALH / 2, 5, GOALH);
    for (const [m, col] of [[m1, "--coral"], [m2, "--sun"]]) { ctx.fillStyle = tok(col); ctx.beginPath(); ctx.arc(m.x, m.y, MR, 0, 7); ctx.fill(); ctx.fillStyle = tok("--board"); ctx.globalAlpha = .3; ctx.beginPath(); ctx.arc(m.x, m.y, MR * .5, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = tok("--board-ink"); ctx.beginPath(); ctx.arc(puck.x, puck.y, PR, 0, 7); ctx.fill();
    if (state === "ready") overlay(ctx, W, H, "PALET GLISSANT", "Espace ou toucher pour commencer");
    if (state === "over") overlay(ctx, W, H, score[0] > score[1] ? "GAUCHE GAGNE" : (mode === "deux" ? "DROITE GAGNE" : "L'ORDI GAGNE"), "Espace ou toucher pour rejouer");
  }
  const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); if (state !== "run") { if (state === "over") reset(); state = "run"; } const [x] = pos(e); ptrs.set(e.pointerId, mode === "deux" && x > W / 2 ? m2 : m1); const [px, py] = pos(e); const m = ptrs.get(e.pointerId); m.tx = px; m.ty = py; });
  c.addEventListener("pointermove", (e) => { let m = ptrs.get(e.pointerId); if (!m && e.pointerType === "mouse") m = m1; if (!m) return; const [x, y] = pos(e); m.tx = x; m.ty = y; });
  const rel = (e) => { const m = ptrs.get(e.pointerId); if (m && e.pointerType !== "mouse") { m.tx = null; m.ty = null; } ptrs.delete(e.pointerId); };
  c.addEventListener("pointerup", rel); c.addEventListener("pointercancel", rel);
  c.addEventListener("pointerleave", () => { m1.tx = null; m1.ty = null; });
  stage.append(h("div", { class: "bar" }, seg([["deux", "À deux"], ["ordi", "Contre l'ordi"]], mode, (v) => { mode = v; store.set("palet-mode", v); reset(); })),
    h("div", { class: "stats" }, s1.el, s2.el), h("div", { class: "canvas-box" }, c), status);
  c.style.margin = "0 auto";
  reset();
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); };
}

/* ===== Traînées ===== */
function mountTrainees(stage) {
  const CS = 8, GW = 80, GH = 50, W = GW * CS, H = GH * CS, GOAL = 5;
  const { c, ctx } = makeCanvas(W, H);
  const s1 = stat("Rouge", 0), s2 = stat("Jaune", 0);
  const status = h("div", { class: "status" }, "Rouge : Z Q S D. Jaune : flèches. Ne touche aucune traînée ni le bord. Premier à 5 manches.");
  let grid, p1, p2, state, acc, score = [0, 0], mode = store.get("trail-mode", "deux");
  function room(x, y, cap) {
    if (x < 0 || y < 0 || x >= GW || y >= GH || grid[y * GW + x]) return -1;
    const seen = new Set([y * GW + x]), q = [[x, y]]; let n = 0;
    while (q.length && n < cap) { const [cx, cy] = q.shift(); n++; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, k = ny * GW + nx; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && !grid[k] && !seen.has(k)) { seen.add(k); q.push([nx, ny]); } } }
    return n;
  }
  function botDir(p) {
    const [dx, dy] = p.d, opts = [[dx, dy], [dy, -dx], [-dy, dx]];
    let bestD = p.d, bestS = -2;
    opts.forEach((d, i) => { const sc = room(p.x + d[0], p.y + d[1], 120) + (i === 0 ? 3 : 0) + Math.random() * 4; if (sc > bestS) { bestS = sc; bestD = d; } });
    return bestD;
  }
  const D = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  const onKey = (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const m1 = { z: "u", w: "u", s: "d", q: "l", a: "l", d: "r" }[k], m2 = { ArrowUp: "u", ArrowDown: "d", ArrowLeft: "l", ArrowRight: "r" }[k];
    if (GAME_KEYS.has(e.key)) e.preventDefault();
    if (k === " " && state !== "run") { if (state === "over") { score = [0, 0]; s1.set(0); s2.set(0); } round(); state = "run"; return; }
    const turn = (p, n) => { const d = D[n]; if (d[0] !== -p.d[0] || d[1] !== -p.d[1]) p.nd = d; };
    if (m1 && p1) turn(p1, m1); if (m2 && p2) turn(mode === "ordi" ? p1 : p2, m2);
  };
  function round() {
    grid = new Uint8Array(GW * GH);
    p1 = { x: 10, y: GH / 2, d: D.r, nd: D.r, id: 1 }; p2 = { x: GW - 11, y: GH / 2, d: D.l, nd: D.l, id: 2 };
    grid[p1.y * GW + p1.x] = 1; grid[p2.y * GW + p2.x] = 2; acc = -.6;
  }
  function tickMove() {
    const dead = [];
    if (mode === "ordi") p2.nd = botDir(p2);
    for (const p of [p1, p2]) { p.d = p.nd; p.x += p.d[0]; p.y += p.d[1]; }
    for (const p of [p1, p2]) if (p.x < 0 || p.y < 0 || p.x >= GW || p.y >= GH || grid[p.y * GW + p.x]) dead.push(p.id);
    if (p1.x === p2.x && p1.y === p2.y) { dead.push(1, 2); }
    for (const p of [p1, p2]) if (!dead.includes(p.id)) grid[p.y * GW + p.x] = p.id;
    if (dead.length) {
      const both = dead.includes(1) && dead.includes(2);
      if (!both) { const w = dead.includes(1) ? 1 : 0; score[w]++; s1.set(score[0]); s2.set(score[1]); status.textContent = (w ? "Jaune" : "Rouge") + " remporte la manche."; }
      else status.textContent = "Collision ! Manche nulle.";
      if (score[0] >= GOAL || score[1] >= GOAL) { state = "over"; status.textContent = (score[0] > score[1] ? "Rouge" : "Jaune") + " gagne la partie ! Espace pour rejouer."; }
      else { state = "pause"; setTimeout(() => { if (state === "pause") { round(); state = "run"; } }, 1100); }
    }
  }
  function step(dt) {
    if (state === "run") { acc += dt; while (acc > .055 && state === "run") { acc -= .055; tickMove(); } }
    ctx.fillStyle = tok("--board"); ctx.fillRect(0, 0, W, H);
    const c1 = tok("--coral"), c2 = tok("--sun");
    if (grid) for (let i = 0; i < grid.length; i++) if (grid[i]) { ctx.fillStyle = grid[i] === 1 ? c1 : c2; ctx.fillRect((i % GW) * CS + 1, Math.floor(i / GW) * CS + 1, CS - 2, CS - 2); }
    if (p1) { ctx.fillStyle = tok("--board-ink"); for (const p of [p1, p2]) ctx.fillRect(p.x * CS + 2, p.y * CS + 2, CS - 4, CS - 4); }
    if (state === "ready") overlay(ctx, W, H, "TRAÎNÉES", "Espace pour commencer");
    if (state === "over") overlay(ctx, W, H, score[0] > score[1] ? "ROUGE GAGNE" : "JAUNE GAGNE", "Espace pour rejouer");
  }
  document.addEventListener("keydown", onKey);
  state = "ready"; round();
  const lab = () => { s2.el.querySelector("small").textContent = mode === "ordi" ? "Ordi" : "Jaune"; };
  const trailSeg = seg([["deux", "À deux"], ["ordi", "Contre l'ordi"]], mode, (v) => { mode = v; store.set("trail-mode", v); score = [0, 0]; s1.set(0); s2.set(0); state = "ready"; round(); lab(); });
  lab();
  const tp = touchPads(c);
  const pads = () => tp.set(mode === "ordi" ? [{ name: "Rouge", col: "--coral", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }]
    : [{ name: "Rouge", col: "--coral", up: "z", down: "s", left: "q", right: "d" }, { name: "Jaune", col: "--sun", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }]);
  pads(); trailSeg.addEventListener("click", () => setTimeout(pads));
  stage.append(h("div", { class: "bar" }, trailSeg), h("div", { class: "stats" }, s1.el, s2.el), h("div", { class: "canvas-box" }, c), status, tp.el, h("p", { class: "touch-only game-help" }, "Touche le terrain pour commencer."));
  c.style.margin = "0 auto";
  const stop = rafLoop(step);
  return () => { stop(); document.removeEventListener("keydown", onKey); };
}


/* Boutons tactiles : envoient les mêmes touches que le clavier, pour jouer sur téléphone ou tablette. */
function sendKey(key, type) { document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true })); }
function touchPads(startEl) {
  const el = h("div", { class: "tpads touch-only" });
  if (startEl) startEl.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { sendKey(" ", "keydown"); sendKey(" ", "keyup"); } });
  function btn(label, key, cls, aria) {
    const b = h("button", { type: "button", class: cls, "aria-label": aria }, label);
    let held = false;
    const up = () => { if (held) { held = false; b.classList.remove("on"); sendKey(key, "keyup"); } };
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.releasePointerCapture(e.pointerId); } catch (x) { /* rien */ } held = true; b.classList.add("on"); sendKey(key, "keydown"); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(t => b.addEventListener(t, up));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    return b;
  }
  function set(players) {
    el.textContent = "";
    el.classList.toggle("many", players.length > 2);
    players.forEach(p => {
      const pad = h("div", { class: "tpad", style: "--pc: var(" + p.col + ")" });
      const dp = h("div", { class: "dpad" });
      if (p.up) dp.append(btn("▲", p.up, "up", "Haut"));
      dp.append(btn("◀", p.left, "left", "Gauche"));
      if (p.down) dp.append(btn("▼", p.down, "down", "Bas"));
      dp.append(btn("▶", p.right, "right", "Droite"));
      pad.append(h("b", {}, p.name), dp);
      if (p.fire) pad.append(btn(p.fireLabel || "Tir", p.fire, "fire", p.fireLabel || "Tirer"));
      el.append(pad);
    });
  }
  return { el, set };
}


/* Filtre de mots (pseudos, noms de jeux, messages) */
const BAD = /(^|[^a-z])(con|conne|connard|connasse|salop|salope|pute|putain|encule|batard|merde|nique|niquer|ntm|fdp|tg|ta gueule|pd|gouine|negre|bouffon|abruti|debile|cretin|chier|bite|couille|couilles|suce|sexe|porn|porno|fuck|shit|bitch|dick|cunt|nigger|nigga|whore|slut|kys|creve)([^a-z]|$)/;
const badWord = (t) => BAD.test(String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/@/g, "a").replace(/\$/g, "s"));

/* ===== Chargement de la 3D ===== */
let threeP = null;
function loadThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  if (!threeP) threeP = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
    s.onload = () => res(window.THREE); s.onerror = () => { threeP = null; rej(new Error("3D indisponible")); };
    document.head.append(s);
  });
  return threeP;
}
function make3D(stage, THREE, ratio) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const el = renderer.domElement; el.className = "play"; el.style.maxWidth = "760px"; el.style.margin = "0 auto";
  const box = h("div", { class: "canvas-box" }, el);
  function size() { const w = Math.min(760, box.clientWidth || 640); renderer.setSize(w, Math.round(w * ratio), false); el.style.width = "100%"; el.style.height = "auto"; el.style.aspectRatio = "1 / " + ratio; return w; }
  return { renderer, el, box, size };
}

/* ===== Couloir 3D ===== */
function mountCouloir(stage) {
  let dead = false, cleanup = () => {};
  const sDist = stat("Distance", 0), sBest = stat("Record", store.get("run3d-best", 0));
  const status = h("div", { class: "status" }, "Chargement de la 3D…");
  stage.append(h("div", { class: "stats" }, sDist.el, sBest.el), status);
  loadThree().then((THREE) => {
    if (dead) return;
    const v = make3D(stage, THREE, .58);
    stage.insertBefore(v.box, status);
    const scene = new THREE.Scene(), bg = new THREE.Color(tok("--board"));
    scene.background = bg; scene.fog = new THREE.Fog(bg, 18, 60);
    const cam = new THREE.PerspectiveCamera(60, 1 / .58, .1, 100); cam.position.set(0, 3.2, 6.5); cam.lookAt(0, .8, -6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223355, .85));
    const sun = new THREE.DirectionalLight(0xffffff, .7); sun.position.set(3, 8, 4); scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 200), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--board-dim")) }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = -80; scene.add(floor);
    const markGeo = new THREE.BoxGeometry(.12, .02, 1.6), markMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(tok("--board-ink")) });
    const marks = [];
    for (let i = 0; i < 30; i++) for (const x of [-1.25, 1.25]) { const m = new THREE.Mesh(markGeo, markMat); m.position.set(x, .01, -i * 4); scene.add(m); marks.push(m); }
    const player = new THREE.Mesh(new THREE.BoxGeometry(.9, .9, .9), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--sun")) }));
    player.position.set(0, .45, 0); scene.add(player);
    const lowMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--sky")) }), tallMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--coral")) });
    const lowGeo = new THREE.BoxGeometry(2, .7, .8), tallGeo = new THREE.BoxGeometry(2, 2.6, .8);
    let obs = [], lane = 0, vy = 0, speed, dist, state = "ready", nextRow;
    function reset() { obs.forEach(o => scene.remove(o.m)); obs = []; lane = 0; player.position.set(0, .45, 0); vy = 0; speed = 14; dist = 0; nextRow = -30; sDist.set(0); }
    function row(z) {
      const free = irand(3), lanes = [0, 1, 2];
      lanes.forEach(L => {
        if (L === free && Math.random() < .85) return;
        if (Math.random() < .35) return;
        const tall = L !== free && Math.random() < .5;
        const m = new THREE.Mesh(tall ? tallGeo : lowGeo, tall ? tallMat : lowMat);
        m.position.set((L - 1) * 2.5, tall ? 1.3 : .35, z); scene.add(m); obs.push({ m, tall, lane: L - 1 });
      });
    }
    reset();
    status.textContent = "Flèches gauche et droite pour changer de couloir, haut ou Espace pour sauter les blocs bleus. Les rouges, on les évite.";
    function go() { if (state === "over") reset(); state = "run"; }
    const onKey = (e) => {
      if (GAME_KEYS.has(e.key)) e.preventDefault();
      const k = e.key.toLowerCase();
      if (state !== "run") { if (["arrowleft", "arrowright", "arrowup", " ", "q", "d", "z"].includes(k)) go(); return; }
      if (k === "arrowleft" || k === "q" || k === "a") lane = Math.max(-1, lane - 1);
      if (k === "arrowright" || k === "d") lane = Math.min(1, lane + 1);
      if ((k === "arrowup" || k === " " || k === "z" || k === "w") && player.position.y <= .46) vy = 7.5;
    };
    document.addEventListener("keydown", onKey);
    let sx = null, sy = null;
    v.el.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; if (state !== "run") go(); });
    v.el.addEventListener("pointerup", (e) => {
      if (sx === null || state !== "run") return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
      if (Math.abs(dx) > 25 && Math.abs(dx) > Math.abs(dy)) lane = Math.max(-1, Math.min(1, lane + (dx > 0 ? 1 : -1)));
      else if (player.position.y <= .46) vy = 7.5;
    });
    v.el.style.touchAction = "none";
    const ro = new ResizeObserver(() => v.size()); ro.observe(v.box); v.size();
    const stop = rafLoop((dt) => {
      if (state === "run") {
        speed += dt * .35; const dz = speed * dt; dist += dz;
        sDist.set(Math.floor(dist));
        player.position.x += (lane * 2.5 - player.position.x) * Math.min(1, dt * 14);
        vy -= 22 * dt; player.position.y = Math.max(.45, player.position.y + vy * dt); if (player.position.y === .45) vy = Math.max(vy, 0);
        player.rotation.x -= dt * speed * .25;
        marks.forEach(m => { m.position.z += dz; if (m.position.z > 6) m.position.z -= 120; });
        nextRow += dz; while (nextRow > -60) { row(nextRow - 60); nextRow -= Math.max(7, 13 - speed * .2); }
        for (const o of obs) {
          o.m.position.z += dz;
          if (Math.abs(o.m.position.z) < .85 && Math.abs(o.lane * 2.5 - player.position.x) < 1.4) {
            const clear = !o.tall && player.position.y - .45 > .62;
            if (!clear) {
              state = "over"; const d = Math.floor(dist);
              if (best("run3d-best", d)) { sBest.set(d); status.textContent = "Boum ! Nouveau record : " + d + " mètres."; }
              else status.textContent = "Boum ! " + d + " mètres. Une flèche ou un toucher pour repartir.";
            }
          }
        }
        obs = obs.filter(o => { if (o.m.position.z > 8) { scene.remove(o.m); return false; } return true; });
      }
      cam.position.x += (player.position.x * .4 - cam.position.x) * .1;
      v.renderer.render(scene, cam);
    });
    cleanup = () => { stop(); ro.disconnect(); document.removeEventListener("keydown", onKey); v.renderer.dispose(); };
  }).catch(() => { status.textContent = "La 3D n'a pas pu se charger. Vérifie ta connexion puis recharge la page."; });
  return () => { dead = true; cleanup(); };
}

/* ===== Labyrinthe 3D ===== */
function mountLaby(stage) {
  let dead = false, cleanup = () => {};
  let size = store.get("maze-size", 6);
  const sTime = stat("Temps", 0), sLevel = stat("Taille", size + " × " + size), sBest = stat("Record", "–");
  const status = h("div", { class: "status" }, "Chargement de la 3D…");
  stage.append(h("div", { class: "stats" }, sTime.el, sLevel.el, sBest.el), status);
  loadThree().then((THREE) => {
    if (dead) return;
    const v = make3D(stage, THREE, .6);
    const mini = h("canvas", { class: "minimap", width: 150, height: 150, "aria-hidden": "true" });
    const wrapView = h("div", { class: "maze-wrap" }, v.box, mini);
    stage.insertBefore(wrapView, status);
    const pad = h("div", { class: "pad maze-pad" });
    [["up", "▲", "Avancer"], ["left", "⟲", "Tourner à gauche"], ["down", "▼", "Reculer"], ["right", "⟳", "Tourner à droite"]].forEach(([n, l, a]) => pad.append(h("button", { type: "button", class: n, "aria-label": a, onpointerdown: (e) => { e.preventDefault(); act(n); } }, l)));
    stage.append(pad, h("div", { class: "bar" }, seg([[6, "Petit"], [9, "Moyen"], [13, "Grand"]], size, (val) => { size = val; store.set("maze-size", val); build(); })));
    const scene = new THREE.Scene(), bg = new THREE.Color(tok("--board"));
    scene.background = bg; scene.fog = new THREE.Fog(bg, 1, 9);
    const cam = new THREE.PerspectiveCamera(70, 1 / .6, .05, 50);
    scene.add(new THREE.AmbientLight(0xffffff, .35));
    const torch = new THREE.PointLight(0xfff1d6, 1.2, 8); scene.add(torch);
    let walls = [], grid, G, px, py, dir, ang, target, t0, tick, won, seen, objs = [];
    const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    function gen(n) {
      G = 2 * n + 1; grid = Array.from({ length: G }, () => Array(G).fill(1));
      const stack = [[1, 1]]; grid[1][1] = 0;
      while (stack.length) {
        const [x, y] = stack[stack.length - 1];
        const nb = shuffle([[2, 0], [-2, 0], [0, 2], [0, -2]]).map(([dx, dy]) => [x + dx, y + dy, x + dx / 2, y + dy / 2]).filter(([nx, ny]) => nx > 0 && ny > 0 && nx < G - 1 && ny < G - 1 && grid[ny][nx]);
        if (!nb.length) { stack.pop(); continue; }
        const [nx, ny, wx, wy] = nb[0]; grid[wy][wx] = 0; grid[ny][nx] = 0; stack.push([nx, ny]);
      }
    }
    function look(x, y) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) seen.add((x + dx) + "," + (y + dy)); }
    function build() {
      objs.forEach(o => scene.remove(o)); objs = []; clearInterval(tick);
      gen(size); sLevel.set(size + " × " + size);
      const b = store.get("maze-best-" + size, null); sBest.set(b ? b + " s" : "–");
      const wallMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--violet")) });
      const geo = new THREE.BoxGeometry(1, 1.2, 1);
      const count = grid.flat().filter(Boolean).length;
      const inst = new THREE.InstancedMesh(geo, wallMat, count); let k = 0; const mtx = new THREE.Matrix4();
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (grid[y][x]) { mtx.makeTranslation(x, .6, y); inst.setMatrixAt(k++, mtx); }
      scene.add(inst); objs.push(inst);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(G, G), new THREE.MeshLambertMaterial({ color: new THREE.Color(tok("--board-dim")) }));
      floor.rotation.x = -Math.PI / 2; floor.position.set(G / 2 - .5, 0, G / 2 - .5); scene.add(floor); objs.push(floor);
      const ceil = floor.clone(); ceil.rotation.x = Math.PI / 2; ceil.position.y = 1.2; scene.add(ceil); objs.push(ceil);
      const goal = new THREE.Mesh(new THREE.OctahedronGeometry(.25), new THREE.MeshBasicMaterial({ color: new THREE.Color(tok("--sun")) }));
      goal.position.set(G - 2, .6, G - 2); goal.userData.spin = true; scene.add(goal); objs.push(goal);
      const glow = new THREE.PointLight(new THREE.Color(tok("--sun")), 1, 3); glow.position.copy(goal.position); scene.add(glow); objs.push(glow);
      px = 1; py = 1; dir = grid[2][1] ? 1 : 2; ang = -dir * Math.PI / 2; target = { x: px, y: py, a: ang };
      seen = new Set(); look(1, 1); won = false; t0 = null; sTime.set(0);
      status.textContent = "Trouve le diamant jaune. Flèches haut et bas pour avancer et reculer, gauche et droite pour tourner.";
    }
    function act(n) {
      if (won) { build(); return; }
      if (n === "left") { dir = (dir + 3) % 4; target.a += Math.PI / 2; return; }
      if (n === "right") { dir = (dir + 1) % 4; target.a -= Math.PI / 2; return; }
      const s = n === "up" ? 1 : -1, [dx, dy] = DIRS[dir], nx = px + dx * s, ny = py + dy * s;
      if (grid[ny][nx]) return;
      if (!t0) { t0 = Date.now(); tick = setInterval(() => sTime.set(Math.floor((Date.now() - t0) / 1000)), 500); }
      px = nx; py = ny; target.x = px; target.y = py; look(px, py);
      if (px === G - 2 && py === G - 2) {
        won = true; clearInterval(tick); const sec = Math.floor((Date.now() - t0) / 1000);
        if (best("maze-best-" + size, sec, true)) { sBest.set(sec + " s"); status.textContent = "Sorti en " + sec + " secondes. Nouveau record ! Une touche pour un nouveau labyrinthe."; }
        else status.textContent = "Sorti en " + sec + " secondes ! Une touche pour un nouveau labyrinthe.";
      }
    }
    const onKey = (e) => {
      const m = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", z: "up", w: "up", s: "down", q: "left", a: "left", d: "right" }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!m) return; e.preventDefault(); if (!e.repeat || m === "up" || m === "down") act(m);
    };
    document.addEventListener("keydown", onKey);
    const mctx = mini.getContext("2d");
    function drawMini() {
      const cs = 150 / G; mctx.clearRect(0, 0, 150, 150);
      mctx.fillStyle = tok("--board"); mctx.globalAlpha = .8; mctx.fillRect(0, 0, 150, 150); mctx.globalAlpha = 1;
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        if (!seen.has(x + "," + y)) continue;
        mctx.fillStyle = grid[y][x] ? tok("--violet") : tok("--board-dim"); mctx.fillRect(x * cs, y * cs, cs, cs);
      }
      mctx.fillStyle = tok("--sun"); mctx.fillRect((G - 2) * cs, (G - 2) * cs, cs, cs);
      mctx.fillStyle = tok("--coral"); mctx.beginPath(); mctx.arc((cam.position.x + .5) * cs, (cam.position.z + .5) * cs, cs * .4, 0, 7); mctx.fill();
    }
    build();
    const ro = new ResizeObserver(() => v.size()); ro.observe(v.box); v.size();
    let t = 0;
    const stop = rafLoop((dt) => {
      t += dt;
      const k = Math.min(1, dt * 10);
      cam.position.x += (target.x - cam.position.x) * k; cam.position.z += (target.y - cam.position.z) * k; cam.position.y = .6;
      ang += (target.a - ang) * k; cam.rotation.set(0, ang, 0);
      torch.position.copy(cam.position);
      objs.forEach(o => { if (o.userData.spin) { o.rotation.y = t * 2; o.position.y = .6 + Math.sin(t * 3) * .06; } });
      v.renderer.render(scene, cam); drawMini();
    });
    cleanup = () => { stop(); ro.disconnect(); clearInterval(tick); document.removeEventListener("keydown", onKey); v.renderer.dispose(); };
  }).catch(() => { status.textContent = "La 3D n'a pas pu se charger. Vérifie ta connexion puis recharge la page."; });
  return () => { dead = true; cleanup(); };
}

S.lib = { rafLoop, keyState, best, loadThree, make3D, rand, irand, shuffle, touchPads, sendKey, badWord };

/* ===== Styles propres à ce lot ===== */
const css = `
.taquin { display: grid; gap: 6px; width: min(100%, 380px); background: var(--board); padding: 8px; border-radius: 14px; }
.taquin button { aspect-ratio: 1; border: 0; border-radius: 10px; background: var(--sky); color: var(--board); font-family: var(--f-display); font-size: clamp(1rem, 6vw, 1.8rem); }
.taquin button.ok { background: var(--teal); }
.taquin button.empty { background: transparent; }
.mot { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
.mot span { width: 1.6em; height: 2em; border-bottom: 4px solid var(--ink); display: grid; place-items: center; font-family: var(--f-display); font-size: clamp(1.1rem, 5vw, 1.8rem); }
.mot span.on { color: var(--teal); } .mot span.sep { border-bottom-color: transparent; }
.hearts { display: flex; gap: 6px; } .hearts span { width: 16px; height: 16px; border-radius: 50%; background: var(--line); } .hearts span.full { background: var(--coral); }
.kb { display: grid; grid-template-columns: repeat(9, 1fr); gap: 6px; width: min(100%, 460px); }
.kb button { border: 2px solid var(--line); background: var(--bg); border-radius: 8px; padding: 8px 0; font-weight: 700; }
.kb button.hit { background: var(--teal); color: var(--board); border-color: var(--teal); }
.kb button.miss { opacity: .35; }
.calc-q { font-family: var(--f-display); font-size: clamp(2rem, 9vw, 3.4rem); text-align: center; font-variant-numeric: tabular-nums; }
.calc-in { font: inherit; font-size: 1.6rem; width: 8ch; text-align: center; padding: 8px; border: 3px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--ink); }
.calc-in.bad { border-color: var(--coral); }
.seas { display: flex; gap: 18px; flex-wrap: wrap; justify-content: center; width: 100%; }
.sea-box { display: flex; flex-direction: column; gap: 6px; align-items: center; flex: 1 1 260px; max-width: 360px; min-width: 0; }
.sea-box small { color: var(--muted); text-transform: uppercase; letter-spacing: .08em; font-size: .72rem; }
.sea { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; width: 100%; background: var(--board); padding: 6px; border-radius: 12px; }
.sea button { aspect-ratio: 1; border: 0; border-radius: 4px; background: color-mix(in srgb, var(--sky) 35%, var(--board)); padding: 0; position: relative; }
.sea button.ship { background: var(--muted); }
.sea button.miss::after { content: ""; position: absolute; inset: 38%; border-radius: 50%; background: var(--board-ink); opacity: .6; }
.sea button.hit { background: var(--coral); } .sea button.sunk { background: color-mix(in srgb, var(--coral) 50%, var(--board)); }
.sea.target button:not(:disabled):hover { outline: 2px solid var(--sun); }
.maze-wrap { position: relative; width: 100%; }
.minimap { position: absolute; top: 10px; right: 10px; width: 22%; max-width: 150px; height: auto; aspect-ratio: 1; border-radius: 8px; }
.maze-pad { grid-template-columns: repeat(3, 56px); }
`;
document.head.append(h("style", {}, css));

/* ===== Vignettes ===== */
const art = {
  grimpette(ctx, W, H, T, rr) { [["--teal", 40, 96], ["--sky", 150, 70], ["--teal", 220, 42], ["--coral", 90, 30]].forEach(([c, x, y]) => { ctx.fillStyle = T(c); rr(ctx, x, y, 56, 8, 4); }); ctx.fillStyle = T("--sun"); rr(ctx, 165, 40, 22, 22, 6); },
  ballons(ctx, W, H, T) { [["--coral", 80, 60, 18], ["--sky", 140, 46, 22], ["--sun", 200, 70, 14], ["--violet", 240, 40, 19]].forEach(([c, x, y, r]) => { ctx.fillStyle = T(c); ctx.beginPath(); ctx.ellipse(x, y, r * .86, r, 0, 0, 7); ctx.fill(); ctx.strokeStyle = T("--board-dim"); ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x + 3, y + r + 20); ctx.stroke(); }); },
  taquin(ctx, W, H, T, rr) { for (let i = 0; i < 8; i++) { const x = 105 + (i % 3) * 32, y = 12 + Math.floor(i / 3) * 32; ctx.fillStyle = T(i === 4 ? "--teal" : "--sky"); rr(ctx, x, y, 28, 28, 5); ctx.fillStyle = T("--board"); ctx.font = "15px " + T("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(i + 1), x + 14, y + 15); } },
  mot(ctx, W, H, T) { ctx.font = "28px " + T("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; "D_A_O_".split("").forEach((ch, i) => { ctx.fillStyle = T("--board-ink"); ctx.fillRect(70 + i * 28, 80, 22, 4); if (ch !== "_") { ctx.fillStyle = T("--teal"); ctx.fillText(ch, 81 + i * 28, 74); } }); },
  calcul(ctx, W, H, T) { ctx.font = "34px " + T("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = T("--board-ink"); ctx.fillText("7 × 8 =", 130, 60); ctx.fillStyle = T("--sun"); ctx.fillText("56", 230, 60); },
  navale(ctx, W, H, T, rr) { for (let x = 0; x < 8; x++) for (let y = 0; y < 4; y++) { ctx.fillStyle = T("--sky"); ctx.globalAlpha = .35; rr(ctx, 70 + x * 20, 18 + y * 22, 17, 19, 3); } ctx.globalAlpha = 1; ctx.fillStyle = T("--coral"); [[2, 1], [3, 1], [4, 1]].forEach(([x, y]) => rr(ctx, 70 + x * 20, 18 + y * 22, 17, 19, 3)); },
  chars(ctx, W, H, T, rr) { ctx.fillStyle = T("--board-dim"); rr(ctx, 140, 20, 16, 80, 3); ctx.fillStyle = T("--coral"); rr(ctx, 70, 50, 30, 22, 5); ctx.fillRect(98, 58, 16, 6); ctx.fillStyle = T("--sun"); rr(ctx, 210, 50, 30, 22, 5); ctx.fillRect(196, 58, 16, 6); ctx.fillStyle = T("--board-ink"); ctx.beginPath(); ctx.arc(125, 40, 4, 0, 7); ctx.fill(); },
  palet(ctx, W, H, T) { ctx.strokeStyle = T("--board-dim"); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(150, 0); ctx.lineTo(150, 120); ctx.stroke(); ctx.beginPath(); ctx.arc(150, 60, 26, 0, 7); ctx.stroke(); ctx.fillStyle = T("--coral"); ctx.beginPath(); ctx.arc(70, 54, 18, 0, 7); ctx.fill(); ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.arc(236, 70, 18, 0, 7); ctx.fill(); ctx.fillStyle = T("--board-ink"); ctx.beginPath(); ctx.arc(120, 66, 10, 0, 7); ctx.fill(); },
  trainees(ctx, W, H, T) { ctx.fillStyle = T("--coral"); for (let i = 0; i < 16; i++) ctx.fillRect(40 + i * 6, 40, 5, 5); for (let i = 0; i < 8; i++) ctx.fillRect(136, 40 + i * 6, 5, 5); ctx.fillStyle = T("--sun"); for (let i = 0; i < 14; i++) ctx.fillRect(260 - i * 6, 84, 5, 5); for (let i = 0; i < 6; i++) ctx.fillRect(176, 84 - i * 6, 5, 5); },
  couloir(ctx, W, H, T) { ctx.fillStyle = T("--board-dim"); ctx.beginPath(); ctx.moveTo(130, 20); ctx.lineTo(170, 20); ctx.lineTo(260, 120); ctx.lineTo(40, 120); ctx.fill(); ctx.fillStyle = T("--coral"); ctx.fillRect(160, 34, 14, 16); ctx.fillStyle = T("--sky"); ctx.fillRect(120, 56, 22, 10); ctx.fillStyle = T("--sun"); ctx.fillRect(140, 88, 24, 24); },
  laby(ctx, W, H, T) { ctx.fillStyle = T("--violet"); ctx.beginPath(); ctx.moveTo(40, 6); ctx.lineTo(120, 40); ctx.lineTo(120, 80); ctx.lineTo(40, 114); ctx.fill(); ctx.beginPath(); ctx.moveTo(260, 6); ctx.lineTo(180, 40); ctx.lineTo(180, 80); ctx.lineTo(260, 114); ctx.fill(); ctx.globalAlpha = .7; ctx.fillRect(120, 40, 60, 40); ctx.globalAlpha = 1; ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.moveTo(150, 48); ctx.lineTo(158, 60); ctx.lineTo(150, 72); ctx.lineTo(142, 60); ctx.fill(); }
};

/* ===== Catalogue du lot ===== */
[
  { id: "grimpette", title: "Grimpette", players: ["solo"], genre: "Arcade", color: "--sun", tags: ["Arcade", "Record"], drawArt: art.grimpette,
    desc: "Rebondis de plateforme en plateforme et monte le plus haut possible. Les rouges cassent, les bleues bougent.",
    help: "Flèches ou Q/D pour aller à gauche et à droite. Sur téléphone, touche la moitié gauche ou droite de l'écran. Les ressorts jaunes envoient très haut.", mount: mountGrimpette },
  { id: "ballons", title: "Pop-ballons", players: ["solo"], genre: "Adresse", color: "--pink", tags: ["Adresse", "45 secondes"], drawArt: art.ballons,
    desc: "Éclate les ballons avant qu'ils s'envolent. Les dorés valent 5 points, les gris à mèche en retirent 5.",
    help: "Clique ou touche les ballons. Ils montent de plus en plus vite.", mount: mountBallons },
  { id: "taquin", title: "Taquin", players: ["solo"], genre: "Réflexion", color: "--sky", tags: ["Réflexion", "Record"], drawArt: art.taquin,
    desc: "Fais glisser les tuiles pour remettre les nombres dans l'ordre. Trois tailles de grille.",
    help: "Clique une tuile sur la même ligne ou colonne que la case vide pour la faire glisser, ou utilise les flèches.", mount: mountTaquin },
  { id: "mot", title: "Mot mystère", players: ["solo"], genre: "Mots et calcul", color: "--teal", tags: ["Mots", "Série"], drawArt: art.mot,
    desc: "Devine le mot caché lettre par lettre avant d'avoir épuisé tes sept essais.",
    help: "Clique les lettres ou tape-les au clavier. Enchaîne les mots pour faire grimper ta série.", mount: mountMot },
  { id: "calcul", title: "Calcul éclair", players: ["solo"], genre: "Mots et calcul", color: "--sun", tags: ["Calcul", "60 secondes"], drawArt: art.calcul,
    desc: "Additions, soustractions, puis multiplications et divisions : réponds vite, ça se corse au fil des bonnes réponses.",
    help: "Tape le résultat, il est validé dès qu'il est juste. Cinq bonnes réponses d'affilée rapportent 3 secondes.", mount: mountCalcul },
  { id: "navale", title: "Bataille navale", players: ["solo"], genre: "Réflexion", color: "--sky", tags: ["Stratégie", "Contre l'ordi"], drawArt: art.navale,
    desc: "Trouve et coule les cinq bateaux de l'ordinateur avant qu'il ne coule les tiens.",
    help: "Clique une case de la grille ennemie pour tirer. Touché, tu rejoues. L'ordi vise autour de ce qu'il a touché.", mount: mountNavale },
  { id: "chars", title: "Chars à deux", players: ["deux", "solo"], genre: "Arcade", color: "--coral", tags: ["À deux ou ordi", "Clavier ou tactile"], drawArt: art.chars,
    desc: "Deux chars, des murs, des obus qui rebondissent. Le premier à toucher l'autre cinq fois gagne.",
    help: "Rouge : Z Q S D et F pour tirer. Jaune : flèches et Entrée (ou L) pour tirer. Contre l'ordi, tu es Rouge. Les obus rebondissent deux fois sur les murs.", mount: mountChars },
  { id: "palet", title: "Palet glissant", players: ["deux", "solo"], genre: "Sport", color: "--teal", tags: ["À deux", "Tactile"], drawArt: art.palet,
    desc: "Tape dans le palet et marque dans le but adverse. Se joue au doigt sur tablette, ou contre l'ordi.",
    help: "À deux : Z Q S D à gauche, flèches à droite, ou un doigt chacun sur sa moitié. Contre l'ordi : souris ou doigt.", mount: mountPalet },
  { id: "trainees", title: "Traînées", players: ["deux", "solo"], genre: "Arcade", color: "--violet", tags: ["À deux ou ordi", "Clavier ou tactile"], drawArt: art.trainees,
    desc: "Chaque joueur laisse une traînée derrière lui. Le premier qui percute un mur ou une traînée perd la manche.",
    help: "Rouge : Z Q S D. Jaune : flèches. Contre l'ordi, tu es Rouge et les deux jeux de touches marchent. Espace pour commencer. Premier à 5 manches.", mount: mountTrainees },
  { id: "couloir", title: "Couloir 3D", players: ["solo"], genre: "Arcade", dim: "3D", color: "--coral", tags: ["3D", "Course", "Record"], drawArt: art.couloir,
    desc: "Fonce dans un couloir en 3D. Saute les blocs bleus, esquive les murs rouges. Ça accélère sans arrêt.",
    help: "Flèches gauche et droite pour changer de couloir, haut ou Espace pour sauter. Sur téléphone, glisse le doigt à gauche ou à droite, tape pour sauter.", mount: mountCouloir },
  { id: "labyrinthe", title: "Labyrinthe 3D", players: ["solo"], genre: "Réflexion", dim: "3D", color: "--violet", tags: ["3D", "Exploration", "Record"], drawArt: art.laby,
    desc: "Tu es à l'intérieur d'un labyrinthe, vu à la première personne. Trouve le diamant jaune le plus vite possible.",
    help: "Flèches haut et bas pour avancer et reculer, gauche et droite pour tourner. La petite carte se dessine au fil de tes pas.", mount: mountLaby }
].forEach(S.register);
})();
