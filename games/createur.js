/* Salle des Jeux : créateur de jeux. On dessine un niveau (plateforme ou vue de dessus),
   on le teste, on l'enregistre sur l'appareil et on le partage avec un lien. */
(function () {
"use strict";
const S = window.SDJ;
if (!S || !S.lib) return;
const { h, seg, stat, store, tok, rr, makeCanvas, overlay } = S;
const { rafLoop, keyState, touchPads, badWord } = S.lib;

const GW = 20, GH = 12, CS = 32, W = GW * CS, H = GH * CS;
const TILES = {
  "#": { name: "Mur", help: "On ne peut pas le traverser." },
  "o": { name: "Pièce", help: "À ramasser. Toutes les pièces ouvrent le drapeau." },
  "^": { name: "Pic", help: "Fait perdre une vie." },
  "e": { name: "Monstre", help: "Va et vient. Fait perdre une vie." },
  "s": { name: "Ressort", help: "Fait sauter très haut (plateforme)." },
  "@": { name: "Départ", help: "Là où le héros commence. Un seul." },
  "F": { name: "Drapeau", help: "L'arrivée. Un seul." },
  ".": { name: "Gomme", help: "Efface une case." }
};
const ALLOWED = /^[.#o^es@F]+$/;
const THEMES = [["--teal", "Vert"], ["--coral", "Rouge"], ["--violet", "Violet"], ["--sky", "Bleu"]];
const SPEEDS = { lent: 3.6, normal: 5, rapide: 6.6 };

function starter() {
  const g = Array(GW * GH).fill(".");
  const put = (x, y, t) => { g[y * GW + x] = t; };
  for (let x = 0; x < GW; x++) { put(x, 0, "#"); put(x, GH - 1, "#"); }
  for (let y = 0; y < GH; y++) { put(0, y, "#"); put(GW - 1, y, "#"); }
  for (let x = 5; x < 9; x++) put(x, 8, "#");
  for (let x = 11; x < 15; x++) put(x, 6, "#");
  put(2, 10, "@"); put(17, 10, "F"); put(6, 7, "o"); put(12, 5, "o"); put(9, 10, "o"); put(10, 10, "^"); put(14, 10, "e");
  return g.join("");
}
const blank = () => ({ v: 1, t: "Mon jeu", m: "plateforme", sp: "normal", c: "--teal", g: starter() });

/* Lien de partage : le niveau est rangé dans l'adresse, rien n'est envoyé sur un serveur. */
function rle(s) { let out = "", i = 0; while (i < s.length) { let j = i; while (j < s.length && s[j] === s[i] && j - i < 99) j++; out += (j - i > 1 ? (j - i) : "") + s[i]; i = j; } return out; }
function unrle(s) { let out = "", n = ""; for (const ch of s) { if (/\d/.test(ch)) n += ch; else { out += ch.repeat(n ? +n : 1); n = ""; } } return out; }
function encode(d) {
  const json = JSON.stringify({ v: 1, t: d.t, m: d.m, sp: d.sp, c: d.c, g: rle(d.g) });
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function clean(d) {
  if (!d || typeof d !== "object") return null;
  const g = typeof d.g === "string" ? d.g : "";
  if (g.length !== GW * GH || !ALLOWED.test(g)) return null;
  let t = String(d.t || "Sans titre").slice(0, 24).replace(/[<>]/g, "");
  if (badWord && badWord(t)) t = "Sans titre";
  return { v: 1, t, m: d.m === "dessus" ? "dessus" : "plateforme", sp: SPEEDS[d.sp] ? d.sp : "normal", c: THEMES.some(x => x[0] === d.c) ? d.c : "--teal", g };
}
function decode(code) {
  try {
    const json = decodeURIComponent(escape(atob(code.replace(/-/g, "+").replace(/_/g, "/"))));
    const d = JSON.parse(json); d.g = unrle(String(d.g || ""));
    return clean(d);
  } catch (e) { return null; }
}
const shareUrl = (d) => location.href.split("#")[0] + "#partage-" + encode(d);

/* ---------- Dessin des cases ---------- */
function drawTile(ctx, t, x, y, s, theme, T, time, open) {
  const px = x * s, py = y * s;
  if (t === "#") { ctx.fillStyle = T(theme); rr(ctx, px + 1, py + 1, s - 2, s - 2, s * .18); ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(px + 3, py + 3, s - 6, s * .16); }
  else if (t === "o") { const b = Math.sin((time || 0) * 4 + x) * s * .06; ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.arc(px + s / 2, py + s / 2 + b, s * .26, 0, 7); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(px + s * .44, py + s * .34 + b, s * .08, s * .3); }
  else if (t === "^") { ctx.fillStyle = T("--coral"); for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(px + k * s / 3, py + s); ctx.lineTo(px + (k + .5) * s / 3, py + s * .35); ctx.lineTo(px + (k + 1) * s / 3, py + s); ctx.fill(); } }
  else if (t === "s") { ctx.strokeStyle = T("--teal"); ctx.lineWidth = Math.max(2, s * .09); ctx.beginPath(); for (let k = 0; k <= 4; k++) ctx.lineTo(px + (k % 2 ? s * .25 : s * .75), py + s * .45 + k * s * .12); ctx.stroke(); ctx.fillStyle = T("--teal"); ctx.fillRect(px + s * .15, py + s * .36, s * .7, s * .1); }
  else if (t === "F") { ctx.fillStyle = T("--board-ink"); ctx.fillRect(px + s * .2, py + s * .1, s * .08, s * .88); ctx.fillStyle = open === false ? T("--board-dim") : T("--teal"); ctx.beginPath(); ctx.moveTo(px + s * .28, py + s * .12); ctx.lineTo(px + s * .85, py + s * .3); ctx.lineTo(px + s * .28, py + s * .48); ctx.fill(); }
  else if (t === "@") { ctx.strokeStyle = T("--board-ink"); ctx.setLineDash([3, 3]); ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, s - 6, s - 6); ctx.setLineDash([]); drawHero(ctx, px + s / 2, py + s / 2, s, T, 1); }
  else if (t === "e") drawMonster(ctx, px + s / 2, py + s / 2, s, T, time);
}
function drawHero(ctx, cx, cy, s, T, dir) {
  ctx.fillStyle = T("--sun"); rr(ctx, cx - s * .34, cy - s * .4, s * .68, s * .8, s * .2);
  ctx.fillStyle = T("--board"); ctx.beginPath(); ctx.arc(cx + dir * s * .1, cy - s * .12, s * .07, 0, 7); ctx.arc(cx + dir * s * .24, cy - s * .12, s * .07, 0, 7); ctx.fill();
}
function drawMonster(ctx, cx, cy, s, T, time) {
  const w = Math.sin((time || 0) * 8) * s * .04;
  ctx.fillStyle = T("--violet"); ctx.beginPath(); ctx.arc(cx, cy, s * .36 + w, Math.PI, 0); ctx.lineTo(cx + s * .36, cy + s * .34); ctx.lineTo(cx - s * .36, cy + s * .34); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx - s * .12, cy - s * .04, s * .09, 0, 7); ctx.arc(cx + s * .12, cy - s * .04, s * .09, 0, 7); ctx.fill();
  ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(cx - s * .1, cy - s * .02, s * .04, 0, 7); ctx.arc(cx + s * .14, cy - s * .02, s * .04, 0, 7); ctx.fill();
}
function drawGrid(ctx, d, s, T, time, skip, open) {
  ctx.fillStyle = T("--board"); ctx.fillRect(0, 0, GW * s, GH * s);
  for (let i = 0; i < d.g.length; i++) {
    const t = d.g[i];
    if (t === "." || (skip && skip.includes(t))) continue;
    drawTile(ctx, t, i % GW, Math.floor(i / GW), s, d.c, T, time, open);
  }
}

/* ---------- Jouer un niveau ---------- */
function playLevel(stage, d, opts) {
  const { c, ctx } = makeCanvas(W, H);
  const T = tok, plat = d.m === "plateforme", speed = SPEEDS[d.sp] || 5;
  const sLives = stat("Vies", 3), sCoins = stat("Pièces", 0), sTime = stat("Temps", "0,0 s");
  const status = h("div", { class: "status", "aria-live": "polite" });
  const keys = keyState({ ArrowLeft: "l", q: "l", a: "l", ArrowRight: "r", d: "r", ArrowUp: "u", z: "u", w: "u", ArrowDown: "d", s: "d", " ": "j" });
  const solid = (x, y) => x < 0 || x >= GW || (y >= 0 && y < GH && grid[y * GW + x] === "#");
  let grid, hero, mons, coinsLeft, total, lives, state, time, inv, msgT;
  const start = d.g.indexOf("@");
  function reset() {
    grid = d.g.split("");
    total = coinsLeft = grid.filter(t => t === "o").length;
    mons = []; grid.forEach((t, i) => { if (t === "e") mons.push({ x: i % GW + .5, y: Math.floor(i / GW) + .5, dir: 1 }); });
    lives = 3; time = 0; state = "ready"; spawn();
    sLives.set(3); sCoins.set("0/" + total); sTime.set("0,0 s");
    status.textContent = plat ? "Flèches ou Q D pour bouger, Espace ou flèche du haut pour sauter." : "Flèches ou Z Q S D pour bouger.";
    if (total) status.textContent += total > 1 ? " Ramasse les " + total + " pièces, puis va au drapeau." : " Ramasse la pièce, puis va au drapeau.";
    else status.textContent += " Va jusqu'au drapeau.";
  }
  function spawn() { hero = { x: start % GW + .5, y: Math.floor(start / GW) + .5, vx: 0, vy: 0, ground: false, dir: 1 }; inv = 1; }
  const HW = .34, HH = .42;
  function collide(axis) {
    const x0 = Math.floor(hero.x - HW), x1 = Math.floor(hero.x + HW - 1e-6), y0 = Math.floor(hero.y - HH), y1 = Math.floor(hero.y + HH - 1e-6);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!solid(x, y)) continue;
      if (axis === "x") { if (hero.vx > 0) hero.x = x - HW; else if (hero.vx < 0) hero.x = x + 1 + HW; hero.vx = 0; }
      else { if (hero.vy > 0) { hero.y = y - HH; hero.ground = true; } else if (hero.vy < 0) hero.y = y + 1 + HH; hero.vy = 0; }
      return true;
    }
    return false;
  }
  function hurt() {
    if (inv > 0) return;
    lives--; sLives.set(Math.max(0, lives));
    if (lives <= 0) { state = "over"; return; }
    spawn();
  }
  function step(dt) {
    const k = keys.k;
    if (state !== "run") { if (k.j && state === "ready") { state = "run"; k.j = false; } else if (k.j && (state === "over" || state === "won")) { reset(); k.j = false; } draw(dt); return; }
    time += dt; inv = Math.max(0, inv - dt); sTime.set(time.toFixed(1).replace(".", ",") + " s");
    const ax = (k.r ? 1 : 0) - (k.l ? 1 : 0);
    if (ax) hero.dir = ax;
    if (plat) {
      hero.vx = ax * speed;
      if ((k.j || k.u) && hero.ground) { hero.vy = -11.5; hero.ground = false; }
      hero.vy = Math.min(hero.vy + 30 * dt, 18);
      hero.x += hero.vx * dt; collide("x");
      hero.ground = false; hero.y += hero.vy * dt; collide("y");
      const below = grid[Math.floor(hero.y + HH + .05) * GW + Math.floor(hero.x)];
      if (hero.ground && below === "s") { hero.vy = -17; hero.ground = false; }
      if (hero.y > GH + 1) { inv = 0; hurt(); }
    } else {
      const ay = (k.d ? 1 : 0) - (k.u ? 1 : 0), n = Math.hypot(ax, ay) || 1;
      hero.vx = ax / n * speed; hero.vy = ay / n * speed;
      hero.x += hero.vx * dt; collide("x"); hero.y += hero.vy * dt; collide("y");
    }
    mons.forEach(m => {
      m.x += m.dir * 2.2 * dt;
      const ahead = Math.floor(m.x + m.dir * .45), row = Math.floor(m.y);
      if (solid(ahead, row) || grid[row * GW + ahead] === "^") { m.dir *= -1; m.x += m.dir * 2.2 * dt; }
      if (Math.abs(m.x - hero.x) < .62 && Math.abs(m.y - hero.y) < .7) hurt();
    });
    const cx = Math.floor(hero.x), cy = Math.floor(hero.y);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
      const t = grid[y * GW + x], dx = Math.abs(x + .5 - hero.x), dy = Math.abs(y + .5 - hero.y);
      if (t === "o" && dx < .6 && dy < .65) { grid[y * GW + x] = "."; coinsLeft--; sCoins.set((total - coinsLeft) + "/" + total); }
      if (t === "^" && dx < .55 && hero.y + HH > y + .45 && hero.y - HH < y + 1) hurt();
      if (t === "F" && dx < .55 && dy < .6) {
        if (coinsLeft > 0) { if (!msgT) { msgT = 1.6; } }
        else { state = "won"; if (opts && opts.onWin) opts.onWin(time); }
      }
    }
    if (msgT) msgT = Math.max(0, msgT - dt);
    draw(dt);
  }
  let clock = 0;
  function draw(dt) {
    clock += dt || 0;
    drawGrid(ctx, { g: grid.join(""), c: d.c }, CS, T, clock, "e@", coinsLeft === 0);
    mons.forEach(m => drawMonster(ctx, m.x * CS, m.y * CS, CS, T, clock));
    if (!(inv > 0 && Math.floor(clock * 12) % 2)) drawHero(ctx, hero.x * CS, hero.y * CS, CS, T, hero.dir);
    if (msgT) { ctx.fillStyle = "rgba(10,14,30,.7)"; rr(ctx, W / 2 - 150, 10, 300, 34, 10); ctx.fillStyle = T("--board-ink"); ctx.font = "600 15px " + T("--f-body"); ctx.textAlign = "center"; ctx.fillText("Encore " + coinsLeft + " pièce" + (coinsLeft > 1 ? "s" : "") + " à ramasser !", W / 2, 32); }
    if (state === "ready") overlay(ctx, W, H, d.t.toUpperCase(), "Espace ou touche l'écran pour commencer");
    if (state === "over") overlay(ctx, W, H, "PERDU", "Espace pour recommencer");
    if (state === "won") overlay(ctx, W, H, "GAGNÉ !", "En " + time.toFixed(1).replace(".", ",") + " s. Espace pour rejouer");
  }
  reset();
  const tp = touchPads(c);
  tp.set([plat ? { name: "Héros", col: "--sun", left: "ArrowLeft", right: "ArrowRight", fire: " ", fireLabel: "Saut" } : { name: "Héros", col: "--sun", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }]);
  c.style.margin = "0 auto";
  const box = h("div", { class: "maker-play" }, h("div", { class: "stats" }, sLives.el, sCoins.el, sTime.el), h("div", { class: "canvas-box" }, c), status, tp.el);
  stage.append(box);
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); box.remove(); };
}

/* ---------- Mes créations (sur cet appareil) ---------- */
const mine = () => store.get("creations", []).map(x => ({ id: x.id, d: clean(x.d) })).filter(x => x.d);
const saveMine = (list) => store.set("creations", list);
function artFor(d) {
  return (ctx, AW, AH, T) => {
    const s = Math.min(AW / GW, AH / GH), ox = (AW - GW * s) / 2, oy = (AH - GH * s) / 2;
    ctx.save(); ctx.translate(ox, oy); drawGrid(ctx, d, s, T, 0, false, true); ctx.restore();
  };
}
function cardFor(item) {
  return { id: "ma-" + item.id, title: item.d.t, players: ["solo"], genre: "Créations", color: item.d.c, tags: ["Fait par toi", item.d.m === "plateforme" ? "Plateforme" : "Vue de dessus"],
    desc: "Un jeu que tu as créé dans le créateur de jeux.", help: "Ton jeu. Tu peux le modifier dans le créateur de jeux.", drawArt: artFor(item.d),
    mount(stage) {
      const stopPlay = playLevel(stage, item.d, {});
      const out = h("div", { class: "status", "aria-live": "polite" });
      stage.append(h("div", { class: "bar" }, h("a", { class: "btn ghost", href: "#createur-" + item.id }, "Modifier"), h("button", { class: "btn ghost", type: "button", onclick: () => copyLink(item.d, out) }, "Copier le lien de partage")), out);
      return stopPlay;
    } };
}
function syncCards() {
  const list = mine(), ids = new Set(list.map(x => "ma-" + x.id));
  for (let i = S.games.length - 1; i >= 0; i--) if (S.games[i].id.startsWith("ma-") && !ids.has(S.games[i].id)) S.games.splice(i, 1);
  list.forEach(item => {
    const old = S.games.find(g => g.id === "ma-" + item.id);
    if (old) Object.assign(old, cardFor(item)); else S.register(cardFor(item));
  });
  S.refreshHome && S.refreshHome();
}
function copyLink(d, out) {
  const url = shareUrl(d);
  const done = () => { if (out) out.textContent = "Lien copié ! Envoie-le à tes amis : ils pourront jouer à ton jeu."; };
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => { if (out) out.textContent = url; });
  else if (out) out.textContent = url;
}

/* ---------- Éditeur ---------- */
function mountEditor(stage, editId) {
  const list = mine();
  let item = list.find(x => x.id === editId) || null;
  let d = item ? Object.assign({}, item.d) : (store.get("maker-draft", null) && clean(store.get("maker-draft", null))) || blank();
  let tool = "#", painting = false, stopPlay = null;
  const { c, ctx } = makeCanvas(W, H);
  c.style.margin = "0 auto"; c.style.touchAction = "none"; c.style.cursor = "crosshair";
  const msg = h("div", { class: "status", "aria-live": "polite" });
  const T = tok;
  function draw() {
    drawGrid(ctx, d, CS, T, 0, false, true);
    ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = 1;
    for (let x = 1; x < GW; x++) { ctx.beginPath(); ctx.moveTo(x * CS + .5, 0); ctx.lineTo(x * CS + .5, H); ctx.stroke(); }
    for (let y = 1; y < GH; y++) { ctx.beginPath(); ctx.moveTo(0, y * CS + .5); ctx.lineTo(W, y * CS + .5); ctx.stroke(); }
  }
  function check() {
    const n = (t) => d.g.split("").filter(x => x === t).length;
    if (!n("@")) return "Place le départ du héros.";
    if (!n("F")) return "Place le drapeau d'arrivée.";
    return "";
  }
  function paint(e) {
    const r = c.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * GW), y = Math.floor((e.clientY - r.top) / r.height * GH);
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    const g = d.g.split(""), i = y * GW + x;
    if (g[i] === tool) return;
    if (tool === "@" || tool === "F") for (let k = 0; k < g.length; k++) if (g[k] === tool) g[k] = ".";
    g[i] = tool; d.g = g.join(""); draft(); draw();
  }
  const draft = () => { if (!item) store.set("maker-draft", d); };
  c.addEventListener("pointerdown", (e) => { e.preventDefault(); painting = true; try { c.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } paint(e); });
  c.addEventListener("pointermove", (e) => { if (painting) paint(e); });
  ["pointerup", "pointercancel"].forEach(t => c.addEventListener(t, () => { painting = false; }));

  const pal = h("div", { class: "maker-pal", role: "group", "aria-label": "Outils" });
  const toolHelp = h("small", { class: "game-help" });
  function palette() {
    pal.textContent = "";
    Object.entries(TILES).forEach(([t, info]) => {
      if (t === "s" && d.m !== "plateforme") return;
      const ic = h("canvas", { width: 56, height: 56, "aria-hidden": "true" }), ictx = ic.getContext("2d");
      ictx.fillStyle = T("--board"); ictx.fillRect(0, 0, 56, 56);
      if (t === ".") { ictx.strokeStyle = T("--board-ink"); ictx.lineWidth = 4; ictx.beginPath(); ictx.moveTo(16, 16); ictx.lineTo(40, 40); ictx.moveTo(40, 16); ictx.lineTo(16, 40); ictx.stroke(); }
      else drawTile(ictx, t, 0, 0, 56, d.c, T, 0, true);
      const b = h("button", { type: "button", "aria-pressed": String(t === tool), title: info.help }, ic, h("span", {}, info.name));
      b.addEventListener("click", () => { tool = t; toolHelp.textContent = info.name + " : " + info.help; palette(); });
      pal.append(b);
    });
    toolHelp.textContent = TILES[tool].name + " : " + TILES[tool].help;
  }
  const title = h("input", { id: "f-titre", type: "text", maxlength: "24", class: "text-in", value: d.t, "aria-label": "Nom du jeu" });
  title.addEventListener("input", () => { d.t = title.value; draft(); });
  const settings = h("div", { class: "maker-set" },
    h("label", { for: "f-titre" }, "Nom du jeu"), title,
    seg([["plateforme", "Plateforme"], ["dessus", "Vue de dessus"]], d.m, (v) => { d.m = v; if (v !== "plateforme") { d.g = d.g.replace(/s/g, "."); if (tool === "s") tool = "#"; } draft(); palette(); draw(); }),
    seg([["lent", "Lent"], ["normal", "Normal"], ["rapide", "Rapide"]], d.sp, (v) => { d.sp = v; draft(); }),
    seg(THEMES, d.c, (v) => { d.c = v; draft(); palette(); draw(); }));
  const editBox = h("div", { class: "maker-edit" });
  const testBtn = h("button", { class: "btn", type: "button" }, "Tester");
  const backBtn = h("button", { class: "btn", type: "button", hidden: "" }, "Retour à l'éditeur");
  function test() {
    const pb = check(); if (pb) { msg.textContent = pb; return; }
    const t = (d.t || "").trim(); if (badWord && badWord(t)) { msg.textContent = "Ce nom contient un mot interdit."; return; }
    msg.textContent = ""; editBox.hidden = true; testBtn.hidden = true; backBtn.hidden = false;
    stopPlay = playLevel(playBox, clean(Object.assign({}, d, { t: t || "Mon jeu" })), {});
    playBox.scrollIntoView({ block: "nearest" });
  }
  function back() { if (stopPlay) { stopPlay(); stopPlay = null; } editBox.hidden = false; testBtn.hidden = false; backBtn.hidden = true; }
  testBtn.addEventListener("click", test); backBtn.addEventListener("click", back);
  function save() {
    const pb = check(); if (pb) { msg.textContent = pb; return null; }
    const t = (d.t || "").trim() || "Mon jeu";
    if (badWord && badWord(t)) { msg.textContent = "Ce nom contient un mot interdit."; return null; }
    d.t = t; const all = mine();
    if (item) { const x = all.find(y => y.id === item.id); if (x) x.d = clean(d); else all.push(item = { id: item.id, d: clean(d) }); }
    else { if (all.length >= 30) { msg.textContent = "Tu as déjà 30 créations. Supprimes-en une d'abord."; return null; } item = { id: Date.now().toString(36), d: clean(d) }; all.push(item); store.set("maker-draft", null); }
    saveMine(all.map(x => ({ id: x.id, d: x.d }))); syncCards(); drawList();
    msg.textContent = "Enregistré ! Ton jeu est sur l'accueil, dans la catégorie Créations.";
    return item;
  }
  const playBox = h("div", {});
  const listBox = h("div", { class: "list" });
  function drawList() {
    listBox.textContent = "";
    const all = mine();
    if (!all.length) listBox.append(h("p", { class: "empty" }, "Rien pour l'instant. Dessine ton niveau, teste-le, puis enregistre-le."));
    all.forEach(x => listBox.append(h("div", { class: "row" }, h("b", {}, x.d.t), h("span", { class: "bar" },
      h("a", { class: "btn small", href: "#ma-" + x.id }, "Jouer"),
      h("a", { class: "btn ghost small", href: "#createur-" + x.id }, "Modifier"),
      h("button", { class: "btn ghost small", type: "button", onclick: (e) => {
        const b = e.currentTarget;
        if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Sûr ?"; return; }
        saveMine(mine().filter(y => y.id !== x.id).map(y => ({ id: y.id, d: y.d }))); syncCards();
        if (item && item.id === x.id) location.hash = "createur"; else drawList();
      } }, "Supprimer")))));
  }
  editBox.append(
    h("div", { class: "panel" }, h("h3", {}, "1. Règle ton jeu"), settings),
    h("div", { class: "panel" }, h("h3", {}, "2. Dessine ton niveau"), pal, toolHelp, h("div", { class: "canvas-box" }, c),
      h("small", { class: "game-help" }, "Touche ou glisse sur la grille pour poser l'objet choisi. Le héros doit ramasser toutes les pièces avant de toucher le drapeau.")));
  stage.append(editBox, playBox,
    h("div", { class: "bar" }, testBtn, backBtn,
      h("button", { class: "btn ghost", type: "button", onclick: save }, "Enregistrer"),
      h("button", { class: "btn ghost", type: "button", onclick: () => { const it = save(); if (it) copyLink(it.d, msg); } }, "Partager"),
      h("button", { class: "btn ghost", type: "button", onclick: (e) => {
        const b = e.currentTarget; if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tout effacer ?"; return; }
        b.dataset.sure = ""; b.textContent = "Nouveau"; item = null; d = blank(); store.set("maker-draft", null); title.value = d.t;
        if (location.hash !== "#createur") location.hash = "createur"; else { palette(); draw(); }
      } }, "Nouveau")),
    msg,
    h("div", { class: "panel" }, h("h3", {}, "Mes créations"), listBox,
      h("small", { class: "game-help" }, "Tes créations restent sur cet appareil. Pour les montrer, utilise « Partager » : le jeu est rangé dans le lien, il suffit de l'ouvrir.")));
  document.getElementById("game-title").textContent = item ? "Modifier « " + item.d.t + " »" : "Créateur de jeux";
  palette(); draw(); drawList();
  return () => { if (stopPlay) stopPlay(); };
}

/* Jeu reçu par un lien */
function mountShared(stage, code) {
  const d = decode(code || "");
  if (!d || d.g.indexOf("@") < 0 || d.g.indexOf("F") < 0) {
    stage.append(h("div", { class: "status" }, "Ce lien de jeu est abîmé ou incomplet."), h("a", { class: "btn", href: "#createur" }, "Créer mon propre jeu"));
    return;
  }
  document.getElementById("game-title").textContent = d.t;
  const out = h("div", { class: "status" });
  const stop = playLevel(stage, d, {});
  stage.append(h("div", { class: "bar" },
    h("button", { class: "btn ghost", type: "button", onclick: () => {
      const all = mine(); if (all.length >= 30) { out.textContent = "Tu as déjà 30 créations."; return; }
      const id = Date.now().toString(36); all.push({ id, d }); saveMine(all); syncCards(); location.hash = "createur-" + id;
    } }, "Le copier pour le modifier"),
    h("a", { class: "btn ghost", href: "#createur" }, "Créer mon propre jeu")), out,
    h("small", { class: "game-help" }, "Ce jeu a été créé par un joueur avec le créateur de jeux de la Salle des Jeux."));
  return stop;
}

window.SDJ_ROUTES = Object.assign(window.SDJ_ROUTES || {}, {
  "createur": { title: "Créateur de jeux", help: "Invente ton propre jeu : dessine le niveau, choisis les règles, teste-le et partage-le.", mount: mountEditor },
  "partage": { title: "Jeu partagé", help: "Un jeu inventé par un joueur.", mount: mountShared }
});

S.register({ id: "createur-jeux", title: "Créateur de jeux", players: ["solo"], genre: "Créations", color: "--teal", tags: ["Crée ton jeu", "Partage"],
  desc: "Dessine ton propre jeu de plateforme ou de labyrinthe, teste-le et envoie-le à tes amis.",
  help: "", drawArt: (ctx, AW, AH, T) => { artFor({ g: starter(), c: "--teal" })(ctx, AW, AH, T); ctx.fillStyle = "rgba(10,14,30,.55)"; rr(ctx, AW / 2 - 70, AH / 2 - 16, 140, 32, 10); ctx.fillStyle = T("--board-ink"); ctx.font = "16px " + T("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("CRÉE TON JEU", AW / 2, AH / 2 + 1); },
  mount() { location.replace("#createur"); return null; } });

document.head.append(h("style", {}, `
.text-in { font: inherit; padding: 10px 12px; border: 2px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--ink); min-width: 0; }
.maker-set .text-in { width: min(100%, 320px); }
.maker-pal { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
.maker-pal button { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 5px; border: 2px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--ink); font: inherit; font-size: .78rem; cursor: pointer; }
.maker-pal button canvas { width: 34px; height: 34px; border-radius: 6px; }
.maker-pal button[aria-pressed="true"] { border-color: var(--hard); background: var(--sun); color: #1A2240; box-shadow: 2px 2px 0 var(--hard); }
.maker-set { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.maker-set .seg { flex-wrap: wrap; }
.maker-edit, .maker-play { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 12px; }
`));
syncCards();
if (/^#(createur|partage)/.test(location.hash)) S.route();
})();
