/* Jeux d'action : écran et commandes. Les règles sont dans action-regles.js (les mêmes sur le serveur).
   Un seul contrôleur pour tous : il lit les touches, envoie les changements, et lisse les mouvements entre deux nouvelles du jeu. */
(function () {
"use strict";
const S = window.SDJ, REGLES = window.SDJ_REGLES;
if (!S || !S.lib || !S.reseau || !REGLES || !REGLES.duel) return;
const { h, tok, rr, makeCanvas } = S;
const { touchPads } = S.lib;
const COL = ["--coral", "--sun", "--teal", "--violet", "--sky", "--pink", "#8BC34A", "#F08A24"];
const EQ = ["--coral", "--sky"];

document.head.append(h("style", {}, `
.act { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; user-select: none; -webkit-user-select: none; }
.act-scores { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
.act-scores span { display: inline-flex; align-items: center; gap: 6px; border: 2px solid var(--line); border-radius: 999px; padding: 3px 11px; background: var(--bg); font-size: .92rem; }
.act-scores span.moi { border-color: var(--hard); font-weight: 700; }
.act-scores span.out { opacity: .45; }
.act-scores i { width: 12px; height: 12px; border-radius: 50%; background: var(--c); border: 1.5px solid var(--hard); }
.act-scores b { font-family: var(--f-display); font-weight: 400; }
.act .status { min-height: 1.6em; text-align: center; }
.act-gros { width: min(100%, 420px); min-height: 110px; border: 3px solid var(--hard); border-radius: 18px; background: var(--coral); color: #fff; font-family: var(--f-display); font-size: 1.6rem; box-shadow: 5px 5px 0 var(--hard); touch-action: none; }
.act-gros.vert { background: var(--teal); } .act-gros.gris { background: var(--board-dim); color: var(--board-ink); }
.act-gros:active { transform: translate(3px, 3px); box-shadow: 2px 2px 0 var(--hard); }
`));

const cache = new Map();
const T = (c) => { if (c[0] !== "-") return c; let v = cache.get(c); if (!v) { v = tok(c); cache.set(c, v); } return v; };
const TOUCHES = { ArrowUp: "u", ArrowDown: "d", ArrowLeft: "l", ArrowRight: "r", z: "u", w: "u", s: "d", q: "l", a: "l", d: "r", " ": "f", Enter: "f", f: "f" };
const cercle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const texte = (g, t, x, y, taille, col, titre) => { g.fillStyle = T(col || "--board-ink"); g.font = (titre ? "" : "700 ") + taille + "px " + T(titre ? "--f-display" : "--f-body"); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, x, y); };
const nom = (g, v, k, x, y) => { const j = v.j[k]; g.globalAlpha = .85; texte(g, k === v.moi ? "TOI" : j.p.replace(/ \(.*\)$/, "").slice(0, 10), x, y, 11, k === v.moi ? "--sun" : "--board-ink"); g.globalAlpha = 1; };
/* petit bonhomme rond avec des yeux qui regardent dans la direction du mouvement */
function boule(g, x, y, r, col, dx, dy, moi) {
  g.fillStyle = "rgba(0,0,0,.35)"; cercle(g, x + 2, y + 3, r);
  g.fillStyle = T(col); cercle(g, x, y, r);
  if (moi) { g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r + 1, 0, 7); g.stroke(); }
  const m = Math.hypot(dx, dy) || 1, ox = m > .2 ? dx / m * r * .25 : 0, oy = m > .2 ? dy / m * r * .25 : 0;
  for (const s of [-1, 1]) { g.fillStyle = "#fff"; cercle(g, x + s * r * .36 + ox, y - r * .1 + oy, r * .27); g.fillStyle = "#161a2c"; cercle(g, x + s * r * .36 + ox * 1.6, y - r * .1 + oy * 1.6, r * .13); }
}

/* def : { W, H, dessine(g, v, P, temps), cible (souris), tap(v), clic(v, x, y), tir (libellé du bouton), fleches: false, aide, col(v, k), mort(j), reste } */
function controleur(id, def) {
  return function demarrer(zone, ctx) {
    cache.clear();
    const { c, ctx: g } = makeCanvas(def.W, def.H); c.style.margin = "0 auto"; c.style.touchAction = "none";
    const scores = h("div", { class: "act-scores" }), status = h("div", { class: "status", "aria-live": "polite" }), fin = h("div", {}), bas = h("div", { class: "act" });
    const box = h("div", { class: "act" }, scores, h("div", { class: "canvas-box" }, c), status, bas, fin);
    zone.append(box);
    let v = null, av = null, tV = 0, ecart = 60, sigS = "", finie = false, raf = 0, bouge = false, dernier = 0;
    const i = {}; let vise = null;
    const pousser = () => { ctx.envoyer(Object.assign({ t: "i", u: !!i.u, d: !!i.d, l: !!i.l, r: !!i.r, f: !!i.f }, vise ? { x: Math.round(vise.x), y: Math.round(vise.y) } : {})); };
    let gros = null;
    const taper = () => { if (v && !v.fin) { const m = def.tap(v, performance.now()); if (m) ctx.envoyer(m); } };
    const onKey = (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = TOUCHES[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k) return;
      if (e.target && e.target.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ") && v && v.fin) return;
      e.preventDefault(); const on = e.type === "keydown";
      if (def.tap) { if (on && !e.repeat) taper(); return; }
      if (def.fleches === false || i[k] === on) return;
      i[k] = on; if (def.cible && on && k !== "f") vise = null; pousser();
    };
    document.addEventListener("keydown", onKey); document.addEventListener("keyup", onKey);
    const lacher = () => { let ch = false; for (const k in i) if (i[k]) { i[k] = false; ch = true; } if (ch) pousser(); };
    window.addEventListener("blur", lacher);
    const pos = (e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * def.W / r.width, y: (e.clientY - r.top) * def.H / r.height }; };
    if (def.cible) {
      const suivre = (e) => { vise = pos(e); const n = performance.now(); if (n - dernier > 40) { dernier = n; pousser(); bouge = false; } else bouge = true; };
      c.addEventListener("pointerdown", (e) => { try { c.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } suivre(e); });
      c.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) suivre(e); });
    }
    if (def.clic) c.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!v || v.fin) return; const p = pos(e), m = def.clic(v, p.x, p.y); if (m) ctx.envoyer(m); });
    if (def.tap) { gros = h("button", { class: "act-gros", type: "button" }, def.bouton || "TAPE !"); gros.addEventListener("pointerdown", (e) => { e.preventDefault(); taper(); }); bas.append(gros); }
    else if (!def.cible && !def.clic) { const tp = touchPads(null); tp.set([Object.assign({ name: "Toi", col: "--coral", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }, def.tir ? { fire: " ", fireLabel: def.tir } : {})]); bas.append(tp.el); }
    if (ctx.enLigne) bas.append(h("div", { class: "game-help" }, def.aide));
    const couleur = (k) => def.col ? def.col(v, k) : COL[k % COL.length];
    function tableau() {
      const sig = JSON.stringify(v.j.map(j => [j.p, j.s, def.mort ? !!def.mort(j) : 0])) + v.moi; if (sig === sigS) return; sigS = sig;
      scores.textContent = "";
      v.j.forEach((j, k) => scores.append(h("span", { class: (k === v.moi ? "moi" : "") + (def.mort && def.mort(j) ? " out" : ""), style: "--c:" + T(couleur(k)) }, h("i"), k === v.moi ? "Toi" : j.p, def.sansScore ? null : h("b", {}, String(j.s)))));
    }
    /* position lissée d'un objet {x, y} entre l'avant-dernière et la dernière nouvelle */
    const lisse = (a, b, saut) => { if (!a || !b) return b; const k = Math.min(1, (performance.now() - tV) / ecart); if (Math.hypot(a.x - b.x, a.y - b.y) > (saut || 90)) return b; return Object.assign({}, b, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: b.x - a.x, dy: b.y - a.y }); };
    const P = { j: (k, saut) => lisse(av && av.j[k], v.j[k], saut), o: (n, saut) => lisse(av && av[n], v[n], saut), age: () => Math.min(.12, (performance.now() - tV) / 1000), couleur };
    function boucle() {
      raf = requestAnimationFrame(boucle);
      if (bouge && performance.now() - dernier > 40) { dernier = performance.now(); bouge = false; pousser(); }
      if (!v) return;
      g.fillStyle = T("--board"); g.fillRect(0, 0, def.W, def.H); g.save();
      def.dessine(g, v, P, performance.now() / 1000); g.restore();
      if (v.att > 0 && !v.fin) { g.fillStyle = "rgba(10,14,30,.45)"; g.fillRect(0, 0, def.W, def.H); texte(g, String(Math.max(1, Math.ceil(v.att))), def.W / 2, def.H / 2, 90, "--sun", true); }
      if (v.fin) { g.fillStyle = "rgba(10,14,30,.68)"; g.fillRect(0, 0, def.W, def.H); const moi = v.fin.g.includes(v.moi); texte(g, moi ? (v.fin.g.length > 1 && !def.equipes ? "ÉGALITÉ !" : "GAGNÉ !") : v.fin.g.length ? "PERDU" : "MATCH NUL", def.W / 2, def.H / 2, 46, moi ? "--sun" : "--board-ink", true); }
    }
    raf = requestAnimationFrame(boucle);
    return {
      vue(nv) {
        const n = performance.now(); if (v) ecart = Math.max(20, Math.min(200, ecart * .85 + (n - tV) * .15));
        av = v; v = nv; tV = n; tableau();
        if (v.fin && !finie) { finie = true; fin.append(S.reseau.boutonsFin(ctx)); }
        if (!v.fin && finie) { finie = false; fin.textContent = ""; pousser(); }
        const s = v.fin ? v.fin.txt : (v.reste !== undefined ? "⏱ " + v.reste + " s. " : "") + (v.msg || def.debut || ""); if (status.textContent !== s) status.textContent = s;
        if (gros && def.etatBouton) { const [cl, tx] = def.etatBouton(v); gros.className = "act-gros " + cl; if (gros.textContent !== tx) gros.textContent = tx; }
      },
      stop() { cancelAnimationFrame(raf); document.removeEventListener("keydown", onKey); document.removeEventListener("keyup", onKey); window.removeEventListener("blur", lacher); box.remove(); }
    };
  };
}

const C = (id) => REGLES[id].C, FL = "Flèches ou Z Q S D";
const DEFS = {};

/* ---------- Jeux qui existaient déjà sur le même écran ---------- */
DEFS.duel = { W: 640, H: 400, cible: true, aide: "Souris, doigt, ou flèches haut et bas (Z et S). Premier à 7.",
  dessine(g, v, P) {
    const { W, H, PH, PW } = C("duel"); g.fillStyle = T("--board-dim"); for (let y = 8; y < H; y += 24) g.fillRect(W / 2 - 2, y, 4, 12);
    texte(g, String(v.j[0].s), W / 4, 60, 56, "--board-dim", true); texte(g, String(v.j[1].s), W * .75, 60, 56, "--board-dim", true);
    [0, 1].forEach(k => { const p = P.j(k, 200); g.fillStyle = T(COL[k]); rr(g, p.x, p.y, PW, PH, 4); if (v.t < 5) nom(g, v, k, k ? W - 60 : 62, p.y + PH / 2); });
    const b = P.o("b", 200); if (!v.pause || Math.floor(v.t * 6) % 2) { g.fillStyle = T("--board-ink"); cercle(g, b.x, b.y, 7); }
  } };
DEFS.palet = { W: 640, H: 360, cible: true, aide: "Souris, doigt, ou " + FL.toLowerCase() + ". Tu restes dans ta moitié. Premier à 7.",
  dessine(g, v, P) {
    const { W, H, MR, PR, CAGE } = C("palet"); g.strokeStyle = T("--board-dim"); g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 50, 0, 7); g.stroke();
    [0, 1].forEach(k => { g.fillStyle = T(COL[k]); g.fillRect(k ? W - 6 : 0, H / 2 - CAGE / 2, 6, CAGE); const p = P.j(k, 260); cercle(g, p.x, p.y, MR); g.fillStyle = "rgba(0,0,0,.25)"; cercle(g, p.x, p.y, MR * .5); nom(g, v, k, p.x, p.y - MR - 9); });
    const b = P.o("b", 200); g.fillStyle = T("--board-ink"); cercle(g, b.x, b.y, PR);
  } };
DEFS.chars = { W: 640, H: 400, tir: "Tir", aide: "Haut et bas pour avancer, gauche et droite pour tourner, Espace pour tirer. Les obus rebondissent. Premier à 5.", debut: "Touche les autres chars !",
  dessine(g, v, P) {
    g.fillStyle = T("--board-dim"); C("chars").MURS.forEach(([x, y, w, hh]) => rr(g, x, y, w, hh, 4));
    v.j.forEach((j, k) => { const p = P.j(k); g.save(); g.translate(p.x, p.y); g.rotate(j.a); if (j.inv && Math.floor(v.t * 8) % 2) g.globalAlpha = .35; g.fillStyle = T(COL[k]); rr(g, -15, -12, 30, 24, 5); g.fillStyle = T("--board"); rr(g, -6, -6, 12, 12, 3); g.fillStyle = T(COL[k]); g.fillRect(4, -3, 18, 6); g.restore(); nom(g, v, k, p.x, p.y - 24); });
    const a = P.age(); g.fillStyle = T("--board-ink"); v.obus.forEach(([x, y, vx, vy]) => cercle(g, x + vx * a, y + vy * a, 4));
  } };
DEFS.trainees = { W: 640, H: 400, mort: (j) => !j.v, aide: FL + " pour tourner. Ne touche aucune traînée ni le bord. Premier à 3 manches.",
  dessine(g, v) {
    const { LG, HG } = C("trainees"), s = 640 / LG; g.lineWidth = s - 2; g.lineCap = "square"; g.lineJoin = "miter";
    v.j.forEach((j, k) => { g.strokeStyle = T(COL[k]); g.globalAlpha = j.v ? 1 : .35; g.beginPath(); for (let i = 0; i < j.tr.length; i += 2) g.lineTo((j.tr[i] + .5) * s, (j.tr[i + 1] + .5) * s); g.stroke(); g.globalAlpha = 1; const x = (j.tr[j.tr.length - 2] + .5) * s, y = (j.tr[j.tr.length - 1] + .5) * s; g.fillStyle = j.v ? "#fff" : T("--muted"); g.fillRect(x - 3, y - 3, 6, 6); if (v.att > 0 || k === v.moi) nom(g, v, k, x, Math.max(10, y - 14)); });
    g.strokeStyle = T("--board-dim"); g.lineWidth = 3; g.strokeRect(1, 1, 638, HG * s - 2);
  } };
DEFS.sprint = { W: 640, H: 300, sansScore: true, bouton: "COURS !", tap: () => ({ t: "tap" }), aide: "Tape le plus vite possible sur le bouton, sur Espace ou sur une flèche.",
  dessine(g, v) {
    const n = v.j.length, l = 300 / n; for (let y = 0; y < 300; y += 12) { g.fillStyle = (y / 12) % 2 ? T("--board-ink") : T("--board-dim"); g.fillRect(600, y, 8, 12); }
    v.j.forEach((j, k) => { g.fillStyle = T("--board-dim"); g.fillRect(0, (k + 1) * l - 2, 640, 2); const x = 34 + 550 * j.av / 60, y = k * l + l / 2; boule(g, x, y - Math.abs(Math.sin(j.av * 1.5)) * 6, Math.min(20, l / 3), COL[k], 1, 0, k === v.moi); nom(g, v, k, Math.max(34, x), y + Math.min(20, l / 3) + 10); });
  } };
DEFS.sumo = { W: 560, H: 560, mort: (j) => !j.v, aide: FL + " pour glisser. Pousse les autres hors de la glace, elle rétrécit. Premier à 3 manches.",
  dessine(g, v, P) {
    g.fillStyle = "#0d3a5c"; g.fillRect(0, 0, 560, 560); g.fillStyle = "#bfe6f7"; cercle(g, 280, 280, v.glace); g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); g.arc(280, 280, v.glace, 0, 7); g.stroke();
    v.j.forEach((j, k) => { if (!j.v) return; const p = P.j(k); boule(g, p.x, p.y, 22, COL[k], p.dx || 0, p.dy || 0, k === v.moi); texte(g, k === v.moi ? "TOI" : j.p.slice(0, 10), p.x, p.y - 33, 12, "#1A2240"); });
  } };
DEFS.reflexes = { W: 640, H: 260, bouton: "TAPE !", aide: "Attends le vert, puis tape (bouton, Espace ou flèche). Trop tôt, et tu sautes la manche. Premier à 5.", mort: (j) => j.faux,
  tap(v, n) { return { t: "tap", ms: DEFS.reflexes.t0 ? Math.round(n - DEFS.reflexes.t0) : null }; },
  etatBouton(v) { if (v.phase === "vert") { if (!DEFS.reflexes.t0) DEFS.reflexes.t0 = performance.now(); } else DEFS.reflexes.t0 = 0; return v.phase === "vert" ? ["vert", "MAINTENANT !"] : v.phase === "attente" ? ["", v.j[v.moi] && v.j[v.moi].faux ? "Trop tôt !" : "Attends…"] : ["gris", "…"]; },
  dessine(g, v) {
    g.fillStyle = v.phase === "vert" ? T("--teal") : v.phase === "attente" ? T("--coral") : T("--board-dim"); rr(g, 0, 0, 640, 260, 0); texte(g, v.phase === "vert" ? "TAPE !" : v.phase === "attente" ? "Attends le vert…" : "Résultat", 320, 60, 36, "#ffffff", true);
    const n = v.j.length; v.j.forEach((j, k) => { const x = 640 / n * (k + .5); boule(g, x, 150, 26, COL[k], 0, 0, k === v.moi); texte(g, j.p.slice(0, 10), x, 195, 13, "#ffffff"); texte(g, j.faux ? "trop tôt" : j.ms !== null ? j.ms + " ms" : "", x, 218, 14, "#ffffff"); });
  } };
DEFS.taupes = { W: 560, H: 420, aide: "Tape les taupes de TA couleur (+1, avec une couronne +3). Tape celles des autres pour les faire fuir.",
  clic(v, x, y) { for (let k = 0; k < 12; k++) { const a = 70 + (k % 4) * 140, b = 110 + Math.floor(k / 4) * 120; if (Math.abs(a - x) < 58 && y > b - 55 && y < b + 48 && v.trous[k][0] >= 0) return { t: "tape", k }; } return null; },
  dessine(g, v) {
    v.trous.forEach(([q, ht, or], k) => {
      const x = 70 + (k % 4) * 140, y = 110 + Math.floor(k / 4) * 120; g.fillStyle = "#0b0f1e"; g.beginPath(); g.ellipse(x, y + 30, 48, 16, 0, 0, 7); g.fill();
      if (q >= 0) {
        const l = ht * 46; g.save(); g.beginPath(); g.rect(x - 60, y - 80, 120, 110); g.clip(); g.fillStyle = T(COL[q]); g.beginPath(); g.ellipse(x, y + 40 - l, 30, 36, 0, 0, 7); g.fill();
        if (q === v.moi) { g.strokeStyle = "#fff"; g.lineWidth = 3; g.stroke(); }
        if (or) { g.fillStyle = "#FFD54A"; g.beginPath(); g.moveTo(x - 18, y + 8 - l); g.lineTo(x - 18, y - 12 - l); g.lineTo(x - 8, y - 1 - l); g.lineTo(x, y - 16 - l); g.lineTo(x + 8, y - 1 - l); g.lineTo(x + 18, y - 12 - l); g.lineTo(x + 18, y + 8 - l); g.fill(); }
        g.fillStyle = "#fff"; cercle(g, x - 10, y + 26 - l, 6); cercle(g, x + 10, y + 26 - l, 6); g.fillStyle = "#111"; cercle(g, x - 9, y + 27 - l, 3); cercle(g, x + 11, y + 27 - l, 3); g.fillStyle = "#f3a6b7"; cercle(g, x, y + 38 - l, 5); g.restore();
      }
      g.fillStyle = T("--board-dim"); g.beginPath(); g.ellipse(x, y + 34, 52, 12, 0, 0, Math.PI); g.fill();
    });
    if (v.moi >= 0) texte(g, "Ta couleur :", 60, 20, 14); g.fillStyle = T(COL[Math.max(0, v.moi)]); cercle(g, 115, 20, 9);
  } };

/* ---------- Nouveaux jeux ---------- */
DEFS.boum = { W: 650, H: 550, tir: "Bombe", mort: (j) => !j.v, aide: FL + " pour bouger, Espace pour poser une bombe. Casse les caisses pour trouver des bonus. Premier à 3 manches.",
  dessine(g, v, P, t) {
    const { LG, HG } = C("boum"), s = 50;
    for (let y = 0; y < HG; y++) for (let x = 0; x < LG; x++) {
      const c = v.g[y * LG + x], X = x * s, Y = y * s; g.fillStyle = (x + y) % 2 ? "#3c7a4b" : "#438553"; g.fillRect(X, Y, s, s);
      if (c === "1") { g.fillStyle = "#4b5673"; rr(g, X + 1, Y + 1, s - 2, s - 2, 6); g.fillStyle = "#6a7797"; rr(g, X + 5, Y + 4, s - 10, s - 16, 5); }
      if (c === "2") { g.fillStyle = "#8a5a2b"; rr(g, X + 2, Y + 2, s - 4, s - 4, 4); g.strokeStyle = "#c98d4a"; g.lineWidth = 4; g.strokeRect(X + 7, Y + 7, s - 14, s - 14); g.beginPath(); g.moveTo(X + 8, Y + 8); g.lineTo(X + s - 8, Y + s - 8); g.stroke(); }
      if (c > "2") { g.fillStyle = "#fff"; rr(g, X + 9, Y + 9 + Math.sin(t * 4) * 2, s - 18, s - 18, 8); g.font = "20px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#111"; g.fillText({ 3: "💣", 4: "🔥", 5: "👟" }[c], X + s / 2, Y + s / 2 + 1 + Math.sin(t * 4) * 2); }
    }
    v.bo.forEach(([x, y, r]) => { const R = 16 + Math.sin(t * (r < 1 ? 22 : 9)) * 2.5; g.fillStyle = r < .7 ? T("--coral") : "#151a2e"; cercle(g, (x + .5) * s, (y + .5) * s, R); g.fillStyle = "#fff"; g.globalAlpha = .5; cercle(g, (x + .5) * s - 6, (y + .5) * s - 6, 4); g.globalAlpha = 1; g.fillStyle = T("--sun"); cercle(g, (x + .5) * s + 9, (y + .5) * s - 15, 4); });
    v.fe.forEach(([x, y]) => { g.fillStyle = T("--coral"); rr(g, x * s + 2, y * s + 2, s - 4, s - 4, 12); g.fillStyle = "#FFD54A"; cercle(g, (x + .5) * s, (y + .5) * s, 14 + Math.sin(t * 30) * 3); });
    v.j.forEach((j, k) => { if (!j.v) return; const p = P.j(k, 2), x = (p.x + .5) * s, y = (p.y + .5) * s; boule(g, x, y, 18, COL[k], (p.dx || 0) * 50, (p.dy || 0) * 50, k === v.moi); nom(g, v, k, x, Math.max(8, y - 27)); });
  } };
DEFS.festin = { W: 640, H: 400, mort: (j) => !j.v, aide: FL + ". Mange les fruits, coupe la route aux autres (+3). Si tu te cognes, tu reviens au bout de 2 secondes. Le plus de points en 90 secondes gagne.",
  dessine(g, v) {
    const { LG } = C("festin"), s = 640 / LG; g.fillStyle = T("--board-dim"); for (let y = 1; y < 25; y++) for (let x = 1; x < LG; x++) if ((x + y) % 2) g.fillRect(x * s - 1, y * s - 1, 2, 2);
    v.po.forEach(([x, y, or]) => { g.fillStyle = or ? "#FFD54A" : T("--pink"); cercle(g, (x + .5) * s, (y + .5) * s, or ? 7.5 : 5); });
    g.lineCap = "round"; g.lineJoin = "round";
    v.j.forEach((j, k) => { if (!j.c.length) return; g.strokeStyle = T(COL[k]); g.lineWidth = s - 3; g.beginPath(); for (let i = 0; i < j.c.length; i += 2) g.lineTo((j.c[i] + .5) * s, (j.c[i + 1] + .5) * s); g.stroke(); const x = (j.c[0] + .5) * s, y = (j.c[1] + .5) * s, dx = j.c[0] - j.c[2], dy = j.c[1] - j.c[3], m = Math.hypot(dx, dy) || 1; boule(g, x, y, 9, COL[k], dx / m, dy / m, k === v.moi); nom(g, v, k, x, y < 24 ? y + 19 : y - 18); });
  } };
DEFS.foot = { W: 680, H: 400, tir: "Tir", equipes: true, col: (v, k) => EQ[v.j[k].eq], debut: "Les Rouges attaquent vers la droite, les Bleus vers la gauche.", aide: FL + " pour courir, Espace pour tirer quand tu es près du ballon. Premier à 5 buts, ou le meilleur après 2 min 30.",
  dessine(g, v, P) {
    const { W, H, PR, BR, CAGE } = C("foot"); for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? "#2f7d46" : "#36894e"; g.fillRect(i * 68, 0, 68, H); }
    g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4); g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 55, 0, 7); g.stroke(); g.strokeRect(2, H / 2 - 100, 80, 200); g.strokeRect(W - 82, H / 2 - 100, 80, 200);
    g.fillStyle = T(EQ[0]); g.fillRect(0, H / 2 - CAGE / 2, 8, CAGE); g.fillStyle = T(EQ[1]); g.fillRect(W - 8, H / 2 - CAGE / 2, 8, CAGE);
    texte(g, v.buts[0] + " - " + v.buts[1], W / 2, 28, 30, "#ffffff", true);
    v.j.forEach((j, k) => { const p = P.j(k); boule(g, p.x, p.y, PR, EQ[j.eq], p.dx || 0, p.dy || 0, k === v.moi); nom(g, v, k, p.x, p.y < 34 ? p.y + 27 : p.y - 26); });
    const b = P.o("b", 150); g.fillStyle = "rgba(0,0,0,.3)"; cercle(g, b.x + 2, b.y + 3, BR); g.fillStyle = "#fff"; cercle(g, b.x, b.y, BR); g.fillStyle = "#1A2240"; cercle(g, b.x, b.y, 4);
  } };
DEFS.patate = { W: 640, H: 420, mort: (j) => !j.v, aide: FL + ". Si tu as la patate, touche quelqu'un pour la lui passer avant qu'elle explose. Le dernier debout gagne.",
  dessine(g, v, P, t) {
    g.fillStyle = "#3b2f52"; g.fillRect(0, 0, 640, 420); g.fillStyle = "#47395f"; for (let y = 0; y < 420; y += 40) for (let x = (y / 40 % 2) * 40; x < 640; x += 80) g.fillRect(x, y, 40, 40);
    C("patate").ROCS.forEach(([x, y, r]) => { g.fillStyle = "rgba(0,0,0,.3)"; cercle(g, x + 4, y + 5, r); g.fillStyle = "#7d8bab"; cercle(g, x, y, r); g.fillStyle = "#9aa7c4"; cercle(g, x - r * .25, y - r * .25, r * .5); });
    if (v.boum && v.t - v.boum.t < .8) { const a = (v.t - v.boum.t) / .8; g.globalAlpha = 1 - a; g.fillStyle = "#FFB020"; cercle(g, v.boum.x, v.boum.y, 20 + a * 90); g.fillStyle = T("--coral"); cercle(g, v.boum.x, v.boum.y, 10 + a * 55); g.globalAlpha = 1; }
    v.j.forEach((j, k) => {
      if (!j.v) return; const p = P.j(k), a = k === v.po;
      if (a) { g.fillStyle = T("--coral"); g.globalAlpha = .3 + .2 * Math.sin(t * [5, 11, 24][v.chaud]); cercle(g, p.x, p.y, 28); g.globalAlpha = 1; }
      boule(g, p.x, p.y, 15, COL[k], p.dx || 0, p.dy || 0, k === v.moi); nom(g, v, k, p.x, p.y + 25);
      if (a) { g.fillStyle = v.chaud === 2 && Math.floor(t * 10) % 2 ? "#ff3b1f" : "#b8793a"; g.beginPath(); g.ellipse(p.x, p.y - 25, 13, 9, -.3, 0, 7); g.fill(); g.fillStyle = "#6f431a"; cercle(g, p.x - 4, p.y - 27, 1.6); cercle(g, p.x + 4, p.y - 23, 1.6); g.fillStyle = "#FFD54A"; cercle(g, p.x + 12, p.y - 33, 3 + Math.random() * 2); }
    });
  } };
DEFS.peinture = { W: 640, H: 400, aide: FL + ". Repeins le sol à ta couleur, même par-dessus celle des autres. Les pots font une grosse tache. 60 secondes.",
  dessine(g, v, P, t) {
    const { CS, LG } = C("peinture"); g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, 640, 400); g.fillStyle = "#dcd6c7"; for (let i = 0; i < v.g.length; i++) if (v.g[i] === "0" && ((i % LG) + Math.floor(i / LG)) % 2) g.fillRect((i % LG) * CS, Math.floor(i / LG) * CS, CS, CS);
    for (let i = 0; i < v.g.length; i++) if (v.g[i] !== "0") { g.fillStyle = T(COL[v.g[i] - 1]); g.fillRect((i % LG) * CS, Math.floor(i / LG) * CS, CS + .5, CS + .5); }
    v.pots.forEach(p => { const y = p.y + Math.sin(t * 5) * 2; g.fillStyle = "#1A2240"; rr(g, p.x - 13, y - 12, 26, 25, 5); g.fillStyle = "#fff"; rr(g, p.x - 10, y - 9, 20, 9, 4); });
    v.j.forEach((j, k) => { const p = P.j(k); g.fillStyle = "#1A2240"; cercle(g, p.x, p.y, 16); boule(g, p.x, p.y, 13, COL[k], p.dx || 0, p.dy || 0, k === v.moi); texte(g, k === v.moi ? "TOI" : j.p.slice(0, 10), p.x, p.y - 23, 12, "#1A2240"); });
  } };
DEFS.banquise = { W: 600, H: 400, mort: (j) => !j.v, aide: FL + ". Chaque dalle touchée se fissure puis coule : bouge sans arrêt ! Premier à 3 manches.",
  dessine(g, v, P, t) {
    const { CS, LG } = C("banquise"); g.fillStyle = "#0d3a5c"; g.fillRect(0, 0, 600, 400); g.fillStyle = "#14496f"; for (let i = 0; i < 14; i++) g.fillRect((i * 97 + t * 14) % 640 - 40, (i * 61) % 400, 34, 3);
    for (let i = 0; i < v.g.length; i++) { const c = +v.g[i]; if (c === 9) continue; const x = (i % LG) * CS, y = Math.floor(i / LG) * CS, k = c ? Math.sin(t * 40 + i) * c * .18 : 0; g.fillStyle = "#8cc4dd"; rr(g, x + 2 + k, y + 5, CS - 4, CS - 5, 6); g.fillStyle = c ? "#cfe3ea" : "#eaf8ff"; rr(g, x + 2 + k, y + 2, CS - 4, CS - 7, 6); if (c > 1) { g.strokeStyle = "#4d8aa8"; g.lineWidth = 1 + c * .25; g.beginPath(); g.moveTo(x + 8, y + 8); g.lineTo(x + 19, y + 19); g.lineTo(x + 14, y + 29); g.moveTo(x + 19, y + 19); g.lineTo(x + 32, y + 13); g.stroke(); } }
    v.j.forEach((j, k) => { if (!j.v) return; const p = P.j(k); boule(g, p.x, p.y, 13, COL[k], p.dx || 0, p.dy || 0, k === v.moi); texte(g, k === v.moi ? "TOI" : j.p.slice(0, 10), p.x, p.y - 21, 12, "#1A2240"); });
  } };
DEFS.etoiles = { W: 680, H: 440, tir: "Tir", mort: (j) => !j.v, debut: "Les bords communiquent : sors à droite, tu reviens à gauche.", aide: "Gauche et droite pour tourner, haut pour accélérer, bas pour freiner, Espace pour tirer. Évite les rochers. Premier à 7.",
  dessine(g, v, P, t) {
    g.fillStyle = "#070a18"; g.fillRect(0, 0, 680, 440); g.fillStyle = "#fff"; for (let i = 0; i < 70; i++) { g.globalAlpha = .25 + .35 * Math.abs(Math.sin(t + i)); g.fillRect((Math.sin(i * 12.9) * 43758.5 % 1 + 1) % 1 * 680, (Math.sin(i * 78.2) * 24634.6 % 1 + 1) % 1 * 440, 2, 2); } g.globalAlpha = 1;
    v.rocs.forEach(([x, y, r]) => { g.fillStyle = "#59617c"; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + t * .3, q = r * (.85 + .15 * Math.sin(k * 5 + r)); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); g.fillStyle = "#717a99"; cercle(g, x - r * .2, y - r * .2, r * .35); });
    const a = P.age(); v.tirs.forEach(([x, y, vx, vy]) => { g.fillStyle = "#FFE27A"; cercle(g, x + vx * a, y + vy * a, 3); });
    v.j.forEach((j, k) => { if (!j.v) return; const p = P.j(k); g.save(); g.translate(p.x, p.y); g.rotate(j.a); if (j.inv && Math.floor(t * 9) % 2) g.globalAlpha = .35; if (j.gaz) { g.fillStyle = "#FF9A3C"; g.beginPath(); g.moveTo(-9, -5); g.lineTo(-20 - Math.random() * 7, 0); g.lineTo(-9, 5); g.fill(); } g.fillStyle = T(COL[k]); g.beginPath(); g.moveTo(17, 0); g.lineTo(-12, -11); g.lineTo(-7, 0); g.lineTo(-12, 11); g.fill(); g.fillStyle = "#fff"; cercle(g, 2, 0, 3); g.restore(); nom(g, v, k, p.x, p.y - 24); });
  } };

Object.entries(DEFS).forEach(([id, d]) => { S.reseau.jeux[id] = { demarrer: controleur(id, d), aide: d.aide }; });

/* ---------- Bowling et Tir à l'arc en ligne : ta piste, et le tableau de tout le monde ---------- */
function piste(id, monter, aide) {
  S.reseau.jeux[id] = { aide, demarrer(zone, ctx) {
    const box = h("div", { class: "act" }), tab = h("div", { class: "bowl-table" }), status = h("div", { class: "status", "aria-live": "polite" }), fin = h("div", {}), st = h("div", { class: "act" });
    box.append(tab, status, st, fin); zone.append(box);
    let stop = null, sc = [], recu = 0, finie = false, renvoi = 0;
    const lancer = () => { if (stop) stop(); st.textContent = ""; sc = []; stop = monter(st, { surScore: (v) => { sc.push(v); envoi(); } }); };
    /* le score part dès que le serveur a reçu le précédent (il refuse deux scores trop rapprochés) */
    const envoi = () => { clearTimeout(renvoi); if (sc.length > recu) { ctx.envoyer({ t: "score", v: sc[recu] }); renvoi = setTimeout(envoi, 1500); } };
    lancer();
    return {
      vue(v) {
        const T5 = REGLES[id].C.TOURS; recu = v.moi >= 0 ? v.j[v.moi].sc.length : 0;
        if (finie && !v.fin) { finie = false; fin.textContent = ""; recu = 0; lancer(); }
        envoi(); tab.textContent = "";
        v.j.forEach((j, k) => { const row = h("div", { class: "bowl-row" + (k === v.moi ? " now" : "") }, h("b", {}, k === v.moi ? "Toi" : j.p)); for (let i = 0; i < T5; i++) row.append(h("span", {}, j.sc[i] === undefined ? "·" : String(j.sc[i]))); row.append(h("strong", {}, String(j.sc.reduce((a, b) => a + b, 0)))); tab.append(row); });
        status.textContent = v.fin ? v.fin.txt : recu >= T5 ? "Tu as fini. On attend les autres…" : "Chacun joue sur sa piste en même temps. Le plus de points gagne.";
        if (v.fin && !finie) { finie = true; clearTimeout(renvoi); fin.append(S.reseau.boutonsFin(ctx)); }
      },
      stop() { clearTimeout(renvoi); if (stop) stop(); box.remove(); }
    };
  } };
}
piste("bowling", S.lib.mountBowling, "Premier clic (ou Espace) : position. Deuxième clic : direction. Cinq manches, chacun sur sa piste.");
piste("tir-arc", S.lib.mountArc, "Premier appui : gauche-droite. Deuxième appui : hauteur et tir. Cinq flèches chacun.");

/* Les jeux déjà présents sur le même écran gagnent le jeu en ligne. */
S.games.forEach(g => { if (S.reseau.jeux[g.id] && !g.players.includes("ligne")) g.players.push("ligne"); });

/* ---------- Fiches des nouveaux jeux ---------- */
const vignette = (f) => (g, W, H, TT) => { cache.clear(); g.textAlign = "center"; f(g, W, H, TT); };
const fiche = (id, title, genre, color, nb, desc, dessin, defaut) => S.register({ id, title, players: ["solo", "groupe", "ligne"].concat(REGLES[id].MIN === 2 ? ["deux"] : []), enLigneIntegre: true, genre, color, tags: [nb, "Ordis ou en ligne"], desc, help: DEFS[id].aide, drawArt: vignette(dessin), mount: S.reseau.page(id, { defaut }) });
fiche("boum", "Boum !", "Arcade", "--coral", "2 à 4 joueurs", "Pose des bombes dans un labyrinthe de caisses, ramasse les bonus et fais sauter les autres avant eux.", (g, W) => {
  for (let x = 0; x < 8; x++) for (let y = 0; y < 3; y++) { g.fillStyle = (x + y) % 2 ? "#3c7a4b" : "#438553"; g.fillRect(x * 40 - 10, y * 40, 40, 40); if (x % 2 && y === 1) { g.fillStyle = "#6a7797"; rr(g, x * 40 - 7, y * 40 + 3, 34, 34, 6); } }
  g.fillStyle = "#151a2e"; cercle(g, 150, 60, 25); g.fillStyle = "#FFD54A"; cercle(g, 168, 34, 6); g.fillStyle = "#fff"; g.globalAlpha = .5; cercle(g, 141, 51, 6); g.globalAlpha = 1; boule(g, 60, 90, 17, "--coral", 1, 0); boule(g, 245, 25, 17, "--violet", -1, 0); });
fiche("festin", "Festin de serpents", "Arcade", "--teal", "2 à 6 joueurs", "Plusieurs serpents dans la même assiette : mange les fruits et coupe la route aux autres.", (g) => {
  g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 16; [["--teal", [[20, 90], [120, 90], [120, 45], [170, 45]]], ["--coral", [[285, 20], [285, 85], [215, 85]]]].forEach(([c, p]) => { g.strokeStyle = T(c); g.beginPath(); p.forEach(q => g.lineTo(...q)); g.stroke(); });
  boule(g, 172, 45, 12, "--teal", 1, 0); boule(g, 213, 85, 12, "--coral", -1, 0); g.fillStyle = T("--pink"); cercle(g, 215, 40, 8); cercle(g, 60, 40, 8); g.fillStyle = "#FFD54A"; cercle(g, 165, 95, 10); });
fiche("foot", "Foot glissant", "Sport", "--sky", "2 à 6 joueurs", "Deux équipes de boules, un ballon, un terrain qui glisse. Cinq buts pour gagner.", (g, W, H) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#2f7d46" : "#36894e"; g.fillRect(i * 40, 0, 40, H); } g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(150, 0); g.lineTo(150, H); g.stroke(); g.beginPath(); g.arc(150, 60, 32, 0, 7); g.stroke();
  boule(g, 95, 70, 18, "--coral", 1, 0); boule(g, 225, 42, 18, "--sky", -1, 0); g.fillStyle = "#fff"; cercle(g, 140, 62, 10); g.fillStyle = "#1A2240"; cercle(g, 140, 62, 4); });
fiche("patate", "Patate chaude", "Arcade", "--sun", "3 à 8 joueurs", "Quelqu'un a une patate qui va exploser. Touche un autre joueur pour t'en débarrasser !", (g, W, H) => {
  g.fillStyle = "#47395f"; g.fillRect(0, 0, W, H); boule(g, 90, 78, 20, "--coral", 1, 0); boule(g, 190, 72, 20, "--teal", 1, 0); boule(g, 250, 50, 20, "--violet", 1, 0); g.fillStyle = "#b8793a"; g.beginPath(); g.ellipse(90, 38, 26, 17, -.3, 0, 7); g.fill(); g.fillStyle = "#FFD54A"; cercle(g, 114, 22, 6); }, 5);
fiche("peinture", "Peinture fraîche", "Arcade", "--violet", "2 à 6 joueurs", "Repeins le plus de sol possible en une minute, et recouvre la couleur des autres.", (g, W, H) => {
  g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, W, H); const p = ["11100222", "11110222", "33310022", "33334402", "03344440", "00444440"]; p.forEach((l, y) => [...l].forEach((c, x) => { if (c !== "0") { g.fillStyle = T(COL[c - 1]); g.fillRect(x * 40 - 10, y * 20, 40, 20); } })); boule(g, 110, 40, 15, "--coral", 1, 0); boule(g, 215, 78, 15, "--violet", -1, 0); });
fiche("banquise", "Banquise", "Adresse", "--sky", "2 à 8 joueurs", "La glace casse sous tes pieds. Ne t'arrête jamais et reste le dernier au sec.", (g, W, H) => {
  g.fillStyle = "#0d3a5c"; g.fillRect(0, 0, W, H); for (let x = 0; x < 8; x++) for (let y = 0; y < 3; y++) if ((x * 5 + y * 3) % 7) { g.fillStyle = "#eaf8ff"; rr(g, x * 38 + 1, y * 40 + 2, 34, 34, 6); } boule(g, 95, 60, 15, "--coral", 1, 0); boule(g, 209, 22, 15, "--sun", -1, 0); }, 5);
fiche("etoiles", "Bataille d'étoiles", "Arcade", "--violet", "2 à 6 joueurs", "Vaisseaux, rochers et tirs dans un espace qui boucle sur lui-même. Premier à sept.", (g, W, H) => {
  g.fillStyle = "#070a18"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; for (let i = 0; i < 40; i++) g.fillRect((i * 73) % W, (i * 41) % H, 2, 2); [["--coral", 80, 70, -.4], ["--sky", 225, 38, 2.7]].forEach(([c, x, y, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(1.6, 1.6); g.fillStyle = T(c); g.beginPath(); g.moveTo(17, 0); g.lineTo(-12, -11); g.lineTo(-7, 0); g.lineTo(-12, 11); g.fill(); g.restore(); }); g.fillStyle = "#59617c"; cercle(g, 155, 92, 18); g.fillStyle = "#FFE27A"; cercle(g, 130, 52, 4); cercle(g, 150, 45, 4); });
})();
