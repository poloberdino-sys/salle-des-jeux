/* Salle des Jeux : créateur de jeux.
   Deux façons de créer : dessiner des niveaux (plateforme ou vue de dessus), ou programmer (mode code).
   Les créations restent sur l'appareil ; « Partager » range tout le jeu dans un lien. */
(function () {
"use strict";
const S = window.SDJ;
if (!S || !S.lib) return;
const { h, seg, stat, store, tok, rr, makeCanvas, overlay } = S;
const { rafLoop, keyState, touchPads, badWord } = S.lib;

const GW = 20, GH = 12, CS = 32, W = GW * CS, H = GH * CS, MAXLV = 10;
const TILES = {
  "#": { name: "Mur", help: "On ne peut pas le traverser." },
  "o": { name: "Pièce", help: "À ramasser. Toutes les pièces ouvrent le drapeau." },
  "^": { name: "Pic", help: "Fait perdre une vie." },
  "~": { name: "Lave", help: "Une case entière qui fait perdre une vie." },
  "e": { name: "Monstre", help: "Va et vient. Fait perdre une vie." },
  "s": { name: "Ressort", help: "Fait sauter très haut (plateforme)." },
  "k": { name: "Clé", help: "Une clé ouvre une porte." },
  "D": { name: "Porte", help: "Bloque le passage. S'ouvre avec une clé." },
  "c": { name: "Relais", help: "Point de reprise : après une vie perdue, on repart d'ici." },
  "t": { name: "Téléporteur", help: "Envoie au téléporteur suivant. Mets-en au moins deux." },
  "@": { name: "Départ", help: "Là où le héros commence. Un seul par niveau." },
  "F": { name: "Drapeau", help: "L'arrivée du niveau. Un seul par niveau." },
  ".": { name: "Gomme", help: "Efface une case." }
};
const ALLOWED = /^[.#o^~eskDct@F]+$/;
const THEMES = [["--teal", "Vert"], ["--coral", "Rouge"], ["--violet", "Violet"], ["--sky", "Bleu"]];
const SPEEDS = { lent: 3.6, normal: 5, rapide: 6.6 };
const GRAV = { lune: [16, 9], normale: [30, 11.5], forte: [44, 13.4] };
const MSPEED = { lent: 1.4, normal: 2.2, rapide: 3.2 };

function border() {
  const g = Array(GW * GH).fill(".");
  for (let x = 0; x < GW; x++) { g[x] = "#"; g[(GH - 1) * GW + x] = "#"; }
  for (let y = 0; y < GH; y++) { g[y * GW] = "#"; g[y * GW + GW - 1] = "#"; }
  return g;
}
function starter() {
  const g = border(), put = (x, y, t) => { g[y * GW + x] = t; };
  for (let x = 5; x < 9; x++) put(x, 8, "#");
  for (let x = 11; x < 15; x++) put(x, 6, "#");
  put(2, 10, "@"); put(17, 10, "F"); put(6, 7, "o"); put(12, 5, "o"); put(9, 10, "o"); put(10, 10, "^"); put(14, 10, "e");
  return g.join("");
}
function emptyLevel() { const g = border(); g[10 * GW + 2] = "@"; g[10 * GW + 17] = "F"; return g.join(""); }
const blank = () => ({ v: 2, kind: "niveaux", t: "Mon jeu", m: "plateforme", sp: "normal", c: "--teal", vies: 3, temps: 0, grav: "normale", ms: "normal", lv: [starter()] });

const CODE_EXAMPLES = {
  "Attrape les étoiles": `// Attrape les étoiles avec le panier !
let panier, etoiles, points, vies;

function debut() {
  panier = { x: 290, y: 360, l: 70, h: 18 };
  etoiles = [];
  points = 0;
  vies = 3;
}

function image(dt) {
  efface("#141a33");
  // Bouger le panier
  if (touche("gauche")) panier.x -= 400 * dt;
  if (touche("droite")) panier.x += 400 * dt;
  if (souris.appui) panier.x = souris.x - panier.l / 2;
  panier.x = Math.max(0, Math.min(largeur - panier.l, panier.x));

  // Faire tomber des étoiles
  if (hasard(0, 1) < 1.5 * dt) etoiles.push({ x: hasard(10, largeur - 20), y: -20, l: 18, h: 18, v: hasard(120, 220) });
  for (const e of etoiles) {
    e.y += e.v * dt;
    cercle(e.x + 9, e.y + 9, 9, "#ffd23f");
    if (collision(e, panier)) { e.prise = true; points++; son(880, 0.05); }
    else if (e.y > hauteur) { e.prise = true; vies--; son(160, 0.2); }
  }
  etoiles = etoiles.filter(e => !e.prise);

  rect(panier.x, panier.y, panier.l, panier.h, "#4ecdc4");
  texte("Points : " + points + "   Vies : " + vies, 12, 28, 20, "#ffffff");
  if (vies <= 0) finPartie("Perdu ! " + points + " étoiles attrapées.");
}`,
  "Balle qui rebondit": `// Une balle qui rebondit. Change les nombres pour voir ce qui se passe !
let balle;

function debut() {
  balle = { x: 100, y: 80, vx: 220, vy: 0, r: 24 };
}

function image(dt) {
  efface("#141a33");
  balle.vy += 900 * dt;          // la gravité
  balle.x += balle.vx * dt;
  balle.y += balle.vy * dt;
  if (balle.y + balle.r > hauteur) { balle.y = hauteur - balle.r; balle.vy *= -0.85; son(300, 0.03); }
  if (balle.x - balle.r < 0 || balle.x + balle.r > largeur) balle.vx *= -1;
  if (touche("espace") || souris.appui) balle.vy = -500;
  cercle(balle.x, balle.y, balle.r, "#ff6b6b");
  texte("Espace ou clic : rebond !", 12, 28, 18, "#ffffff");
}`,
  "Course d'obstacles": `// Saute par-dessus les blocs le plus longtemps possible.
let joueur, blocs, temps, vitesse;

function debut() {
  joueur = { x: 80, y: 300, l: 30, h: 40, vy: 0 };
  blocs = [];
  temps = 0;
  vitesse = 260;
}

function image(dt) {
  efface("#1b2347");
  rect(0, 340, largeur, 60, "#2d3a6b");
  temps += dt;
  vitesse += 8 * dt;

  const auSol = joueur.y >= 300;
  if ((touche("espace") || touche("haut") || souris.appui) && auSol) { joueur.vy = -560; son(520, 0.05); }
  joueur.vy += 1500 * dt;
  joueur.y = Math.min(300, joueur.y + joueur.vy * dt);

  if (blocs.length === 0 || blocs[blocs.length - 1].x < largeur - hasard(220, 420))
    blocs.push({ x: largeur, y: 310, l: 26, h: 30 });
  for (const b of blocs) {
    b.x -= vitesse * dt;
    rect(b.x, b.y, b.l, b.h, "#ff6b6b");
    if (collision(joueur, b)) finPartie("Boum ! Tu as tenu " + Math.floor(temps) + " secondes.");
  }
  blocs = blocs.filter(b => b.x > -40);

  rect(joueur.x, joueur.y, joueur.l, joueur.h, "#ffd23f");
  score(Math.floor(temps));
  texte(Math.floor(temps) + " s", 12, 30, 22, "#ffffff");
}`
};
const blankCode = () => ({ v: 2, kind: "code", t: "Mon jeu codé", code: CODE_EXAMPLES["Attrape les étoiles"] });

/* ---------- Données : vérification et lien de partage ---------- */
function rle(s) { let out = "", i = 0; while (i < s.length) { let j = i; while (j < s.length && s[j] === s[i] && j - i < 99) j++; out += (j - i > 1 ? (j - i) : "") + s[i]; i = j; } return out; }
function unrle(s) { let out = "", n = ""; for (const ch of s) { if (/\d/.test(ch)) n += ch; else { out += ch.repeat(n ? +n : 1); n = ""; } } return out; }
const pick = (v, list, d) => list.includes(v) ? v : d;
function clean(d) {
  if (!d || typeof d !== "object") return null;
  let t = String(d.t || "Sans titre").slice(0, 24).replace(/[<>]/g, "");
  if (badWord && badWord(t)) t = "Sans titre";
  if (d.kind === "code") {
    const code = typeof d.code === "string" ? d.code.slice(0, 20000) : "";
    return { v: 2, kind: "code", t, code };
  }
  const lv = (Array.isArray(d.lv) ? d.lv : [d.g]).filter(g => typeof g === "string" && g.length === GW * GH && ALLOWED.test(g)).slice(0, MAXLV);
  if (!lv.length) return null;
  return { v: 2, kind: "niveaux", t, m: d.m === "dessus" ? "dessus" : "plateforme", sp: SPEEDS[d.sp] ? d.sp : "normal", c: THEMES.some(x => x[0] === d.c) ? d.c : "--teal",
    vies: pick(+d.vies, [0, 1, 3, 5], 3), temps: pick(+d.temps, [0, 60, 120, 180], 0), grav: GRAV[d.grav] ? d.grav : "normale", ms: MSPEED[d.ms] ? d.ms : "normal", lv };
}
function encode(d) {
  const o = d.kind === "code" ? { v: 2, kind: "code", t: d.t, code: d.code } : Object.assign({}, d, { lv: d.lv.map(rle) });
  return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decode(code) {
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(code.replace(/-/g, "+").replace(/_/g, "/")))));
    if (d.kind !== "code") { if (Array.isArray(d.lv)) d.lv = d.lv.map(x => unrle(String(x))); else d.g = unrle(String(d.g || "")); }
    return clean(d);
  } catch (e) { return null; }
}
const shareUrl = (d) => location.href.split("#")[0] + "#partage-" + encode(d);
const levelProblem = (g, i) => g.indexOf("@") < 0 ? "Niveau " + (i + 1) + " : place le départ du héros." : g.indexOf("F") < 0 ? "Niveau " + (i + 1) + " : place le drapeau d'arrivée." : (g.split("t").length - 1 === 1 ? "Niveau " + (i + 1) + " : un téléporteur tout seul ne sert à rien, mets-en un deuxième." : "");
const problem = (d) => d.kind === "code" ? (/function\s+image\s*\(/.test(d.code) ? "" : "Ton code doit contenir une fonction image(dt).") : d.lv.map(levelProblem).find(Boolean) || "";

/* ---------- Dessin des cases ---------- */
function drawTile(ctx, t, x, y, s, theme, T, time, open, on) {
  const px = x * s, py = y * s;
  if (t === "#") { ctx.fillStyle = T(theme); rr(ctx, px + 1, py + 1, s - 2, s - 2, s * .18); ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(px + 3, py + 3, s - 6, s * .16); }
  else if (t === "o") { const b = Math.sin((time || 0) * 4 + x) * s * .06; ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.arc(px + s / 2, py + s / 2 + b, s * .26, 0, 7); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(px + s * .44, py + s * .34 + b, s * .08, s * .3); }
  else if (t === "^") { ctx.fillStyle = T("--coral"); for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(px + k * s / 3, py + s); ctx.lineTo(px + (k + .5) * s / 3, py + s * .35); ctx.lineTo(px + (k + 1) * s / 3, py + s); ctx.fill(); } }
  else if (t === "~") { ctx.fillStyle = "#e8590c"; ctx.fillRect(px, py + s * .2, s, s * .8); ctx.fillStyle = "#ffa94d"; for (let k = 0; k < 3; k++) { const wv = Math.sin((time || 0) * 3 + k * 2 + x) * s * .06; ctx.beginPath(); ctx.arc(px + (k + .5) * s / 3, py + s * .25 + wv, s * .14, 0, 7); ctx.fill(); } }
  else if (t === "s") { ctx.strokeStyle = T("--teal"); ctx.lineWidth = Math.max(2, s * .09); ctx.beginPath(); for (let k = 0; k <= 4; k++) ctx.lineTo(px + (k % 2 ? s * .25 : s * .75), py + s * .45 + k * s * .12); ctx.stroke(); ctx.fillStyle = T("--teal"); ctx.fillRect(px + s * .15, py + s * .36, s * .7, s * .1); }
  else if (t === "F") { ctx.fillStyle = T("--board-ink"); ctx.fillRect(px + s * .2, py + s * .1, s * .08, s * .88); ctx.fillStyle = open === false ? T("--board-dim") : T("--teal"); ctx.beginPath(); ctx.moveTo(px + s * .28, py + s * .12); ctx.lineTo(px + s * .85, py + s * .3); ctx.lineTo(px + s * .28, py + s * .48); ctx.fill(); }
  else if (t === "k") { ctx.strokeStyle = T("--sun"); ctx.fillStyle = T("--sun"); ctx.lineWidth = Math.max(2, s * .1); ctx.beginPath(); ctx.arc(px + s * .35, py + s * .5, s * .16, 0, 7); ctx.stroke(); ctx.fillRect(px + s * .48, py + s * .46, s * .36, s * .09); ctx.fillRect(px + s * .72, py + s * .5, s * .08, s * .16); }
  else if (t === "D") { ctx.fillStyle = "#9c6b3c"; rr(ctx, px + 2, py + 1, s - 4, s - 2, s * .12); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(px + s * .48, py + 3, s * .04, s - 6); ctx.fillStyle = T("--sun"); ctx.beginPath(); ctx.arc(px + s * .7, py + s * .55, s * .07, 0, 7); ctx.fill(); }
  else if (t === "c") { ctx.fillStyle = T("--board-ink"); ctx.fillRect(px + s * .3, py + s * .2, s * .06, s * .78); ctx.fillStyle = on ? T("--teal") : T("--violet"); ctx.beginPath(); ctx.moveTo(px + s * .36, py + s * .2); ctx.lineTo(px + s * .78, py + s * .32); ctx.lineTo(px + s * .36, py + s * .44); ctx.fill(); }
  else if (t === "t") { const r = s * (.3 + Math.sin((time || 0) * 5) * .04); ctx.strokeStyle = T("--sky"); ctx.lineWidth = Math.max(2, s * .08); ctx.beginPath(); ctx.arc(px + s / 2, py + s / 2, r, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(px + s / 2, py + s / 2, r * .5, 0, 7); ctx.stroke(); }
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
function drawGrid(ctx, g, theme, s, T, time, skip, open, cp) {
  ctx.fillStyle = T("--board"); ctx.fillRect(0, 0, GW * s, GH * s);
  for (let i = 0; i < g.length; i++) {
    const t = g[i];
    if (t === "." || (skip && skip.includes(t))) continue;
    drawTile(ctx, t, i % GW, Math.floor(i / GW), s, theme, T, time, open, cp === i);
  }
}

/* ---------- Jouer un jeu à niveaux ---------- */
function playLevels(stage, d) {
  const { c, ctx } = makeCanvas(W, H);
  const T = tok, plat = d.m === "plateforme", speed = SPEEDS[d.sp] || 5, [G, JV] = GRAV[d.grav] || GRAV.normale, MS = MSPEED[d.ms] || 2.2;
  const infinite = !d.vies;
  const sLv = stat("Niveau", "1/" + d.lv.length), sLives = stat("Vies", infinite ? "∞" : d.vies), sCoins = stat("Pièces", 0), sKeys = stat("Clés", 0), sTime = stat("Temps", "0 s");
  const status = h("div", { class: "status", "aria-live": "polite" });
  const keys = keyState({ ArrowLeft: "l", q: "l", a: "l", ArrowRight: "r", d: "r", ArrowUp: "u", z: "u", w: "u", ArrowDown: "d", s: "d", " ": "j" });
  let L, grid, hero, mons, coinsLeft, total, lives, state, time, inv, msg = "", msgT = 0, keysHeld, respawn, tpCool, clock = 0;
  const solid = (x, y) => x < 0 || x >= GW || (y >= 0 && y < GH && (grid[y * GW + x] === "#" || grid[y * GW + x] === "D"));
  function loadLevel(n) {
    L = n; grid = d.lv[n].split("");
    total = coinsLeft = grid.filter(t => t === "o").length; keysHeld = 0;
    mons = []; grid.forEach((t, i) => { if (t === "e") mons.push({ x: i % GW + .5, y: Math.floor(i / GW) + .5, dir: 1 }); });
    respawn = grid.indexOf("@"); tpCool = 0;
    sLv.set((n + 1) + "/" + d.lv.length); sCoins.set("0/" + total); sKeys.set(0);
    spawn();
  }
  function reset() {
    lives = d.vies; time = 0; state = "ready"; sLives.set(infinite ? "∞" : lives); sTime.set("0 s");
    loadLevel(0);
    status.textContent = (plat ? "Flèches ou Q D pour bouger, Espace ou flèche du haut pour sauter." : "Flèches ou Z Q S D pour bouger.") + " Ramasse toutes les pièces, puis va au drapeau." + (d.temps ? " Tu as " + d.temps + " secondes." : "");
  }
  function spawn() { hero = { x: respawn % GW + .5, y: Math.floor(respawn / GW) + .5, vx: 0, vy: 0, ground: false, dir: 1 }; inv = 1; }
  const HW = .34, HH = .42;
  function collide(axis) {
    const x0 = Math.floor(hero.x - HW), x1 = Math.floor(hero.x + HW - 1e-6), y0 = Math.floor(hero.y - HH), y1 = Math.floor(hero.y + HH - 1e-6);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!solid(x, y)) continue;
      if (grid[y * GW + x] === "D" && keysHeld > 0) { grid[y * GW + x] = "."; keysHeld--; sKeys.set(keysHeld); flash("Porte ouverte !"); continue; }
      if (axis === "x") { if (hero.vx > 0) hero.x = x - HW; else if (hero.vx < 0) hero.x = x + 1 + HW; hero.vx = 0; }
      else { if (hero.vy > 0) { hero.y = y - HH; hero.ground = true; } else if (hero.vy < 0) hero.y = y + 1 + HH; hero.vy = 0; }
      return true;
    }
    return false;
  }
  const flash = (m) => { msg = m; msgT = 1.6; };
  function hurt() {
    if (inv > 0) return;
    if (!infinite) { lives--; sLives.set(Math.max(0, lives)); if (lives <= 0) { state = "over"; return; } }
    spawn();
  }
  function step(dt) {
    clock += dt;
    const k = keys.k;
    if (state !== "run") {
      if (k.j && state === "ready") { state = "run"; k.j = false; }
      else if (k.j && (state === "over" || state === "won" || state === "late")) { reset(); k.j = false; }
      draw(); return;
    }
    time += dt; inv = Math.max(0, inv - dt); tpCool = Math.max(0, tpCool - dt);
    if (d.temps) { const left = Math.max(0, d.temps - time); sTime.set(Math.ceil(left) + " s"); if (left <= 0) { state = "late"; draw(); return; } }
    else sTime.set(Math.floor(time) + " s");
    const ax = (k.r ? 1 : 0) - (k.l ? 1 : 0);
    if (ax) hero.dir = ax;
    if (plat) {
      hero.vx = ax * speed;
      if ((k.j || k.u) && hero.ground) { hero.vy = -JV; hero.ground = false; }
      hero.vy = Math.min(hero.vy + G * dt, 18);
      hero.x += hero.vx * dt; collide("x");
      hero.ground = false; hero.y += hero.vy * dt; collide("y");
      const below = grid[Math.floor(hero.y + HH + .05) * GW + Math.floor(hero.x)];
      if (hero.ground && below === "s") { hero.vy = -JV * 1.5; hero.ground = false; }
      if (hero.y > GH + 1) { inv = 0; hurt(); }
    } else {
      const ay = (k.d ? 1 : 0) - (k.u ? 1 : 0), n = Math.hypot(ax, ay) || 1;
      hero.vx = ax / n * speed; hero.vy = ay / n * speed;
      hero.x += hero.vx * dt; collide("x"); hero.y += hero.vy * dt; collide("y");
    }
    mons.forEach(m => {
      m.x += m.dir * MS * dt;
      const ahead = Math.floor(m.x + m.dir * .45), row = Math.floor(m.y), at = grid[row * GW + ahead];
      if (solid(ahead, row) || at === "^" || at === "~") { m.dir *= -1; m.x += m.dir * MS * dt; }
      if (Math.abs(m.x - hero.x) < .62 && Math.abs(m.y - hero.y) < .7) hurt();
    });
    const cx = Math.floor(hero.x), cy = Math.floor(hero.y);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || y < 0 || x >= GW || y >= GH || state !== "run") continue;
      const i = y * GW + x, t = grid[i], dx = Math.abs(x + .5 - hero.x), dy = Math.abs(y + .5 - hero.y);
      if (t === "o" && dx < .6 && dy < .65) { grid[i] = "."; coinsLeft--; sCoins.set((total - coinsLeft) + "/" + total); }
      else if (t === "k" && dx < .6 && dy < .65) { grid[i] = "."; keysHeld++; sKeys.set(keysHeld); flash("Clé ramassée !"); }
      else if (t === "^" && dx < .55 && hero.y + HH > y + .45 && hero.y - HH < y + 1) hurt();
      else if (t === "~" && dx < .7 && hero.y + HH > y + .25 && hero.y - HH < y + 1) hurt();
      else if (t === "c" && dx < .55 && dy < .6 && respawn !== i) { respawn = i; flash("Point de reprise !"); }
      else if (t === "t" && dx < .4 && dy < .45 && !tpCool) {
        const all = []; grid.forEach((v, j) => { if (v === "t") all.push(j); });
        if (all.length > 1) { const to = all[(all.indexOf(i) + 1) % all.length]; hero.x = to % GW + .5; hero.y = Math.floor(to / GW) + .5; hero.vy = 0; tpCool = .9; }
      }
      else if (t === "F" && dx < .55 && dy < .6) {
        if (coinsLeft > 0) { if (!msgT) flash("Encore " + coinsLeft + " pièce" + (coinsLeft > 1 ? "s" : "") + " à ramasser !"); }
        else if (L + 1 < d.lv.length) { loadLevel(L + 1); flash("Niveau " + (L + 1) + " !"); return draw(); }
        else state = "won";
      }
    }
    if (msgT) msgT = Math.max(0, msgT - dt);
    draw();
  }
  function draw() {
    drawGrid(ctx, grid, d.c, CS, T, clock, "e@", coinsLeft === 0, respawn);
    mons.forEach(m => drawMonster(ctx, m.x * CS, m.y * CS, CS, T, clock));
    if (!(inv > 0 && Math.floor(clock * 12) % 2)) drawHero(ctx, hero.x * CS, hero.y * CS, CS, T, hero.dir);
    if (msgT) { ctx.fillStyle = "rgba(10,14,30,.7)"; rr(ctx, W / 2 - 150, 10, 300, 34, 10); ctx.fillStyle = T("--board-ink"); ctx.font = "600 15px " + T("--f-body"); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillText(msg, W / 2, 32); }
    if (state === "ready") overlay(ctx, W, H, d.t.toUpperCase(), "Espace ou touche l'écran pour commencer");
    if (state === "over") overlay(ctx, W, H, "PERDU", "Espace pour recommencer");
    if (state === "late") overlay(ctx, W, H, "TEMPS ÉCOULÉ", "Espace pour recommencer");
    if (state === "won") overlay(ctx, W, H, "GAGNÉ !", "En " + Math.floor(time) + " s. Espace pour rejouer");
  }
  reset();
  const tp = touchPads(c);
  tp.set([plat ? { name: "Héros", col: "--sun", left: "ArrowLeft", right: "ArrowRight", fire: " ", fireLabel: "Saut" } : { name: "Héros", col: "--sun", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }]);
  c.style.margin = "0 auto";
  const stats = h("div", { class: "stats" }, sLv.el, sLives.el, sCoins.el, sTime.el);
  if (d.lv.some(g => g.includes("k"))) stats.insertBefore(sKeys.el, sTime.el);
  if (d.lv.length < 2) sLv.el.remove();
  const box = h("div", { class: "maker-play" }, stats, h("div", { class: "canvas-box" }, c), status, tp.el);
  stage.append(box);
  const stop = rafLoop(step);
  return () => { stop(); keys.off(); box.remove(); };
}

/* ---------- Jouer un jeu codé (dans un cadre isolé : il ne peut rien toucher d'autre) ---------- */
const RUNTIME = `
var largeur = 640, hauteur = 400, __c = document.getElementById("c"), __x = __c.getContext("2d"), __k = {}, __mort = false, __fin = null, __a = null;
var souris = { x: 0, y: 0, appui: false };
var __KM = { ArrowLeft: "gauche", ArrowRight: "droite", ArrowUp: "haut", ArrowDown: "bas", " ": "espace", Enter: "entree" };
addEventListener("keydown", function (e) { var k = __KM[e.key] || e.key.toLowerCase(); __k[k] = true; if (__KM[e.key]) e.preventDefault(); if (__fin && (k === "espace" || k === "entree")) __recommence(); });
addEventListener("keyup", function (e) { __k[__KM[e.key] || e.key.toLowerCase()] = false; });
document.querySelectorAll("#pad button").forEach(function (b) {
  b.addEventListener("pointerdown", function (e) { e.preventDefault(); __k[b.dataset.k] = true; if (__fin) __recommence(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { b.addEventListener(t, function () { __k[b.dataset.k] = false; }); });
});
function __pos(e) { var r = __c.getBoundingClientRect(); souris.x = (e.clientX - r.left) / r.width * largeur; souris.y = (e.clientY - r.top) / r.height * hauteur; }
__c.addEventListener("pointerdown", function (e) { __pos(e); souris.appui = true; if (__fin) __recommence(); });
__c.addEventListener("pointermove", __pos);
addEventListener("pointerup", function () { souris.appui = false; });
function touche(k) { return !!__k[String(k).toLowerCase()]; }
function efface(c) { __x.fillStyle = c || "#141a33"; __x.fillRect(0, 0, largeur, hauteur); }
function rect(x, y, l, h, c) { __x.fillStyle = c || "#ffffff"; __x.fillRect(x, y, l, h); }
function cercle(x, y, r, c) { __x.fillStyle = c || "#ffffff"; __x.beginPath(); __x.arc(x, y, Math.max(0, r), 0, 7); __x.fill(); }
function ligne(x1, y1, x2, y2, c, ep) { __x.strokeStyle = c || "#ffffff"; __x.lineWidth = ep || 2; __x.beginPath(); __x.moveTo(x1, y1); __x.lineTo(x2, y2); __x.stroke(); }
function texte(t, x, y, taille, c, align) { __x.fillStyle = c || "#ffffff"; __x.font = "600 " + (taille || 20) + "px system-ui, sans-serif"; __x.textAlign = align || "left"; __x.fillText(String(t), x, y); }
function hasard(a, b) { return a + Math.random() * (b - a); }
function entier(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
function collision(a, b) { return a.x < b.x + b.l && a.x + a.l > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function son(f, d) { try { __a = __a || new (window.AudioContext || window.webkitAudioContext)(); var o = __a.createOscillator(), g = __a.createGain(); o.frequency.value = f || 440; g.gain.value = .08; o.connect(g); g.connect(__a.destination); o.start(); o.stop(__a.currentTime + (d || .1)); } catch (e) {} }
function score(n) { parent.postMessage({ sdj: "score", n: Number(n) || 0 }, "*"); }
function finPartie(m) { if (!__fin) __fin = String(m || "Fin de la partie"); }
function __erreur(e) {
  if (__mort) return; __mort = true;
  var m = (e && e.message) || String(e), s = (e && e.stack) || "", l = /srcdoc:(\\d+)/.exec(s);
  parent.postMessage({ sdj: "erreur", msg: m, ligne: l ? Number(l[1]) - __DEB : null }, "*");
  __x.fillStyle = "rgba(200,40,40,.85)"; __x.fillRect(0, hauteur - 60, largeur, 60); __x.fillStyle = "#fff"; __x.font = "600 16px system-ui"; __x.textAlign = "left"; __x.fillText("Erreur : " + m.slice(0, 70), 12, hauteur - 26);
}
window.onerror = function (msg, src, ligne) { __erreur({ message: msg, stack: "srcdoc:" + ligne }); return true; };
function __recommence() { __fin = null; souris.appui = false; try { if (__debut) __debut(); } catch (e) { __erreur(e); } }
var __debut = null, __image = null, __t = 0;
function __boucle(t) {
  if (__mort) return;
  var dt = Math.min(.05, (t - (__t || t)) / 1000); __t = t;
  if (!__fin) { try { __image(dt); } catch (e) { __erreur(e); return; } }
  else { __x.fillStyle = "rgba(10,14,30,.7)"; __x.fillRect(0, 0, largeur, hauteur); __x.fillStyle = "#fff"; __x.textAlign = "center"; __x.font = "600 24px system-ui"; __x.fillText(__fin, largeur / 2, hauteur / 2); __x.font = "500 16px system-ui"; __x.fillText("Espace ou toucher pour rejouer", largeur / 2, hauteur / 2 + 32); }
  requestAnimationFrame(__boucle);
}
function __demarre() {
  if (__mort) return;
  if (!__image) { __erreur({ message: "Il manque la fonction image(dt)." }); return; }
  try { if (__debut) __debut(); } catch (e) { __erreur(e); return; }
  requestAnimationFrame(__boucle);
}`;
function runtimeHtml(code) {
  const safe = String(code).replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
  const head = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#141a33;overflow:hidden;touch-action:none}canvas{display:block;margin:0 auto;max-width:100%;max-height:100%;}#pad{position:fixed;bottom:6px;left:0;right:0;display:none;justify-content:space-between;padding:0 8px;pointer-events:none}#pad div{display:flex;gap:5px;pointer-events:auto}#pad button{width:50px;height:50px;border-radius:12px;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.12);color:#fff;font-size:20px;touch-action:none}@media (pointer:coarse){#pad{display:flex}}</style></head><body><canvas id="c" width="640" height="400"></canvas><div id="pad"><div><button data-k="gauche">◀</button><button data-k="haut">▲</button><button data-k="bas">▼</button><button data-k="droite">▶</button></div><div><button data-k="espace">●</button></div></div><script>' + RUNTIME + '\n</script><script>try { (function () { "use strict";\n';
  const deb = head.split("\n").length - 1;
  return head.replace("var largeur = 640", "var __DEB = " + deb + ", largeur = 640") + safe + '\n;__debut = typeof debut === "function" ? debut : null; __image = typeof image === "function" ? image : null; })(); } catch (e) { __erreur(e); }\n__demarre();\n</script></body></html>';
}
function playCode(stage, d, onEvent) {
  const frame = h("iframe", { class: "code-frame", sandbox: "allow-scripts", title: d.t, srcdoc: runtimeHtml(d.code) });
  const onMsg = (e) => { if (e.source === frame.contentWindow && e.data && e.data.sdj && onEvent) onEvent(e.data); };
  addEventListener("message", onMsg);
  const box = h("div", { class: "maker-play" }, h("div", { class: "code-frame-box" }, frame), h("small", { class: "game-help" }, "Clique dans le jeu pour utiliser le clavier. Sur téléphone, des boutons apparaissent en bas."));
  stage.append(box);
  frame.addEventListener("load", () => { try { frame.focus(); } catch (e) { /* rien */ } });
  return () => { removeEventListener("message", onMsg); box.remove(); };
}
const play = (stage, d, onEvent) => d.kind === "code" ? playCode(stage, d, onEvent) : playLevels(stage, d);

/* ---------- Mes créations (sur cet appareil) ---------- */
const mine = () => store.get("creations", []).map(x => ({ id: x.id, d: clean(x.d) })).filter(x => x.d);
const saveMine = (list) => store.set("creations", list.map(x => ({ id: x.id, d: x.d })));
function artFor(d) {
  return (ctx, AW, AH, T) => {
    if (d.kind === "code") {
      ctx.fillStyle = T("--board"); ctx.fillRect(0, 0, AW, AH); ctx.font = "13px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      String(d.code).split("\n").filter(l => l.trim()).slice(0, 7).forEach((l, i) => { ctx.fillStyle = i % 3 ? T("--board-ink") : T("--teal"); ctx.globalAlpha = .8; ctx.fillText(l.slice(0, 40), 14, 22 + i * 15); });
      ctx.globalAlpha = 1; return;
    }
    const s = Math.min(AW / GW, AH / GH), ox = (AW - GW * s) / 2, oy = (AH - GH * s) / 2;
    ctx.save(); ctx.translate(ox, oy); drawGrid(ctx, d.lv[0], d.c, s, T, 0, "", true); ctx.restore();
  };
}
function cardFor(item) {
  const code = item.d.kind === "code";
  return { id: "ma-" + item.id, title: item.d.t, players: ["solo"], genre: "Créations", color: code ? "--violet" : item.d.c,
    tags: ["Fait par toi", code ? "Codé" : (item.d.m === "plateforme" ? "Plateforme" : "Vue de dessus")],
    desc: code ? "Un jeu que tu as programmé dans le mode code." : "Un jeu que tu as dessiné : " + item.d.lv.length + " niveau" + (item.d.lv.length > 1 ? "x" : "") + ".",
    help: "Ton jeu. Tu peux le modifier dans le créateur de jeux.", drawArt: artFor(item.d),
    mount(stage) {
      const stopPlay = play(stage, item.d);
      const out = h("div", { class: "status", "aria-live": "polite" });
      stage.append(h("div", { class: "bar" }, h("a", { class: "btn ghost", href: "#createur-" + item.id }, "Modifier"), h("button", { class: "btn ghost", type: "button", onclick: () => copyLink(item.d, out) }, "Copier le lien de partage")), out);
      return stopPlay;
    } };
}
function syncCards() {
  const list = mine(), ids = new Set(list.map(x => "ma-" + x.id));
  for (let i = S.games.length - 1; i >= 0; i--) if (S.games[i].id.startsWith("ma-") && !ids.has(S.games[i].id)) S.games.splice(i, 1);
  list.forEach(item => { const old = S.games.find(g => g.id === "ma-" + item.id); if (old) Object.assign(old, cardFor(item)); else S.register(cardFor(item)); });
  S.refreshHome && S.refreshHome();
}
function copyLink(d, out) {
  const url = shareUrl(d);
  const done = () => { if (out) out.textContent = "Lien copié ! Envoie-le à tes amis : ils pourront jouer à ton jeu."; };
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => { if (out) out.textContent = url; });
  else if (out) out.textContent = url;
}

/* ---------- Éditeur ---------- */
const DOC = [
  ["Les deux fonctions à écrire", [
    ["function debut() { … }", "Appelée une fois au début, et à chaque nouvelle partie. Mets-y tes variables de départ."],
    ["function image(dt) { … }", "Appelée environ 60 fois par seconde. dt est le temps écoulé depuis la dernière image, en secondes : multiplie tes vitesses par dt."]]],
  ["Dessiner", [
    ["efface(couleur)", "Remplit tout l'écran. Exemple : efface(\"#141a33\")."],
    ["rect(x, y, largeur, hauteur, couleur)", "Un rectangle. (0, 0) est en haut à gauche."],
    ["cercle(x, y, rayon, couleur)", "Un disque centré en (x, y)."],
    ["ligne(x1, y1, x2, y2, couleur, épaisseur)", "Un trait."],
    ["texte(\"Bonjour\", x, y, taille, couleur, alignement)", "Écrit du texte. alignement : \"left\", \"center\" ou \"right\"."],
    ["largeur, hauteur", "La taille de l'écran : 640 × 400."]]],
  ["Clavier, souris et doigt", [
    ["touche(\"gauche\")", "Vrai si la touche est enfoncée. Noms : \"gauche\", \"droite\", \"haut\", \"bas\", \"espace\", \"entree\", ou une lettre comme \"a\"."],
    ["souris.x, souris.y", "La position de la souris ou du doigt."],
    ["souris.appui", "Vrai pendant qu'on clique ou qu'on touche l'écran."]]],
  ["Outils", [
    ["hasard(min, max)", "Un nombre au hasard entre min et max (avec virgule)."],
    ["entier(min, max)", "Un nombre entier au hasard, min et max compris."],
    ["collision(a, b)", "Vrai si deux rectangles se touchent. Chacun doit avoir x, y, l (largeur) et h (hauteur)."],
    ["distance(a, b)", "La distance entre deux objets qui ont x et y."],
    ["son(fréquence, durée)", "Joue un petit bip. Exemple : son(880, 0.1)."],
    ["score(n)", "Affiche ton score sous le jeu."],
    ["finPartie(\"message\")", "Arrête la partie et affiche le message. Espace ou toucher l'écran relance debut()."]]],
  ["Astuces", [
    ["let x = 10;", "Crée une variable. Mets-les en haut du code pour les garder d'une image à l'autre."],
    ["if (…) { … }", "Fait quelque chose seulement si la condition est vraie."],
    ["for (const e of liste) { … }", "Répète pour chaque élément d'une liste."],
    ["Erreur rouge en bas", "Le message et le numéro de ligne s'affichent sous l'éditeur. Corrige, puis relance."]]]
];
function mountEditor(stage, editId) {
  const list = mine();
  let item = list.find(x => x.id === editId) || null;
  let d = item ? JSON.parse(JSON.stringify(item.d)) : (clean(store.get("maker-draft", null)) || blank());
  let stopPlay = null, cur = 0, tool = "#", brush = "pinceau", painting = false, rectStart = null, undo = [];
  const msg = h("div", { class: "status", "aria-live": "polite" });
  const T = tok;
  const draft = () => { if (!item) store.set("maker-draft", d); };
  document.getElementById("game-title").textContent = item ? "Modifier « " + item.d.t + " »" : "Créateur de jeux";

  /* Choix du genre de création */
  const kindBar = h("div", { class: "bar" }, seg([["niveaux", "Dessiner des niveaux"], ["code", "Programmer (mode code)"]], d.kind, (v) => {
    if (v === d.kind) return;
    const keepT = d.t; d = v === "code" ? blankCode() : blank(); d.t = keepT; cur = 0; undo = []; draft(); build();
  }));
  const title = h("input", { id: "f-titre", type: "text", maxlength: "24", class: "text-in", "aria-label": "Nom du jeu" });
  title.addEventListener("input", () => { d.t = title.value; draft(); });
  const work = h("div", { class: "maker-edit" }), playBox = h("div", {});

  /* --- Niveaux --- */
  const { c, ctx } = makeCanvas(W, H);
  c.style.margin = "0 auto"; c.style.touchAction = "none"; c.style.cursor = "crosshair";
  const tabs = h("div", { class: "maker-tabs" }), pal = h("div", { class: "maker-pal", role: "group", "aria-label": "Objets" }), toolHelp = h("small", { class: "game-help" });
  function drawEd() {
    const g = d.lv[cur].split("");
    if (rectStart && rectStart.to !== undefined) rectCells(rectStart.from, rectStart.to).forEach(i => { g[i] = tool; });
    drawGrid(ctx, g, d.c, CS, T, 0, "", true);
    ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = 1;
    for (let x = 1; x < GW; x++) { ctx.beginPath(); ctx.moveTo(x * CS + .5, 0); ctx.lineTo(x * CS + .5, H); ctx.stroke(); }
    for (let y = 1; y < GH; y++) { ctx.beginPath(); ctx.moveTo(0, y * CS + .5); ctx.lineTo(W, y * CS + .5); ctx.stroke(); }
  }
  function rectCells(a, b) { const x0 = Math.min(a % GW, b % GW), x1 = Math.max(a % GW, b % GW), y0 = Math.min(Math.floor(a / GW), Math.floor(b / GW)), y1 = Math.max(Math.floor(a / GW), Math.floor(b / GW)), out = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * GW + x); return out; }
  const remember = () => { undo.push({ cur, g: d.lv[cur] }); if (undo.length > 60) undo.shift(); };
  function setCells(cells) {
    const g = d.lv[cur].split("");
    if (tool === "@" || tool === "F") { for (let k = 0; k < g.length; k++) if (g[k] === tool) g[k] = "."; cells = cells.slice(-1); }
    cells.forEach(i => { g[i] = tool; }); d.lv[cur] = g.join(""); draft();
  }
  function cellAt(e) { const r = c.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * GW), y = Math.floor((e.clientY - r.top) / r.height * GH); return x < 0 || y < 0 || x >= GW || y >= GH ? -1 : y * GW + x; }
  c.addEventListener("pointerdown", (e) => {
    e.preventDefault(); const i = cellAt(e); if (i < 0) return;
    try { c.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
    remember(); painting = true;
    if (brush === "rectangle" && tool !== "@" && tool !== "F") rectStart = { from: i, to: i };
    else { rectStart = null; setCells([i]); }
    drawEd();
  });
  c.addEventListener("pointermove", (e) => {
    if (!painting) return; const i = cellAt(e); if (i < 0) return;
    if (rectStart) rectStart.to = i; else if (d.lv[cur][i] !== tool) setCells([i]);
    drawEd();
  });
  const endPaint = () => { if (rectStart) { setCells(rectCells(rectStart.from, rectStart.to)); rectStart = null; } painting = false; drawEd(); };
  c.addEventListener("pointerup", endPaint); c.addEventListener("pointercancel", endPaint);
  function doUndo() { const u = undo.pop(); if (!u) { msg.textContent = "Rien à annuler."; return; } if (u.cur < d.lv.length) { d.lv[u.cur] = u.g; cur = u.cur; } draft(); drawTabs(); drawEd(); }
  function drawTabs() {
    tabs.textContent = "";
    d.lv.forEach((_, i) => { const b = h("button", { type: "button", "aria-pressed": String(i === cur) }, "Niveau " + (i + 1)); b.addEventListener("click", () => { cur = i; drawTabs(); drawEd(); }); tabs.append(b); });
    if (d.lv.length < MAXLV) tabs.append(h("button", { type: "button", class: "add", onclick: () => { d.lv.push(emptyLevel()); cur = d.lv.length - 1; draft(); drawTabs(); drawEd(); } }, "+ Niveau"));
  }
  function palette() {
    pal.textContent = "";
    Object.entries(TILES).forEach(([t, info]) => {
      if (t === "s" && d.m !== "plateforme") return;
      const ic = h("canvas", { width: 56, height: 56, "aria-hidden": "true" }), ictx = ic.getContext("2d");
      ictx.fillStyle = T("--board"); ictx.fillRect(0, 0, 56, 56);
      if (t === ".") { ictx.strokeStyle = T("--board-ink"); ictx.lineWidth = 4; ictx.beginPath(); ictx.moveTo(16, 16); ictx.lineTo(40, 40); ictx.moveTo(40, 16); ictx.lineTo(16, 40); ictx.stroke(); }
      else drawTile(ictx, t, 0, 0, 56, d.c, T, 0, true);
      const b = h("button", { type: "button", "aria-pressed": String(t === tool), title: info.help }, ic, h("span", {}, info.name));
      b.addEventListener("click", () => { tool = t; palette(); });
      pal.append(b);
    });
    toolHelp.textContent = TILES[tool].name + " : " + TILES[tool].help;
  }
  const lvTools = h("div", { class: "bar" },
    seg([["pinceau", "Pinceau"], ["rectangle", "Rectangle"]], brush, (v) => { brush = v; }),
    h("button", { class: "btn ghost small", type: "button", onclick: doUndo, title: "Ctrl + Z" }, "↶ Annuler"),
    h("button", { class: "btn ghost small", type: "button", onclick: () => { if (d.lv.length >= MAXLV) return; d.lv.splice(cur + 1, 0, d.lv[cur]); cur++; draft(); drawTabs(); drawEd(); } }, "Dupliquer le niveau"),
    h("button", { class: "btn ghost small", type: "button", onclick: (e) => {
      const b = e.currentTarget; if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Sûr ?"; return; }
      b.dataset.sure = ""; b.textContent = "Vider le niveau"; remember(); d.lv[cur] = emptyLevel(); draft(); drawEd();
    } }, "Vider le niveau"),
    h("button", { class: "btn ghost small", type: "button", onclick: (e) => {
      if (d.lv.length < 2) { msg.textContent = "Il faut garder au moins un niveau."; return; }
      const b = e.currentTarget; if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Supprimer ce niveau ?"; return; }
      d.lv.splice(cur, 1); cur = Math.max(0, cur - 1); undo = []; draft(); drawTabs(); drawEd(); b.dataset.sure = ""; b.textContent = "Supprimer le niveau";
    } }, "Supprimer le niveau"));
  const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && d.kind === "niveaux" && !work.hidden && document.activeElement && document.activeElement.tagName !== "INPUT") { e.preventDefault(); doUndo(); } };
  document.addEventListener("keydown", onKey);
  function rules() {
    return h("div", { class: "maker-set" },
      h("label", {}, "Genre"), seg([["plateforme", "Plateforme"], ["dessus", "Vue de dessus"]], d.m, (v) => { d.m = v; if (v !== "plateforme") { d.lv = d.lv.map(g => g.replace(/s/g, ".")); if (tool === "s") tool = "#"; } draft(); palette(); drawEd(); }),
      h("label", {}, "Vitesse du héros"), seg([["lent", "Lent"], ["normal", "Normal"], ["rapide", "Rapide"]], d.sp, (v) => { d.sp = v; draft(); }),
      h("label", {}, "Gravité (plateforme)"), seg([["lune", "Lune"], ["normale", "Normale"], ["forte", "Forte"]], d.grav, (v) => { d.grav = v; draft(); }),
      h("label", {}, "Monstres"), seg([["lent", "Lents"], ["normal", "Normaux"], ["rapide", "Rapides"]], d.ms, (v) => { d.ms = v; draft(); }),
      h("label", {}, "Vies"), seg([[1, "1"], [3, "3"], [5, "5"], [0, "Infinies"]], d.vies, (v) => { d.vies = v; draft(); }),
      h("label", {}, "Temps limite"), seg([[0, "Aucun"], [60, "1 min"], [120, "2 min"], [180, "3 min"]], d.temps, (v) => { d.temps = v; draft(); }),
      h("label", {}, "Couleur des murs"), seg(THEMES, d.c, (v) => { d.c = v; draft(); palette(); drawEd(); }));
  }

  /* --- Code --- */
  const ta = h("textarea", { class: "code-area", spellcheck: "false", autocapitalize: "off", autocomplete: "off", "aria-label": "Code du jeu" });
  ta.addEventListener("input", () => { d.code = ta.value; draft(); });
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Tab") { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText("  ", s, ta.selectionEnd, "end"); d.code = ta.value; draft(); }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runCode(); }
  });
  const codeErr = h("div", { class: "code-err", "aria-live": "polite" }), codeScore = h("div", { class: "status" }), runBox = h("div", {});
  let stopRun = null;
  function runCode() {
    if (stopRun) stopRun(); codeErr.textContent = ""; codeScore.textContent = "";
    stopRun = playCode(runBox, d, (m) => {
      if (m.sdj === "erreur") codeErr.textContent = "Erreur" + (m.ligne ? " ligne " + m.ligne : "") + " : " + String(m.msg).slice(0, 200);
      if (m.sdj === "score") codeScore.textContent = "Score : " + m.n;
    });
  }
  const exSel = h("select", { class: "game-select", "aria-label": "Exemples" }, h("option", { value: "" }, "Charger un exemple…"), ...Object.keys(CODE_EXAMPLES).map(k => h("option", { value: k }, k)));
  exSel.addEventListener("change", () => { if (!exSel.value) return; d.code = CODE_EXAMPLES[exSel.value]; ta.value = d.code; draft(); exSel.value = ""; runCode(); });
  const doc = h("details", { class: "code-doc" }, h("summary", {}, "📖 La doc : toutes les commandes"),
    h("p", {}, "Ton jeu est écrit en JavaScript, le langage des pages web. L'écran fait 640 × 400 points. Écris au moins une fonction image(dt) : elle dessine chaque image du jeu."),
    ...DOC.map(([sec, rows]) => h("div", {}, h("h4", {}, sec), h("dl", {}, ...rows.flatMap(([k, v]) => [h("dt", {}, h("code", {}, k)), h("dd", {}, v)])))));

  /* --- Montage --- */
  function build() {
    if (stopPlay) { stopPlay(); stopPlay = null; }
    if (stopRun) { stopRun(); stopRun = null; }
    work.textContent = ""; work.hidden = false; title.value = d.t; testBtn.hidden = d.kind === "code"; backBtn.hidden = true;
    if (d.kind === "code") {
      ta.value = d.code;
      work.append(
        h("div", { class: "panel" }, h("h3", {}, "Nom du jeu"), title),
        h("div", { class: "panel" }, h("h3", {}, "Ton code"), h("div", { class: "bar" }, h("button", { class: "btn", type: "button", onclick: runCode }, "▶ Lancer"), exSel),
          ta, codeErr, h("small", { class: "game-help" }, "Ctrl + Entrée pour relancer. Tab ajoute deux espaces."), doc),
        h("div", { class: "panel" }, h("h3", {}, "Ton jeu"), runBox, codeScore));
      runCode();
    } else {
      work.append(
        h("div", { class: "panel" }, h("h3", {}, "1. Règle ton jeu"), h("label", { for: "f-titre" }, "Nom du jeu"), title, rules()),
        h("div", { class: "panel" }, h("h3", {}, "2. Dessine tes niveaux"), tabs, pal, toolHelp, lvTools, h("div", { class: "canvas-box" }, c),
          h("small", { class: "game-help" }, "Touche ou glisse sur la grille pour poser l'objet choisi. En mode Rectangle, glisse d'un coin à l'autre. Le héros doit ramasser toutes les pièces du niveau avant de toucher le drapeau.")));
      drawTabs(); palette(); drawEd();
    }
  }
  const testBtn = h("button", { class: "btn", type: "button" }, "Tester");
  const backBtn = h("button", { class: "btn", type: "button", hidden: "" }, "Retour à l'éditeur");
  testBtn.addEventListener("click", () => {
    const pb = problem(d); if (pb) { msg.textContent = pb; return; }
    const t = (d.t || "").trim(); if (badWord && badWord(t)) { msg.textContent = "Ce nom contient un mot interdit."; return; }
    msg.textContent = ""; work.hidden = true; testBtn.hidden = true; backBtn.hidden = false;
    stopPlay = playLevels(playBox, clean(Object.assign({}, d, { t: t || "Mon jeu" })));
    playBox.scrollIntoView({ block: "nearest" });
  });
  backBtn.addEventListener("click", () => { if (stopPlay) { stopPlay(); stopPlay = null; } work.hidden = false; testBtn.hidden = false; backBtn.hidden = true; });
  function save() {
    const pb = problem(d); if (pb) { msg.textContent = pb; return null; }
    const t = (d.t || "").trim() || "Mon jeu";
    if (badWord && badWord(t)) { msg.textContent = "Ce nom contient un mot interdit."; return null; }
    d.t = t; const all = mine(), cd = clean(d);
    if (item) { const x = all.find(y => y.id === item.id); if (x) x.d = cd; else all.push(item = { id: item.id, d: cd }); item.d = cd; }
    else { if (all.length >= 30) { msg.textContent = "Tu as déjà 30 créations. Supprimes-en une d'abord."; return null; } item = { id: Date.now().toString(36), d: cd }; all.push(item); store.set("maker-draft", null); }
    saveMine(all); syncCards(); drawList();
    msg.textContent = "Enregistré ! Ton jeu est sur l'accueil, dans la catégorie Créations.";
    return item;
  }
  const listBox = h("div", { class: "list" });
  function drawList() {
    listBox.textContent = "";
    const all = mine();
    if (!all.length) listBox.append(h("p", { class: "empty" }, "Rien pour l'instant. Crée ton jeu, teste-le, puis enregistre-le."));
    all.forEach(x => listBox.append(h("div", { class: "row" }, h("b", {}, x.d.t), h("span", { class: "bar" },
      h("a", { class: "btn small", href: "#ma-" + x.id }, "Jouer"),
      h("a", { class: "btn ghost small", href: "#createur-" + x.id }, "Modifier"),
      h("button", { class: "btn ghost small", type: "button", onclick: (e) => {
        const b = e.currentTarget;
        if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Sûr ?"; return; }
        saveMine(mine().filter(y => y.id !== x.id)); syncCards();
        if (item && item.id === x.id) location.hash = "createur"; else drawList();
      } }, "Supprimer")))));
  }
  stage.append(kindBar, work, playBox,
    h("div", { class: "bar" }, testBtn, backBtn,
      h("button", { class: "btn ghost", type: "button", onclick: save }, "Enregistrer"),
      h("button", { class: "btn ghost", type: "button", onclick: () => { const it = save(); if (it) copyLink(it.d, msg); } }, "Partager"),
      h("button", { class: "btn ghost", type: "button", onclick: (e) => {
        const b = e.currentTarget; if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tout recommencer ?"; return; }
        b.dataset.sure = ""; b.textContent = "Nouveau"; item = null; d = d.kind === "code" ? blankCode() : blank(); store.set("maker-draft", null); cur = 0; undo = [];
        if (location.hash !== "#createur") location.hash = "createur"; else build();
      } }, "Nouveau")),
    msg,
    h("div", { class: "panel" }, h("h3", {}, "Mes créations"), listBox,
      h("small", { class: "game-help" }, "Tes créations restent sur cet appareil. Pour les montrer, utilise « Partager » : le jeu est rangé dans le lien, il suffit de l'ouvrir.")));
  build(); drawList();
  return () => { if (stopPlay) stopPlay(); if (stopRun) stopRun(); document.removeEventListener("keydown", onKey); };
}

/* Jeu reçu par un lien */
function mountShared(stage, code) {
  const d = decode(code || "");
  if (!d || problem(d)) {
    stage.append(h("div", { class: "status" }, "Ce lien de jeu est abîmé ou incomplet."), h("a", { class: "btn", href: "#createur" }, "Créer mon propre jeu"));
    return;
  }
  document.getElementById("game-title").textContent = d.t;
  const out = h("div", { class: "status" });
  const stop = play(stage, d);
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
  "createur": { title: "Créateur de jeux", help: "Invente ton propre jeu : dessine des niveaux ou programme-le, teste-le et partage-le.", mount: mountEditor },
  "partage": { title: "Jeu partagé", help: "Un jeu inventé par un joueur.", mount: mountShared }
});

S.register({ id: "createur-jeux", title: "Créateur de jeux", players: ["solo"], genre: "Créations", color: "--teal", tags: ["Niveaux", "Mode code"],
  desc: "Dessine ton propre jeu de plateforme ou de labyrinthe sur plusieurs niveaux, ou programme-le toi-même en mode code.",
  help: "", drawArt: (ctx, AW, AH, T) => { artFor({ lv: [starter()], c: "--teal" })(ctx, AW, AH, T); ctx.fillStyle = "rgba(10,14,30,.55)"; rr(ctx, AW / 2 - 70, AH / 2 - 16, 140, 32, 10); ctx.fillStyle = T("--board-ink"); ctx.font = "16px " + T("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("CRÉE TON JEU", AW / 2, AH / 2 + 1); },
  mount() { location.replace("#createur"); return null; } });

document.head.append(h("style", {}, `
.text-in { font: inherit; padding: 10px 12px; border: 2px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--ink); min-width: 0; }
.maker-edit .text-in { width: min(100%, 320px); }
.maker-pal { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
.maker-pal button { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 5px; border: 2px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--ink); font: inherit; font-size: .74rem; cursor: pointer; min-width: 58px; }
.maker-pal button canvas { width: 32px; height: 32px; border-radius: 6px; }
.maker-pal button[aria-pressed="true"] { border-color: var(--hard); background: var(--sun); color: #1A2240; box-shadow: 2px 2px 0 var(--hard); }
.maker-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.maker-tabs button { border: 2px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--ink); padding: 5px 12px; font: inherit; font-size: .85rem; cursor: pointer; }
.maker-tabs button[aria-pressed="true"] { background: var(--ink); color: var(--surface); border-color: var(--ink); }
.maker-tabs button.add { border-style: dashed; }
.maker-set { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; align-items: center; }
.maker-set label { font-weight: 600; font-size: .9rem; }
.maker-set .seg { flex-wrap: wrap; justify-self: start; }
@media (max-width: 560px) { .maker-set { grid-template-columns: 1fr; } }
.maker-edit, .maker-play { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.maker-edit .panel { max-width: 680px; }
.btn.small { padding: 5px 10px; font-size: .85rem; }
.game-select { font: inherit; padding: 8px 12px; border: 2px solid var(--hard); border-radius: 10px; background: var(--surface); color: var(--ink); }
.code-area { width: 100%; min-height: 320px; resize: vertical; font: 14px/1.5 ui-monospace, "Cascadia Code", Menlo, Consolas, monospace; padding: 12px; border: 2px solid var(--hard); border-radius: 12px; background: #10152b; color: #e6ecff; tab-size: 2; white-space: pre; overflow: auto; box-sizing: border-box; }
.code-err { color: var(--coral); font-weight: 600; min-height: 1.2em; font-size: .9rem; }
.code-frame-box { width: 100%; max-width: 640px; aspect-ratio: 640 / 400; border: 3px solid var(--hard); border-radius: 12px; overflow: hidden; background: #141a33; }
.code-frame { width: 100%; height: 100%; border: 0; display: block; }
.code-doc { width: 100%; border: 2px solid var(--line); border-radius: 12px; padding: 8px 12px; background: var(--bg); }
.code-doc summary { cursor: pointer; font-weight: 700; }
.code-doc h4 { margin: 12px 0 4px; font-family: var(--f-display); font-weight: 400; }
.code-doc dl { margin: 0; display: grid; gap: 2px 0; }
.code-doc dt code { background: var(--surface); padding: 1px 6px; border-radius: 6px; font-size: .88rem; }
.code-doc dd { margin: 0 0 6px 0; color: var(--muted); font-size: .9rem; }
#stage:fullscreen .code-frame-box { max-width: min(100%, calc(74vh * 1.6)); }
`));
syncCards();
if (/^#(createur|partage)/.test(location.hash)) S.route();
})();
