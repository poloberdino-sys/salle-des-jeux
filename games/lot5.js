/* Salle des Jeux, lot 5 : jeux solo (Fusion, Blocs à caser, Drôle d'oiseau, Cours renard !, Fioles, Réussite,
   Image cachée, Lumières, Mini-golf, Tour de garde, Usine à biscuits). */
(function () {
"use strict";
const S = window.SDJ;
if (!S || !S.lib) return;
const { h, seg, stat, store, tok, rr, makeCanvas, overlay } = S;
const { rafLoop, keyState, best, rand, irand, shuffle } = S.lib;
const rond = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const bouton = (t, f, ghost) => h("button", { class: "btn" + (ghost ? " ghost" : ""), type: "button", onclick: (e) => { e.currentTarget.blur(); f(); } }, t);
const statut = (t) => h("div", { class: "status", "aria-live": "polite" }, t || "");
const canvasPos = (c, W, H) => (e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };

/* ===== Fusion ===== */
function mountFusion(stage) {
  const sS = stat("Score", 0), sB = stat("Record", store.get("fusion-best", 0)), st = statut(), g = h("div", { class: "fus", tabindex: "0", "aria-label": "Grille de Fusion" });
  let b, score, fini, avant;
  const pose = () => { const L = []; b.forEach((v, i) => { if (!v) L.push(i); }); if (L.length) { const i = L[irand(L.length)]; b[i] = Math.random() < .9 ? 1 : 2; return i; } return -1; };
  const ligne = (d, k) => [0, 1, 2, 3].map(i => d === "l" ? k * 4 + i : d === "r" ? k * 4 + 3 - i : d === "u" ? i * 4 + k : (3 - i) * 4 + k);
  function glisse(d, essai) {
    let ch = false, gain = 0; const n = b.slice(), f = [];
    for (let k = 0; k < 4; k++) { const L = ligne(d, k), v = L.map(i => b[i]).filter(Boolean), o = []; for (let i = 0; i < v.length; i++) { if (v[i] === v[i + 1]) { o.push(v[i] + 1); gain += 2 ** (v[i] + 1); f.push(L[o.length - 1]); i++; } else o.push(v[i]); } L.forEach((c, i) => { n[c] = o[i] || 0; if (n[c] !== b[c]) ch = true; }); }
    if (essai || !ch) return ch; avant = { b, score }; b = n; score += gain; const nv = pose(); rendu(f, nv);
    if (!["l", "r", "u", "d"].some(x => glisse(x, true))) { fini = true; st.textContent = "Plus aucun coup possible. Score : " + score + "."; }
    return true;
  }
  function rendu(f, nv) {
    g.textContent = ""; b.forEach((v, i) => g.append(h("span", { class: "f" + Math.min(v, 12) + (f && f.includes(i) ? " fu" : "") + (nv === i ? " nv" : "") }, v ? String(2 ** v) : ""))); sS.set(score);
    if (best("fusion-best", score)) sB.set(score); const m = Math.max(...b); if (!fini) st.textContent = m >= 11 ? "2 048 atteint ! Continue tant que tu peux." : "Flèches, Z Q S D ou glisse le doigt. Vise 2 048.";
  }
  function neuf() { b = Array(16).fill(0); score = 0; fini = false; avant = null; pose(); pose(); rendu(); }
  const K = { ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d", q: "l", a: "l", d: "r", z: "u", w: "u", s: "d" };
  const onKey = (e) => { const d = K[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (d) { e.preventDefault(); if (!fini) glisse(d); } };
  document.addEventListener("keydown", onKey); let p0 = null;
  g.addEventListener("pointerdown", (e) => { p0 = [e.clientX, e.clientY]; try { g.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } });
  g.addEventListener("pointerup", (e) => { if (!p0 || fini) return; const dx = e.clientX - p0[0], dy = e.clientY - p0[1]; p0 = null; if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) glisse(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : dy > 0 ? "d" : "u"); });
  stage.append(h("div", { class: "stats" }, sS.el, sB.el), g, st, h("div", { class: "bar" }, bouton("Nouvelle partie", neuf), bouton("Annuler le dernier coup", () => { if (avant) { b = avant.b; score = avant.score; avant = null; fini = false; rendu(); } }, true)));
  neuf(); return () => document.removeEventListener("keydown", onKey);
}

/* ===== Blocs à caser ===== */
const FORMES = [[[1]], [[1, 1]], [[1], [1]], [[1, 1, 1]], [[1], [1], [1]], [[1, 1, 1, 1]], [[1], [1], [1], [1]], [[1, 1], [1, 1]], [[1, 1, 1], [1, 1, 1], [1, 1, 1]], [[1, 0], [1, 1]], [[0, 1], [1, 1]], [[1, 1], [1, 0]], [[1, 1], [0, 1]], [[1, 0, 0], [1, 0, 0], [1, 1, 1]], [[1, 1, 1], [0, 0, 1], [0, 0, 1]], [[1, 1, 1], [0, 1, 0]], [[0, 1, 0], [1, 1, 1]], [[1, 1, 0], [0, 1, 1]], [[0, 1, 1], [1, 1, 0]], [[1, 1, 1], [1, 1, 1]], [[1, 1, 1, 1, 1]]];
const BC = ["--coral", "--sun", "--teal", "--violet", "--sky", "--pink"];
function mountBlocs(stage) {
  const N = 9, CS = 50, W = N * CS, H = W + 160, { c, ctx: g } = makeCanvas(W, H); c.style.margin = "0 auto"; c.style.touchAction = "none"; c.style.maxWidth = "430px";
  const sS = stat("Score", 0), sB = stat("Record", store.get("blocs-best", 0)), st = statut(), pos = canvasPos(c, W, H);
  let b, main, score, tire, fini, eclat = [], serie = 0;
  const piece = () => ({ f: FORMES[irand(FORMES.length)], col: irand(BC.length) });
  const va = (f, x, y) => f.every((l, r) => l.every((v, k) => !v || (x + k >= 0 && y + r >= 0 && x + k < N && y + r < N && !b[(y + r) * N + x + k])));
  const possible = (f) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (va(f, x, y)) return true; return false; };
  function neuf() { b = Array(N * N).fill(0); main = [piece(), piece(), piece()]; score = 0; fini = false; tire = null; serie = 0; sS.set(0); st.textContent = "Fais glisser les blocs sur la grille. Une ligne ou une colonne pleine disparaît."; }
  const boite = (k) => ({ x: k * W / 3, y: W + 14, w: W / 3 });
  const visee = () => { const f = tire.p.f; return [Math.round((tire.x - f[0].length * CS / 2) / CS), Math.round((tire.y - f.length * CS / 2) / CS)]; };
  c.addEventListener("pointerdown", (e) => { const p = pos(e); if (fini) return neuf(); if (p.y < W) return; const k = Math.min(2, Math.floor(p.x / (W / 3))); if (main[k]) { c.setPointerCapture(e.pointerId); tire = { k, p: main[k], x: p.x, y: p.y - 70 }; } });
  c.addEventListener("pointermove", (e) => { if (tire) { const p = pos(e); tire.x = p.x; tire.y = p.y - 70; } });
  c.addEventListener("pointercancel", () => { tire = null; });
  c.addEventListener("pointerup", () => {
    if (!tire) return; const [x, y] = visee(), f = tire.p.f, t = tire; tire = null; if (!va(f, x, y)) return;
    f.forEach((l, r) => l.forEach((v, k) => { if (v) { b[(y + r) * N + x + k] = t.p.col + 1; score++; } })); main[t.k] = null;
    const L = []; for (let i = 0; i < N; i++) { const li = Array.from({ length: N }, (_, k) => i * N + k), co = Array.from({ length: N }, (_, k) => k * N + i); if (li.every(q => b[q])) L.push(li); if (co.every(q => b[q])) L.push(co); }
    if (L.length) { serie++; const pts = L.length * L.length * 10 * serie; score += pts; new Set(L.flat()).forEach(q => { eclat.push({ q, t: .35, col: b[q] }); b[q] = 0; }); st.textContent = "+" + pts + (serie > 1 ? " · série de " + serie + " !" : L.length > 1 ? " · combo !" : ""); } else serie = 0;
    if (main.every(m => !m)) main = [piece(), piece(), piece()]; sS.set(score);
    if (!main.some(m => m && possible(m.f))) { fini = true; st.textContent = "Plus de place ! Score : " + score + "." + (best("blocs-best", score) ? " Nouveau record !" : ""); sB.set(store.get("blocs-best", 0)); }
  });
  const carre = (x, y, s, col, a) => { g.globalAlpha = a || 1; g.fillStyle = tok(BC[col]); rr(g, x + 1.5, y + 1.5, s - 3, s - 3, s * .16); g.fillStyle = "rgba(255,255,255,.28)"; rr(g, x + s * .14, y + s * .1, s * .72, s * .2, s * .08); g.globalAlpha = 1; };
  const forme = (f, x, y, s, col, a) => f.forEach((l, r) => l.forEach((v, k) => { if (v) carre(x + k * s, y + r * s, s, col, a); }));
  neuf();
  const stop = rafLoop((dt) => {
    g.fillStyle = tok("--board"); g.fillRect(0, 0, W, H);
    for (let i = 0; i < N * N; i++) { const x = (i % N) * CS, y = Math.floor(i / N) * CS; g.fillStyle = tok("--board-dim"); g.globalAlpha = (Math.floor(x / CS / 3) + Math.floor(y / CS / 3)) % 2 ? 1 : .6; rr(g, x + 1.5, y + 1.5, CS - 3, CS - 3, 7); g.globalAlpha = 1; if (b[i]) carre(x, y, CS, b[i] - 1); }
    eclat = eclat.filter(e => (e.t -= dt) > 0); eclat.forEach(e => { const s = CS * (e.t / .35); carre((e.q % N + .5) * CS - s / 2, (Math.floor(e.q / N) + .5) * CS - s / 2, s, e.col - 1, .8); });
    if (tire) { const [x, y] = visee(); if (va(tire.p.f, x, y)) forme(tire.p.f, x * CS, y * CS, CS, tire.p.col, .4); }
    main.forEach((m, k) => { if (!m || (tire && tire.k === k)) return; const q = boite(k), s = Math.min(27, 130 / Math.max(m.f.length, m.f[0].length)); forme(m.f, q.x + (q.w - m.f[0].length * s) / 2, q.y + (130 - m.f.length * s) / 2, s, m.col, possible(m.f) ? 1 : .3); });
    if (tire) forme(tire.p.f, tire.x - tire.p.f[0].length * CS / 2, tire.y - tire.p.f.length * CS / 2, CS, tire.p.col, .92);
    if (fini) overlay(g, W, H, "PLUS DE PLACE", "Touche pour rejouer");
  });
  stage.append(h("div", { class: "stats" }, sS.el, sB.el), h("div", { class: "canvas-box" }, c), st, h("div", { class: "bar" }, bouton("Nouvelle partie", neuf, true))); return stop;
}

/* ===== Drôle d'oiseau ===== */
function mountOiseau(stage) {
  const W = 420, H = 520, { c, ctx: g } = makeCanvas(W, H); c.style.margin = "0 auto"; c.style.maxWidth = "400px";
  const sS = stat("Score", 0), sB = stat("Record", store.get("oiseau-best", 0)), st = statut("Espace, clic ou toucher pour battre des ailes.");
  let y, v, T, score, etat = "pret", t = 0, mort = 0;
  const neuf = () => { y = H / 2; v = 0; T = []; score = 0; sS.set(0); };
  const flap = () => { if (etat === "fin") { if (t - mort > .5) { neuf(); etat = "pret"; } return; } if (etat === "pret") etat = "vol"; v = -330; };
  const onKey = (e) => { if ((e.key === " " || e.key === "ArrowUp") && !e.repeat) { e.preventDefault(); flap(); } }; document.addEventListener("keydown", onKey); c.addEventListener("pointerdown", (e) => { e.preventDefault(); flap(); });
  neuf();
  const stop = rafLoop((dt) => {
    t += dt; const trou = Math.max(118, 165 - score * 1.5), vit = 150 + Math.min(80, score * 3);
    if (etat === "vol") {
      v += 1000 * dt; y += v * dt; if (!T.length || T[T.length - 1].x < W - 205) T.push({ x: W + 30, h: rand(70, H - 130 - trou), t: trou, ok: false });
      T.forEach(p => { p.x -= vit * dt; if (!p.ok && p.x < 78) { p.ok = true; sS.set(++score); } }); T = T.filter(p => p.x > -70);
      if (y > H - 52 || T.some(p => p.x < 118 && p.x + 56 > 86 && (y - 12 < p.h || y + 12 > p.h + p.t))) { etat = "fin"; mort = t; st.textContent = "Perdu avec " + score + " point" + (score > 1 ? "s" : "") + "." + (best("oiseau-best", score) ? " Nouveau record !" : ""); sB.set(store.get("oiseau-best", 0)); }
      if (y < 0) { y = 0; v = 0; }
    } else if (etat === "pret") y = H / 2 + Math.sin(t * 4) * 8; else if (y < H - 52) { v += 1000 * dt; y = Math.min(H - 52, y + v * dt); }
    g.fillStyle = "#8fd3f4"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; g.globalAlpha = .8; [[60, 90], [230, 150], [360, 60]].forEach(([x, yy], i) => { const X = (x - t * 12 * (1 + i * .3) + 5000 * 480) % 480 - 40; rond(g, X, yy, 20); rond(g, X + 22, yy + 5, 16); rond(g, X - 20, yy + 6, 14); }); g.globalAlpha = 1;
    T.forEach(p => { [[0, p.h], [p.h + p.t, H]].forEach(([a, z], i) => { g.fillStyle = "#1A2240"; g.fillRect(p.x - 2, a, 60, z - a); g.fillStyle = "#3fae5a"; g.fillRect(p.x + 1, a, 54, z - a); g.fillStyle = "#7bd88f"; g.fillRect(p.x + 7, a, 8, z - a); g.fillStyle = "#1A2240"; g.fillRect(p.x - 7, i ? a : z - 24, 70, 24); g.fillStyle = "#3fae5a"; g.fillRect(p.x - 4, i ? a + 3 : z - 21, 64, 18); }); });
    g.fillStyle = "#e3c07a"; g.fillRect(0, H - 40, W, 40); g.fillStyle = "#6fbf4b"; g.fillRect(0, H - 40, W, 10);
    g.save(); g.translate(102, y); g.rotate(Math.max(-.5, Math.min(1.2, v / 500))); g.fillStyle = "#1A2240"; rond(g, 0, 0, 18); g.fillStyle = "#F2B41F"; rond(g, 0, 0, 15.5); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(-5, 3, 10, 6, Math.sin(t * (etat === "vol" ? 25 : 10)) * .6, 0, 7); g.fill(); rond(g, 7, -5, 5.5); g.fillStyle = "#1A2240"; rond(g, 9, -5, 2.5); g.fillStyle = "#EE5A40"; g.beginPath(); g.moveTo(12, 0); g.lineTo(26, 4); g.lineTo(12, 8); g.fill(); g.restore();
    if (etat !== "pret") { g.font = "50px " + tok("--f-display"); g.textAlign = "center"; g.fillStyle = "#1A2240"; g.fillText(String(score), W / 2 + 3, 78); g.fillStyle = "#fff"; g.fillText(String(score), W / 2, 75); }
    if (etat === "pret") overlay(g, W, H, "DRÔLE D'OISEAU", "Touche pour t'envoler"); if (etat === "fin") overlay(g, W, H, "BONK !", "Touche pour recommencer");
  });
  stage.append(h("div", { class: "stats" }, sS.el, sB.el), h("div", { class: "canvas-box" }, c), st); return () => { stop(); document.removeEventListener("keydown", onKey); };
}

/* ===== Cours, renard ! ===== */
function mountRenard(stage) {
  const W = 680, H = 300, SOL = 246, { c, ctx: g } = makeCanvas(W, H); c.style.margin = "0 auto";
  const sS = stat("Mètres", 0), sB = stat("Record", store.get("renard-best", 0)), st = statut("Espace ou haut pour sauter (deux fois pour un double saut), bas pour se baisser. Les glands valent 25 m.");
  let y, v, sauts, O, G, d, etat = "pret", t = 0, bonus, mort = 0, bas = false, proch;
  const neuf = () => { y = SOL; v = 0; sauts = 0; O = []; G = []; d = 0; bonus = 0; proch = 420; };
  const saute = () => { if (etat === "fin") { if (t - mort > .5) { neuf(); etat = "court"; } return; } if (etat === "pret") { etat = "court"; return; } if (sauts < 2) { v = sauts ? -430 : -520; sauts++; } };
  const onKey = (e) => { const k = e.key; if ([" ", "ArrowUp", "ArrowDown"].includes(k)) e.preventDefault(); if (e.type === "keydown" && !e.repeat && (k === " " || k === "ArrowUp" || k === "z")) saute(); if (k === "ArrowDown" || k === "s") bas = e.type === "keydown"; };
  document.addEventListener("keydown", onKey); document.addEventListener("keyup", onKey);
  const pos = canvasPos(c, W, H); c.addEventListener("pointerdown", (e) => { e.preventDefault(); if (etat === "court" && pos(e).x < W * .3 && e.pointerType !== "mouse") bas = true; else saute(); }); const leve = () => { bas = false; }; c.addEventListener("pointerup", leve); c.addEventListener("pointercancel", leve);
  neuf();
  const stop = rafLoop((dt) => {
    t += dt; const vit = Math.min(620, 290 + d * .055);
    if (etat === "court") {
      d += vit * dt; v += (bas && y < SOL ? 3200 : 1500) * dt; y = Math.min(SOL, y + v * dt); if (y >= SOL) { v = 0; sauts = 0; }
      if (d > proch) { const r = Math.random(); O.push(r < .4 ? { x: W + 40, w: 26 + irand(2) * 24, h: 34, k: "souche" } : r < .7 ? { x: W + 40, w: 34, h: 50, k: "roc" } : { x: W + 40, w: 40, h: 22, y: SOL - 62, k: "chouette" }); if (Math.random() < .45) G.push({ x: W + 40 + rand(120, 200), y: SOL - rand(40, 130) }); proch = d + rand(260, 460) + vit * .32; }
      O.forEach(o => { o.x -= vit * (o.k === "chouette" ? 1.15 : 1) * dt; }); G.forEach(o => { o.x -= vit * dt; }); O = O.filter(o => o.x > -80);
      const hh = bas && y >= SOL ? 24 : 44; G = G.filter(o => { if (Math.abs(o.x - 105) < 32 && o.y > y - hh - 14 && o.y < y + 10) { bonus += 25; return false; } return o.x > -30; });
      const m = Math.floor(d / 40) + bonus; sS.set(m);
      if (O.some(o => { const top = o.y === undefined ? SOL - o.h : o.y, bot = o.y === undefined ? SOL : o.y + o.h; return o.x < 128 && o.x + o.w > 86 && y > top + 6 && y - hh + 6 < bot; })) { etat = "fin"; mort = t; st.textContent = "Aïe ! " + m + " mètres." + (best("renard-best", m) ? " Nouveau record !" : ""); sB.set(store.get("renard-best", 0)); }
    }
    g.fillStyle = "#ffe2b8"; g.fillRect(0, 0, W, H); g.fillStyle = "#ffb65c"; rond(g, 560, 80, 38);
    [[.12, "#e9b98a", 90, 160], [.3, "#b7834f", 60, 110]].forEach(([p, col, hh, l], k) => { g.fillStyle = col; for (let i = -1; i < 9; i++) { const x = i * l - (d * p) % l; g.beginPath(); g.moveTo(x, SOL); g.lineTo(x + l / 2, SOL - hh - ((i + Math.floor(d * p / l)) * 37 % 30)); g.lineTo(x + l, SOL); g.fill(); } });
    g.fillStyle = "#6b8f3c"; g.fillRect(0, SOL, W, H - SOL); g.fillStyle = "#557330"; for (let i = 0; i < 18; i++) g.fillRect((i * 43 - d % 43), SOL + 8 + (i % 3) * 12, 16, 4);
    G.forEach(o => { g.fillStyle = "#8a5a2b"; g.beginPath(); g.ellipse(o.x, o.y, 8, 11, 0, 0, 7); g.fill(); g.fillStyle = "#5d3a18"; g.fillRect(o.x - 9, o.y - 11, 18, 8); });
    O.forEach(o => { if (o.k === "souche") { g.fillStyle = "#5d3a18"; rr(g, o.x, SOL - o.h, o.w, o.h, 5); g.fillStyle = "#d9a566"; rr(g, o.x + 3, SOL - o.h, o.w - 6, 9, 4); } else if (o.k === "roc") { g.fillStyle = "#59617c"; g.beginPath(); g.moveTo(o.x, SOL); g.lineTo(o.x + 8, SOL - 38); g.lineTo(o.x + 20, SOL - o.h); g.lineTo(o.x + o.w, SOL); g.fill(); } else { g.fillStyle = "#4b3a6b"; g.beginPath(); g.ellipse(o.x + 20, o.y + 11, 20, 12, 0, 0, 7); g.fill(); const a = Math.sin(t * 16) * 14; g.beginPath(); g.moveTo(o.x + 10, o.y + 8); g.lineTo(o.x + 22, o.y - 8 - a); g.lineTo(o.x + 32, o.y + 8); g.fill(); g.fillStyle = "#FFD54A"; rond(g, o.x + 8, o.y + 8, 4); } });
    const b = bas && y >= SOL, s = Math.sin(t * vit / 22) * (y < SOL ? 0 : 7); g.save(); g.translate(105, y); if (b) g.scale(1.12, .55); g.fillStyle = "#1A2240"; [-12, -6, 9, 15].forEach((x, i) => g.fillRect(x - 2, -13, 5, 13 + (i % 2 ? s : -s) * .5 - 1)); g.fillStyle = "#E8712B"; g.beginPath(); g.ellipse(0, -22, 23, 12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-31, -30 + s * .4, 16, 7, .5, 0, 7); g.fill(); g.fillStyle = "#fff"; rond(g, -42, -36 + s * .4, 5); g.fillStyle = "#E8712B"; g.beginPath(); g.moveTo(12, -46); g.lineTo(18, -34); g.lineTo(42, -27); g.lineTo(20, -18); g.lineTo(8, -28); g.fill(); g.beginPath(); g.moveTo(20, -36); g.lineTo(24, -50); g.lineTo(30, -33); g.fill(); g.fillStyle = "#1A2240"; rond(g, 41, -27, 3); rond(g, 26, -31, 2.4); g.restore();
    if (etat === "pret") overlay(g, W, H, "COURS, RENARD !", "Touche ou Espace pour partir"); if (etat === "fin") overlay(g, W, H, "AÏE !", "Touche pour repartir");
  });
  stage.append(h("div", { class: "stats" }, sS.el, sB.el), h("div", { class: "canvas-box" }, c), st, h("p", { class: "touch-only game-help" }, "Touche à droite pour sauter, garde le doigt tout à gauche pour te baisser.")); return () => { stop(); document.removeEventListener("keydown", onKey); document.removeEventListener("keyup", onKey); };
}

/* ===== Fioles ===== */
const LIQ = ["#EE5A40", "#F2B41F", "#179E91", "#7354EA", "#2F7FF0", "#E04C87", "#8BC34A", "#8a5a2b", "#F5F1E6", "#6fd6ff"];
function mountFioles(stage) {
  let niv = store.get("fioles-niv", 1), F, sel, hist, coups; const sN = stat("Niveau", niv), sC = stat("Coups", 0), st = statut(), z = h("div", { class: "fio" });
  const haut = (f) => f[f.length - 1], fait = (f) => !f.length || (f.length === 4 && f.every(x => x === f[0]));
  const peut = (a, b) => a !== b && F[a].length && F[b].length < 4 && (!F[b].length || haut(F[a]) === haut(F[b]));
  /* le mélange part de fioles rangées et les vide au hasard ; on vérifie ensuite qu'une solution existe */
  function soluble(D) { const vus = new Set(), pile = [D]; let n = 0; while (pile.length && n++ < 6000) { const X = pile.pop(); if (X.every(fait)) return true; const cle = X.map(f => f.join("")).sort().join("|"); if (vus.has(cle)) continue; vus.add(cle); for (let a = 0; a < X.length; a++) { if (!X[a].length || fait(X[a])) continue; let vide = false; for (let b = 0; b < X.length; b++) { if (a === b || X[b].length > 3 || (X[b].length && haut(X[b]) !== haut(X[a]))) continue; if (!X[b].length) { if (vide || X[a].every(x => x === X[a][0])) continue; vide = true; } const Y = X.map(f => f.slice()); const q = haut(Y[a]); while (Y[b].length < 4 && haut(Y[a]) === q) Y[b].push(Y[a].pop()); pile.push(Y); } } } return false; }
  function neuf() { const k = Math.min(10, 3 + Math.floor(niv / 2)); do { const T = shuffle(Array.from({ length: k * 4 }, (_, i) => i % k)); F = Array.from({ length: k + 2 }, (_, i) => i < k ? T.slice(i * 4, i * 4 + 4) : []); } while (!soluble(F.map(f => f.slice()))); hist = []; debut(); }
  function debut() { sel = -1; coups = 0; sC.set(0); sN.set(niv); st.textContent = "Clique une fiole, puis celle où verser. On ne verse que sur la même couleur ou dans une fiole vide."; rendu(); }
  function clic(i) {
    if (F.every(fait)) return; if (sel < 0) { if (F[i].length && !fait(F[i])) sel = i; return rendu(); }
    if (peut(sel, i)) { hist.push(F.map(f => f.slice())); const q = haut(F[sel]); while (F[i].length < 4 && haut(F[sel]) === q) F[i].push(F[sel].pop()); sC.set(++coups); sel = -1; if (F.every(fait)) { st.textContent = "Niveau " + niv + " réussi en " + coups + " coups !"; niv++; store.set("fioles-niv", niv); suivant.hidden = false; } } else sel = i !== sel && F[i].length ? i : -1; rendu();
  }
  function rendu() { z.textContent = ""; F.forEach((f, i) => z.append(h("button", { type: "button", class: (sel === i ? "sel" : "") + (f.length === 4 && fait(f) ? " ok" : ""), "aria-label": "Fiole " + (i + 1) + ", " + f.length + " sur 4", onclick: () => clic(i) }, ...f.map(q => h("i", { style: "background:" + LIQ[q] }))))); }
  const suivant = bouton("Niveau suivant", () => { suivant.hidden = true; neuf(); }); suivant.hidden = true;
  stage.append(h("div", { class: "stats" }, sN.el, sC.el), z, st, h("div", { class: "bar" }, suivant, bouton("Annuler", () => { if (hist.length && suivant.hidden) { F = hist.pop(); sel = -1; rendu(); } }, true), bouton("Recommencer", () => { if (!suivant.hidden) return; if (hist.length) F = hist[0]; hist = []; debut(); }, true), bouton("Autre mélange", () => { if (suivant.hidden) neuf(); }, true)));
  neuf(); return null;
}

/* ===== Réussite ===== */
const ENS = ["♠", "♥", "♣", "♦"], VALC = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "V", "D", "R"], rouge = (k) => k.e % 2 === 1;
function mountReussite(stage) {
  let P, D, C, B, sel, hist, coups, t0, tick; const sC = stat("Coups", 0), sT = stat("Temps", "0:00"), sG = stat("Gagnées", store.get("reussite-gagnees", 0)), st = statut(), z = h("div", { class: "reu" });
  const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  function neuf() { const p = shuffle(Array.from({ length: 52 }, (_, i) => ({ e: Math.floor(i / 13), v: i % 13, o: false }))); C = Array.from({ length: 7 }, (_, i) => p.splice(0, i + 1)); C.forEach(c => { c[c.length - 1].o = true; }); P = p; D = []; B = [[], [], [], []]; sel = null; hist = []; coups = 0; sC.set(0); t0 = Date.now(); clearInterval(tick); tick = setInterval(() => sT.set(fmt(Math.floor((Date.now() - t0) / 1000))), 1000); sT.set("0:00"); st.textContent = "Clique une carte, puis sa destination. Double-clic : la carte monte toute seule."; rendu(); }
  const sauve = () => { hist.push(JSON.stringify([P, D, C, B])); if (hist.length > 200) hist.shift(); sC.set(++coups); };
  const pile = (s) => s.t === "D" ? D : s.t === "C" ? C[s.i] : B[s.i];
  const okC = (k, i) => { const c = C[i], h2 = c[c.length - 1]; return h2 ? h2.o && rouge(h2) !== rouge(k) && h2.v === k.v + 1 : k.v === 12; }, okB = (k, i) => B[i].length ? B[i][0].e === k.e && B[i].length === k.v : k.v === 0;
  function apres(src) { if (src.t === "C") { const c = C[src.i]; if (c.length) c[c.length - 1].o = true; } sel = null; if (B.every(b => b.length === 13)) { clearInterval(tick); const n = store.get("reussite-gagnees", 0) + 1; store.set("reussite-gagnees", n); sG.set(n); st.textContent = "Réussite gagnée en " + coups + " coups et " + fmt(Math.floor((Date.now() - t0) / 1000)) + " !"; } rendu(); }
  function vers(t, i) { const src = pile(sel), n = src.length - sel.k, k = src[sel.k]; if (t === "C" ? okC(k, i) : n === 1 && okB(k, i)) { const s = sel; sauve(); (t === "C" ? C[i] : B[i]).push(...src.splice(s.k)); apres(s); return true; } return false; }
  function monte(s) { const src = pile(s); if (s.k !== src.length - 1) return false; for (let i = 0; i < 4; i++) if (okB(src[s.k], i)) { sel = s; return vers("B", i); } return false; }
  let der = null;
  function clic(t, i, k) {
    const c = t === "D" ? D : t === "C" ? C[i] : B[i], cle = t + i + "," + k, n = performance.now(), dbl = der && der[0] === cle && n - der[1] < 380; der = [cle, n];
    if (dbl && k >= 0 && t !== "B" && c[k] && c[k].o !== false && monte({ t, i, k })) return;
    if (sel) { if (t !== "D" && !(sel.t === t && sel.i === i) && vers(t, i)) return; sel = null; if (dbl) return rendu(); }
    if (k >= 0 && c[k] && (t !== "C" || c[k].o)) sel = { t, i, k: t === "C" ? k : c.length - 1 }; rendu();
  }
  const carte = (k, cls, f, style) => { const b = h("button", { type: "button", class: "ca " + (k ? (k.o === false ? "dos" : rouge(k) ? "rg" : "nr") : "vide") + (cls || ""), style: style || "", "aria-label": k ? (k.o === false ? "Carte cachée" : VALC[k.v] + " " + ENS[k.e]) : "Place vide" }, k && k.o !== false ? h("span", {}, VALC[k.v], h("br"), ENS[k.e] + "\ufe0e") : "", k && k.o !== false ? h("b", {}, ENS[k.e] + "\ufe0e") : ""); b.addEventListener("click", f); return b; };
  function rendu() {
    z.textContent = ""; const H1 = h("div", { class: "reu-h" });
    H1.append(carte(P.length ? { o: false } : null, "", () => { sel = null; if (P.length) { sauve(); const k = P.pop(); k.o = true; D.push(k); } else if (D.length) { sauve(); P = D.reverse().map(k => Object.assign(k, { o: false })); D = []; } rendu(); }), D.length ? carte(D[D.length - 1], sel && sel.t === "D" ? " sel" : "", () => clic("D", 0, D.length - 1)) : carte(null, "", () => { sel = null; rendu(); }), h("span"));
    B.forEach((b, i) => H1.append(carte(b.length ? b[b.length - 1] : null, sel && sel.t === "B" && sel.i === i ? " sel" : "", () => clic("B", i, b.length - 1)))); const T = h("div", { class: "reu-t" });
    C.forEach((c, i) => { const col = h("div", {}); if (!c.length) col.append(carte(null, "", () => clic("C", i, -1))); c.forEach((k, j) => col.append(carte(k, sel && sel.t === "C" && sel.i === i && j >= sel.k ? " sel" : "", () => clic("C", i, j)))); T.append(col); }); z.append(H1, T);
  }
  stage.append(h("div", { class: "stats" }, sC.el, sT.el, sG.el), z, st, h("div", { class: "bar" }, bouton("Nouvelle donne", neuf), bouton("Annuler", () => { if (hist.length) { [P, D, C, B] = JSON.parse(hist.pop()); sel = null; rendu(); } }, true)));
  neuf(); return () => clearInterval(tick);
}

/* ===== Image cachée (nonogramme) ===== */
const IMG = { "Cœur": "0110110,1111111,1111111,1111111,0111110,0011100,0001000", "Maison": "00011000,00111100,01111110,11111111,01111110,01100110,01101110,01101110", "Chat": "1000001,1100011,1111111,1011101,1111111,0110110,0011100", "Poisson": "0011100001,0111110011,1101111111,1111111110,1111111111,0111110011,0011100001", "Champignon": "00111100,01111110,11011011,11111111,11111111,00111100,00111100,00111100", "Fusée": "00010000,00111000,00101000,00111000,00111000,01111100,11111110,10111010,00101000", "Bateau": "0000100000,0000110000,0000111000,0000111100,0000111110,0000100000,1111111111,0111111110,0011111100", "Fantôme": "00111100,01111110,11011011,11011011,11111111,11111111,11111111,10110101", "Arbre": "0001000,0011100,0111110,0011100,0111110,1111111,0001000,0001000", "Parapluie": "000010000,001111100,011111110,111111111,101010101,000010000,000010000,001010000,000110000", "Clé": "0111000000,1101100000,1000111111,1101100101,0111000100", "Envahisseur": "00100000100,00010001000,00111111100,01101110110,11111111111,10111111101,10100000101,00011011000", "Canard": "0001110000,0011011000,0011111100,0001110000,1001111000,1111111110,1111111110,0111111100,0011111000", "Tasse": "0010100000,0001010000,0000000000,1111111000,1111111110,1111111010,1111111110,0111110000", "Étoile": "000010000,000111000,000111000,111111111,011111110,001111100,011101110,011000110,110000011" };
const indices = (l) => { const o = []; let n = 0; l.forEach(v => { if (v) n++; else if (n) { o.push(n); n = 0; } }); if (n || !o.length) o.push(n); return o; };
function mountImage(stage) {
  const noms = Object.keys(IMG); let k = store.get("image-niv", 0) % noms.length, sol, W, H, e, outil = 1, fini, peint = null; const faits = new Set(store.get("image-faits", [])), sN = stat("Image", ""), sF = stat("Trouvées", faits.size + "/" + noms.length), st = statut(), z = h("div", { class: "ngr" });
  function charge() { sol = IMG[noms[k]].split(",").map(l => [...l].map(Number)); H = sol.length; W = sol[0].length; e = sol.map(l => l.map(() => 0)); fini = false; sN.set(k + 1); st.textContent = "Les chiffres donnent les groupes de cases pleines, dans l'ordre."; build(); }
  let cases, IL, IC;
  function build() {
    z.textContent = ""; z.style.gridTemplateColumns = "auto repeat(" + W + ", minmax(0, 40px))"; z.append(h("span")); IL = []; IC = []; cases = [];
    for (let x = 0; x < W; x++) { const s = h("span", { class: "ic" }, ...indices(sol.map(l => l[x])).map(n => h("b", {}, String(n)))); IC.push(s); z.append(s); }
    for (let y = 0; y < H; y++) { const s = h("span", { class: "il" }, ...indices(sol[y]).map(n => h("b", {}, String(n)))); IL.push(s); z.append(s); cases.push([]); for (let x = 0; x < W; x++) { const b = h("button", { type: "button", "data-c": x + "," + y, "aria-label": "Ligne " + (y + 1) + ", colonne " + (x + 1) }); b.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); met(x, y, e[y][x] === outil ? 0 : outil); } }); cases[y].push(b); z.append(b); } } maj();
  }
  function met(x, y, v) { if (fini || e[y][x] === v) return; e[y][x] = v; maj(); }
  function maj() {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { cases[y][x].className = e[y][x] === 1 ? "pl" : e[y][x] === 2 ? "cr" : ""; }
    const eg = (a, b) => a.join() === b.join(); let ok = true; IL.forEach((s, y) => { const v = eg(indices(e[y].map(c => c === 1)), indices(sol[y])); s.classList.toggle("ok", v); if (!v) ok = false; }); IC.forEach((s, x) => { const v = eg(indices(e.map(l => l[x] === 1)), indices(sol.map(l => l[x]))); s.classList.toggle("ok", v); if (!v) ok = false; });
    if (ok && !fini) { fini = true; faits.add(k); store.set("image-faits", [...faits]); sF.set(faits.size + "/" + noms.length); st.textContent = "Trouvé : " + noms[k] + " !"; z.classList.add("fini"); } else if (!fini) z.classList.remove("fini");
  }
  const sous = (ev) => { const b = document.elementFromPoint(ev.clientX, ev.clientY); return b && b.dataset && b.dataset.c && z.contains(b) ? b.dataset.c.split(",").map(Number) : null; };
  z.addEventListener("pointerdown", (ev) => { const c = sous(ev); if (!c) return; ev.preventDefault(); const o = ev.button === 2 ? 2 : outil; peint = e[c[1]][c[0]] === o ? 0 : o; met(c[0], c[1], peint); }); z.addEventListener("contextmenu", (ev) => ev.preventDefault());
  const bouge = (ev) => { if (peint === null) return; const c = sous(ev); if (c) met(c[0], c[1], peint); }, leve = () => { peint = null; }; document.addEventListener("pointermove", bouge); document.addEventListener("pointerup", leve); document.addEventListener("pointercancel", leve);
  const aller = (d) => { k = (k + d + noms.length) % noms.length; store.set("image-niv", k); charge(); };
  stage.append(h("div", { class: "stats" }, sN.el, sF.el), h("div", { class: "bar" }, seg([[1, "■ Remplir"], [2, "✕ Marquer vide"]], outil, (v) => { outil = v; })), z, st, h("div", { class: "bar" }, bouton("← Précédente", () => aller(-1), true), bouton("Effacer", charge, true), bouton("Image suivante →", () => aller(1))));
  charge(); return () => { document.removeEventListener("pointermove", bouge); document.removeEventListener("pointerup", leve); document.removeEventListener("pointercancel", leve); };
}

/* ===== Lumières ===== */
function mountLumieres(stage) {
  const N = 5; let niv = store.get("lum-niv", 1), b, coups, fini, dep; const sN = stat("Niveau", niv), sC = stat("Coups", 0), st = statut(), z = h("div", { class: "lum" });
  const appuie = (i) => { const x = i % N, y = Math.floor(i / N); [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, d]) => { if (x + a >= 0 && y + d >= 0 && x + a < N && y + d < N) b[(y + d) * N + x + a] ^= 1; }); };
  function rendu() { z.textContent = ""; b.forEach((v, i) => z.append(h("button", { type: "button", class: v ? "on" : "", "aria-label": "Lampe " + (i + 1) + (v ? " allumée" : " éteinte"), onclick: () => { if (fini) return; appuie(i); sC.set(++coups); if (!b.some(Boolean)) { fini = true; st.textContent = "Tout est éteint en " + coups + " coups !"; niv++; store.set("lum-niv", niv); suiv.hidden = false; } rendu(); } }))); }
  function neuf() { b = Array(N * N).fill(0); do { shuffle([...b.keys()]).slice(0, Math.min(14, 2 + niv)).forEach(appuie); } while (!b.some(Boolean)); dep = b.slice(); debut(); }
  function debut() { coups = 0; fini = false; sC.set(0); sN.set(niv); suiv.hidden = true; st.textContent = "Éteins toutes les lampes. Chaque appui change aussi les voisines."; rendu(); }
  const suiv = bouton("Niveau suivant", neuf); stage.append(h("div", { class: "stats" }, sN.el, sC.el), z, st, h("div", { class: "bar" }, suiv, bouton("Recommencer", () => { if (fini) return; b = dep.slice(); debut(); }, true))); neuf(); return null;
}

/* ===== Mini-golf ===== */
/* murs [x, y, l, h], sable et eau pareil, moulin [x, y, longueur, vitesse] */
const TROUS = [
  { p: 2, d: [90, 200], t: [550, 200], m: [], s: [], e: [] },
  { p: 3, d: [90, 320], t: [550, 80], m: [[300, 0, 24, 260]], s: [], e: [] },
  { p: 3, d: [80, 200], t: [560, 200], m: [[310, 130, 24, 140]], s: [[400, 60, 90, 90], [400, 250, 90, 90]], e: [] },
  { p: 3, d: [80, 80], t: [560, 320], m: [[180, 0, 24, 150], [420, 250, 24, 150]], s: [], e: [[240, 170, 150, 70]] },
  { p: 3, d: [80, 200], t: [560, 200], m: [[300, 0, 24, 110], [300, 290, 24, 110]], s: [], e: [], w: [[312, 200, 78, 1.8]] },
  { p: 4, d: [70, 340], t: [70, 70], m: [[0, 195, 460, 22]], s: [[480, 150, 100, 100]], e: [[190, 60, 90, 90]] },
  { p: 4, d: [70, 200], t: [570, 200], m: [[180, 60, 22, 280], [430, 0, 22, 150], [430, 250, 22, 150]], s: [], e: [[270, 0, 100, 70], [270, 330, 100, 70]], w: [[316, 200, 60, -2.4]] },
  { p: 4, d: [320, 350], t: [320, 60], m: [[250, 120, 140, 20], [130, 200, 20, 110], [490, 200, 20, 110], [250, 40, 20, 80], [370, 40, 20, 80]], s: [[150, 60, 70, 70]], e: [[280, 200, 80, 60]] },
  { p: 5, d: [60, 60], t: [580, 340], m: [[130, 0, 20, 290], [260, 110, 20, 290], [390, 0, 20, 290], [510, 110, 20, 290]], s: [[290, 320, 90, 80]], e: [[420, 10, 80, 60]] }
];
function mountGolf(stage) {
  const W = 640, H = 400, R = 8, { c, ctx: g } = makeCanvas(W, H); c.style.margin = "0 auto"; c.style.touchAction = "none"; const pos = canvasPos(c, W, H);
  const sT = stat("Trou", "1/9"), sC = stat("Coups", 0), sP = stat("Par", 2), sTo = stat("Score", "0"), sB = stat("Record", "–"), st = statut();
  let k, b, coups, scores, tire = null, etat, t = 0, ancre; const rec = () => { const r = store.get("golf-best", null); sB.set(r === null ? "–" : r + " coups"); };
  const total = () => scores.reduce((a, s, i) => a + s - TROUS[i].p, 0), signe = (n) => n > 0 ? "+" + n : String(n);
  function trou() { const T = TROUS[k]; b = { x: T.d[0], y: T.d[1], vx: 0, vy: 0 }; coups = 0; etat = "vise"; sT.set((k + 1) + "/9"); sC.set(0); sP.set(T.p); sTo.set(signe(total())); st.textContent = "Tire en arrière depuis la balle, puis lâche."; }
  function neuf() { k = 0; scores = []; trou(); }
  c.addEventListener("pointerdown", (e) => { if (etat === "trou") { k++; if (k >= 9) neuf(); else trou(); return; } if (etat !== "vise") return; const p = pos(e); c.setPointerCapture(e.pointerId); tire = { x0: p.x, y0: p.y, x: p.x, y: p.y }; });
  c.addEventListener("pointermove", (e) => { if (tire) { const p = pos(e); tire.x = p.x; tire.y = p.y; } });
  c.addEventListener("pointercancel", () => { tire = null; });
  const force = () => { const dx = tire.x0 - tire.x, dy = tire.y0 - tire.y, d = Math.hypot(dx, dy), f = Math.min(150, d); return { dx: dx / (d || 1), dy: dy / (d || 1), f }; };
  c.addEventListener("pointerup", () => { if (!tire) return; const { dx, dy, f } = force(); tire = null; if (f < 8) return; ancre = [b.x, b.y]; b.vx = dx * f * 5; b.vy = dy * f * 5; coups++; sC.set(coups); etat = "roule"; });
  const dedans = ([x, y, w, hh]) => b.x > x && b.x < x + w && b.y > y && b.y < y + hh;
  function pas(dt) {
    const T = TROUS[k]; b.x += b.vx * dt; if (b.x < R || b.x > W - R || T.m.some(m => touche(m))) { b.x -= b.vx * dt; b.vx *= -.8; } b.y += b.vy * dt; if (b.y < R || b.y > H - R || T.m.some(m => touche(m))) { b.y -= b.vy * dt; b.vy *= -.8; }
    (T.w || []).forEach(([x, y, l, v]) => { const a = t * v; [0, Math.PI / 2].forEach(z => { const ux = Math.cos(a + z), uy = Math.sin(a + z), px = b.x - x, py = b.y - y, s = Math.max(-l, Math.min(l, px * ux + py * uy)), nx = px - s * ux, ny = py - s * uy, d = Math.hypot(nx, ny); if (d < R + 5 && d > 0) { const n = [nx / d, ny / d], wx = -uy * s * v, wy = ux * s * v; b.x = x + s * ux + n[0] * (R + 5.5); b.y = y + s * uy + n[1] * (R + 5.5); const rel = (b.vx - wx) * n[0] + (b.vy - wy) * n[1]; if (rel < 0) { b.vx -= 1.7 * rel * n[0]; b.vy -= 1.7 * rel * n[1]; } } }); });
    b.x = Math.max(R, Math.min(W - R, b.x)); b.y = Math.max(R, Math.min(H - R, b.y));
    const f = Math.pow(T.s.some(dedans) ? .02 : .42, dt); b.vx *= f; b.vy *= f; const v = Math.hypot(b.vx, b.vy);
    if (T.e.some(dedans)) { b.x = ancre[0]; b.y = ancre[1]; b.vx = b.vy = 0; coups++; sC.set(coups); st.textContent = "Plouf ! Un coup de pénalité."; etat = "vise"; return; }
    const d = Math.hypot(b.x - T.t[0], b.y - T.t[1]); if (d < 14 && v < 330) { scores.push(coups); etat = "trou"; const e = coups - T.p; b.x = T.t[0]; b.y = T.t[1]; sTo.set(signe(total())); let m = coups === 1 ? "Trou en un !" : e < 0 ? "Bravo, " + -e + " sous le par !" : e === 0 ? "Dans le par." : "+" + e + "."; if (k === 8) { const tot = scores.reduce((a, s) => a + s, 0); m += " Parcours fini en " + tot + " coups." + (best("golf-best", tot, true) ? " Nouveau record !" : ""); rec(); } st.textContent = m + " Touche le terrain pour continuer."; return; }
    if (v < 9) { b.vx = b.vy = 0; if (!(T.w || []).some(([x, y, l]) => Math.hypot(b.x - x, b.y - y) < l + 14)) etat = "vise"; }
  }
  const touche = ([x, y, w, hh]) => b.x + R > x && b.x - R < x + w && b.y + R > y && b.y - R < y + hh;
  neuf(); rec();
  const stop = rafLoop((dt) => {
    for (let i = 0; i < 6; i++) { t += dt / 6; if (etat === "roule") pas(dt / 6); } const T = TROUS[k];
    for (let x = 0; x < 16; x++) for (let y = 0; y < 10; y++) { g.fillStyle = (x + y) % 2 ? "#4ba35d" : "#53ae66"; g.fillRect(x * 40, y * 40, 40, 40); }
    T.s.forEach(([x, y, w, hh]) => { g.fillStyle = "#ecd9a0"; rr(g, x, y, w, hh, 22); }); T.e.forEach(([x, y, w, hh]) => { g.fillStyle = "#3f9fe0"; rr(g, x, y, w, hh, 18); g.fillStyle = "#8fd0f7"; g.fillRect(x + 14 + Math.sin(t * 2) * 6, y + hh * .35, w * .4, 3); g.fillRect(x + w * .4 - Math.sin(t * 2) * 6, y + hh * .7, w * .35, 3); });
    g.fillStyle = "#12331b"; rond(g, T.t[0], T.t[1], 13); if (etat !== "trou") { g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(T.t[0], T.t[1]); g.lineTo(T.t[0], T.t[1] - 44); g.stroke(); g.fillStyle = tok("--coral"); g.beginPath(); g.moveTo(T.t[0], T.t[1] - 46); g.lineTo(T.t[0] + 24, T.t[1] - 37); g.lineTo(T.t[0], T.t[1] - 28); g.fill(); }
    T.m.forEach(([x, y, w, hh]) => { g.fillStyle = "#5d3a18"; rr(g, x, y + 3, w, hh, 4); g.fillStyle = "#b8793a"; rr(g, x, y, w, hh - 2, 4); });
    (T.w || []).forEach(([x, y, l, v]) => { g.save(); g.translate(x, y); g.rotate(t * v); g.fillStyle = tok("--coral"); rr(g, -l, -5, 2 * l, 10, 4); rr(g, -5, -l, 10, 2 * l, 4); g.fillStyle = "#fff"; rond(g, 0, 0, 8); g.restore(); });
    if (tire && etat === "vise") { const { dx, dy, f } = force(); g.strokeStyle = f > 110 ? tok("--coral") : "#fff"; g.lineWidth = 4; g.setLineDash([8, 7]); g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x + dx * f, b.y + dy * f); g.stroke(); g.setLineDash([]); }
    g.fillStyle = "rgba(0,0,0,.3)"; rond(g, b.x + 2, b.y + 3, R); g.fillStyle = "#fff"; rond(g, b.x, b.y, etat === "trou" ? 5 : R); if (etat === "vise" && !tire) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(b.x, b.y, R + 5 + Math.sin(t * 5) * 2, 0, 7); g.stroke(); }
  });
  stage.append(h("div", { class: "stats" }, sT.el, sC.el, sP.el, sTo.el, sB.el), h("div", { class: "canvas-box" }, c), st, h("div", { class: "bar" }, bouton("Recommencer le parcours", neuf, true))); return stop;
}

/* ===== Tour de garde ===== */
const TOURS_D = { arc: { n: "Archer", prix: 50, por: 105, cad: .55, deg: 11, col: "--teal" }, canon: { n: "Canon", prix: 110, por: 95, cad: 1.5, deg: 30, col: "--coral", zone: 48 }, gel: { n: "Glace", prix: 80, por: 85, cad: .9, deg: 4, col: "--sky", gel: 1.6 }, laser: { n: "Laser", prix: 200, por: 150, cad: .16, deg: 7, col: "--violet" } };
const CHEMIN = [[-20, 90], [170, 90], [170, 250], [330, 250], [330, 70], [510, 70], [510, 330], [90, 330], [90, 425]];
function mountGarde(stage) {
  const W = 640, H = 400, CS = 40, { c, ctx: g } = makeCanvas(W, H); c.style.margin = "0 auto"; const pos = canvasPos(c, W, H), sV = stat("Vies", 15), sO = stat("Or", 150), sW = stat("Vague", 0), sB = stat("Record", store.get("garde-best", 0)), st = statut();
  let or, vies, vague, E, T, tirs, file, choix = "arc", sel = null, fini, t = 0, vite = 1, souris = null;
  const long = CHEMIN.slice(1).map((p, i) => Math.hypot(p[0] - CHEMIN[i][0], p[1] - CHEMIN[i][1]));
  const sur = (d) => { for (let i = 0; i < long.length; i++) { if (d <= long[i]) { const a = CHEMIN[i], b = CHEMIN[i + 1], k = d / long[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; } d -= long[i]; } return null; };
  const route = (x, y) => CHEMIN.slice(1).some((p, i) => { const q = CHEMIN[i]; return x > Math.min(p[0], q[0]) - 33 && x < Math.max(p[0], q[0]) + 33 && y > Math.min(p[1], q[1]) - 33 && y < Math.max(p[1], q[1]) + 33; });
  const libre = (x, y) => !route(x, y) && !T.some(q => q.x === x && q.y === y), cen = (p) => [Math.floor(p.x / CS) * CS + 20, Math.floor(p.y / CS) * CS + 20];
  function neuf() { or = 150; vies = 15; vague = 0; E = []; T = []; tirs = []; file = []; fini = false; sel = null; maj(); st.textContent = "Choisis une tour, clique une case d'herbe pour la poser, puis lance la vague."; }
  function lancer() { if (fini) return neuf(); if (file.length || E.length) return; vague++; const n = 6 + Math.floor(vague * 1.8), pv = 22 * Math.pow(1.19, vague - 1); for (let i = 0; i < n; i++) { const r = vague > 2 && i % 4 === 3 ? "vif" : vague > 4 && i % 5 === 4 ? "gros" : "norm"; file.push({ r, pv: pv * { vif: .6, gros: 2.6, norm: 1 }[r], v: { vif: 92, gros: 36, norm: 54 }[r], dt: r === "vif" ? .4 : .75 }); } if (vague % 5 === 0) file.push({ r: "chef", pv: pv * 11, v: 30, dt: 1.5 }); file.tt = .3; maj(); }
  const prixAm = (q) => Math.round(q.def.prix * .8 * q.niv);
  const zS = h("div", { class: "bar" }), bV = bouton("Lancer la vague", lancer);
  function maj() { sV.set(Math.max(0, vies)); sO.set(or); sW.set(vague); bV.textContent = fini ? "Rejouer" : file.length || E.length ? "Vague en cours…" : "Lancer la vague " + (vague + 1); bV.disabled = !fini && !!(file.length || E.length); zS.textContent = ""; if (sel) { const a = bouton(sel.niv >= 4 ? "Niveau max" : "Améliorer (" + prixAm(sel) + " or)", () => { const p = prixAm(sel); if (sel.niv < 4 && or >= p) { or -= p; sel.vaut += p; sel.niv++; maj(); } }); a.disabled = sel.niv >= 4 || or < prixAm(sel); zS.append(h("span", {}, sel.def.n + " niveau " + sel.niv), a, bouton("Vendre (" + Math.floor(sel.vaut * .6) + " or)", () => { or += Math.floor(sel.vaut * .6); T = T.filter(q => q !== sel); sel = null; maj(); }, true)); } else zS.append(...Object.entries(TOURS_D).map(([k, d]) => { const b = h("button", { type: "button", class: "btn small" + (choix === k ? "" : " ghost"), onclick: () => { choix = k; maj(); } }, d.n + " · " + d.prix); return b; })); }
  c.addEventListener("pointermove", (e) => { souris = pos(e); }); c.addEventListener("pointerleave", () => { souris = null; });
  c.addEventListener("pointerdown", (e) => { if (fini) return; const [x, y] = cen(pos(e)), q = T.find(z => z.x === x && z.y === y); if (q) { sel = sel === q ? null : q; return maj(); } if (sel) { sel = null; return maj(); } const d = TOURS_D[choix]; if (!libre(x, y)) return; if (or < d.prix) { st.textContent = "Pas assez d'or pour : " + d.n + "."; return; } or -= d.prix; T.push({ x, y, def: d, niv: 1, cd: 0, vaut: d.prix, a: 0 }); maj(); });
  const blesse = (e, d) => { e.pv -= d; if (e.pv <= 0 && !e.mort) { e.mort = true; or += { norm: 6, vif: 6, gros: 13, chef: 70 }[e.r]; } };
  function pas(dt) {
    if (fini) return; if (file.length) { file.tt -= dt; if (file.tt <= 0) { const e = file.shift(); file.tt = e.dt; E.push(Object.assign(e, { d: 0, max: e.pv, gel: 0 })); } }
    const avant = E.length; E.forEach(e => { e.gel -= dt; e.d += e.v * (e.gel > 0 ? .45 : 1) * dt; const p = sur(e.d); if (!p) { e.mort = true; vies -= e.r === "chef" ? 5 : 1; } else [e.x, e.y] = p; });
    T.forEach(q => { q.cd -= dt; if (q.cd > 0) return; const por = q.def.por * (1 + .08 * (q.niv - 1)), L = E.filter(e => !e.mort && e.x !== undefined && Math.hypot(e.x - q.x, e.y - q.y) < por).sort((a, b) => b.d - a.d)[0]; if (!L) return; q.cd = q.def.cad; q.a = Math.atan2(L.y - q.y, L.x - q.x); const deg = q.def.deg * Math.pow(1.6, q.niv - 1); tirs.push({ x: q.x, y: q.y, X: L.x, Y: L.y, t: .14, col: q.def.col, z: q.def.zone }); if (q.def.zone) E.forEach(e => { if (Math.hypot(e.x - L.x, e.y - L.y) < q.def.zone) blesse(e, deg); }); else blesse(L, deg); if (q.def.gel) E.forEach(e => { if (Math.hypot(e.x - L.x, e.y - L.y) < 40) e.gel = q.def.gel; }); });
    E = E.filter(e => !e.mort); tirs = tirs.filter(o => (o.t -= dt) > 0); if (avant !== E.length) maj();
    if (vies <= 0) { fini = true; st.textContent = "Le château est tombé à la vague " + vague + "." + (best("garde-best", vague) ? " Nouveau record !" : ""); sB.set(store.get("garde-best", 0)); maj(); } else if (avant && !E.length && !file.length) { or += 25 + vague * 3; st.textContent = "Vague " + vague + " repoussée ! +" + (25 + vague * 3) + " or."; maj(); }
  }
  neuf();
  const stop = rafLoop((dt) => {
    t += dt; for (let i = 0; i < vite; i++) pas(dt); for (let x = 0; x < 16; x++) for (let y = 0; y < 10; y++) { g.fillStyle = (x + y) % 2 ? "#5a9a4a" : "#62a551"; g.fillRect(x * 40, y * 40, 40, 40); }
    g.lineJoin = "round"; g.strokeStyle = "#8a6a3f"; g.lineWidth = 34; g.beginPath(); CHEMIN.forEach(p => g.lineTo(...p)); g.stroke(); g.strokeStyle = "#d9b77c"; g.lineWidth = 28; g.stroke();
    if (souris && !fini) { const [x, y] = cen(souris), q = T.find(z => z.x === x && z.y === y), d = q ? q.def : TOURS_D[choix]; if (q || (!sel && libre(x, y))) { g.fillStyle = "rgba(255,255,255,.2)"; rond(g, x, y, d.por * (q ? 1 + .08 * (q.niv - 1) : 1)); if (!q) { g.fillStyle = "rgba(255,255,255,.45)"; g.fillRect(x - 20, y - 20, 40, 40); } } }
    T.forEach(q => { g.fillStyle = sel === q ? "#fff" : "#59617c"; rr(g, q.x - 17, q.y - 17, 34, 34, 7); g.fillStyle = tok(q.def.col); rond(g, q.x, q.y, 12); g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = "#1A2240"; g.fillRect(0, -3.5, 18, 7); g.restore(); g.fillStyle = "#FFD54A"; for (let i = 1; i < q.niv; i++) rond(g, q.x - 16 + i * 8, q.y + 15, 3); });
    E.forEach(e => { if (e.x === undefined) return; const r = { norm: 10, vif: 8, gros: 14, chef: 20 }[e.r], y = e.y - Math.abs(Math.sin(t * e.v / 9)) * 3; g.fillStyle = "#1A2240"; rond(g, e.x, y, r + 1.5); g.fillStyle = e.gel > 0 ? "#9fdcf7" : { norm: "#8d5bd1", vif: "#F08A24", gros: "#4f7a3a", chef: "#c22f3f" }[e.r]; rond(g, e.x, y, r); g.fillStyle = "#fff"; rond(g, e.x - r * .35, y - r * .2, r * .26); rond(g, e.x + r * .35, y - r * .2, r * .26); g.fillStyle = "#1A2240"; g.fillRect(e.x - 13, y - r - 9, 26, 5); g.fillStyle = "#7bd88f"; g.fillRect(e.x - 12, y - r - 8, 24 * Math.max(0, e.pv / e.max), 3); });
    tirs.forEach(o => { g.strokeStyle = tok(o.col); g.lineWidth = 3; g.globalAlpha = o.t / .14; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.X, o.Y); g.stroke(); if (o.z) { g.fillStyle = "#FFB020"; rond(g, o.X, o.Y, o.z * (1 - o.t / .2)); } g.globalAlpha = 1; });
    g.fillStyle = "#6a7797"; rr(g, 62, 372, 56, 28, 4); g.fillStyle = "#1A2240"; rr(g, 80, 382, 20, 18, 6); g.fillStyle = tok("--coral"); g.beginPath(); g.moveTo(90, 352); g.lineTo(108, 359); g.lineTo(90, 366); g.fill(); g.fillRect(88, 352, 3, 22);
    if (fini) overlay(g, W, H, "CHÂTEAU PERDU", "Vague " + vague);
  });
  stage.append(h("div", { class: "stats" }, sV.el, sO.el, sW.el, sB.el), h("div", { class: "canvas-box" }, c), zS, st, h("div", { class: "bar" }, bV, seg([[1, "Vitesse x1"], [3, "x3"]], 1, (v) => { vite = v; }))); return stop;
}

/* ===== Usine à biscuits ===== */
const USINES = [["👵", "Mamie", 15, .2], ["🥣", "Saladier magique", 100, 1], ["🔥", "Four", 1100, 8], ["🏭", "Fabrique", 12000, 47], ["🚜", "Ferme à cookies", 130000, 260], ["🚀", "Fusée à farine", 1.4e6, 1400], ["🌋", "Volcan de chocolat", 2e7, 7800], ["🕳️", "Portail de goûter", 3.3e8, 44000]];
const joli = (n) => { if (n < 1000) return (n < 10 && n % 1 ? n.toFixed(1).replace(".", ",") : String(Math.floor(n))); const U = ["", " mille", " millions", " milliards", " billions", " billiards"]; let k = 0; while (n >= 1000 && k < U.length - 1) { n /= 1000; k++; } return n.toFixed(n < 100 ? 2 : 1).replace(".", ",") + U[k]; };
function mountBiscuits(stage) {
  let s = Object.assign({ n: 0, tot: 0, u: USINES.map(() => 0), clic: 1, or: 0, t: Date.now() }, store.get("biscuits", {})), depuis = 0, bonus = 0, prochain = rand(25, 60); s.u = USINES.map((_, i) => s.u[i] || 0);
  const boost = () => 1 + s.or * .1, prod = () => s.u.reduce((a, k, i) => a + k * USINES[i][3], 0) * boost(), prix = (i) => Math.ceil(USINES[i][2] * Math.pow(1.15, s.u[i])), prixClic = () => Math.ceil(60 * Math.pow(5, s.clic - 1)), parClic = () => (Math.pow(2, s.clic - 1) + prod() * .04) * (bonus > 0 ? 7 : 1), recettes = () => Math.floor(Math.sqrt(s.tot / 1e6));
  const loin = Math.min(8 * 3600, (Date.now() - s.t) / 1000), gagne = loin > 60 ? prod() * loin * .5 : 0; s.n += gagne; s.tot += gagne;
  const nb = h("div", { class: "bis-n" }), par = h("div", { class: "game-help" }), gros = h("button", { type: "button", class: "bis-gros", "aria-label": "Cuire un biscuit" }, "🍪"), zone = h("div", { class: "bis-z" }, gros), L = h("div", { class: "bis-l" }), st = statut(gagne ? "Pendant ton absence, l'usine a cuit " + joli(gagne) + " biscuits." : "Clique le biscuit, puis achète des machines.");
  const gagner = (n) => { s.n += n; s.tot += n; };
  gros.addEventListener("pointerdown", (e) => { const n = parClic(); gagner(n); const r = zone.getBoundingClientRect(), p = h("span", { class: "bis-p", style: "left:" + (e.clientX - r.left + rand(-12, 12)) + "px;top:" + (e.clientY - r.top) + "px" }, "+" + joli(n)); zone.append(p); setTimeout(() => p.remove(), 800); maj(); });
  gros.addEventListener("click", (e) => { if (e.detail === 0) { gagner(parClic()); maj(); } });
  const lignes = USINES.map(([em, nom], i) => { const a = h("small"), k = h("b"), b = h("button", { type: "button", onclick: () => { const p = prix(i); if (s.n >= p) { s.n -= p; s.u[i]++; maj(); garder(); } } }, h("span", { class: "bis-e" }, em), h("span", { class: "bis-t" }, h("strong", {}, nom), a), k); return { b, a, k }; });
  const clicA = h("small"), clicB = h("button", { type: "button", onclick: () => { const p = prixClic(); if (s.n >= p) { s.n -= p; s.clic++; maj(); garder(); } } }, h("span", { class: "bis-e" }, "👆"), h("span", { class: "bis-t" }, h("strong", {}, "Doigts plus forts"), clicA), h("b", {}, "")); L.append(clicB, ...lignes.map(l => l.b));
  const secret = bouton("", () => { const r = recettes(); if (r <= s.or) return; s = { n: 0, tot: s.tot, u: USINES.map(() => 0), clic: 1, or: r, t: Date.now() }; st.textContent = "Nouvelle usine ! Tes " + r + " recettes secrètes donnent +" + r * 10 + " % pour toujours."; maj(); garder(); }, true);
  function maj() {
    nb.textContent = joli(s.n) + " biscuits"; par.textContent = joli(prod() * (bonus > 0 ? 7 : 1)) + " par seconde · " + joli(parClic()) + " par clic" + (s.or ? " · " + s.or + " recette" + (s.or > 1 ? "s" : "") + " secrète" + (s.or > 1 ? "s" : "") : "") + (bonus > 0 ? " · FOLIE x7 (" + Math.ceil(bonus) + " s)" : "");
    clicA.textContent = joli(prixClic()) + " biscuits · clic x2"; clicB.lastChild.textContent = String(s.clic); clicB.disabled = s.n < prixClic(); lignes.forEach((l, i) => { l.b.hidden = i > 1 && !s.u[i] && !s.u[i - 1] && s.n < USINES[i][2] * .6; l.a.textContent = joli(prix(i)) + " biscuits · +" + joli(USINES[i][3] * boost()) + "/s"; l.k.textContent = String(s.u[i]); l.b.disabled = s.n < prix(i); });
    const r = recettes(); secret.hidden = r <= s.or; secret.textContent = "Tout recommencer avec " + r + " recette" + (r > 1 ? "s" : "") + " secrète" + (r > 1 ? "s" : "") + " (+" + r * 10 + " %)";
  }
  const garder = () => { s.t = Date.now(); store.set("biscuits", s); };
  function dore() { const b = h("button", { type: "button", class: "bis-or", "aria-label": "Biscuit doré", style: "left:" + rand(8, 82) + "%;top:" + rand(5, 70) + "%" }, "🌟"); const f = setTimeout(() => b.remove(), 9000); b.addEventListener("pointerdown", () => { clearTimeout(f); b.remove(); if (Math.random() < .5) { bonus = 20; st.textContent = "Folie ! Tout est multiplié par 7 pendant 20 secondes."; } else { const n = Math.max(30, prod() * 90); gagner(n); st.textContent = "Biscuit doré : +" + joli(n) + " !"; } maj(); }); zone.append(b); }
  const stop = rafLoop((dt) => { gagner(prod() * dt * (bonus > 0 ? 7 : 1)); if (bonus > 0) bonus -= dt; depuis += dt; prochain -= dt; if (prochain <= 0) { prochain = rand(45, 110); dore(); } if (depuis > .2) { depuis = 0; maj(); } }), auto = setInterval(garder, 5000);
  stage.append(nb, par, zone, st, L, h("div", { class: "bar" }, secret)); maj(); return () => { stop(); clearInterval(auto); garder(); };
}

document.head.append(h("style", {}, `
.fus { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px; width: min(100%, 400px); background: var(--board); padding: 10px; border-radius: 16px; touch-action: none; user-select: none; outline-offset: 4px; } .fus span { aspect-ratio: 1; border-radius: 10px; background: var(--board-dim); display: grid; place-items: center; font-family: var(--f-display); font-size: clamp(1rem, 6vw, 1.75rem); color: #1A2240; }
.fus .f1 { background: #F5F1E6; } .fus .f2 { background: #FFE3A8; } .fus .f3 { background: #FFC659; } .fus .f4 { background: #FF9F4A; } .fus .f5 { background: #FF7A5C; } .fus .f6 { background: #F0507E; } .fus .f7 { background: #C15BE0; } .fus .f8 { background: #9A7BFF; } .fus .f9 { background: #5AA7FF; } .fus .f10 { background: #35CFC0; } .fus .f11, .fus .f12 { background: #FFD93B; box-shadow: 0 0 18px #FFD93B; } @keyframes fus-nv { from { transform: scale(.2); } } @keyframes fus-fu { 50% { transform: scale(1.16); } } .fus .nv { animation: fus-nv .16s; } .fus .fu { animation: fus-fu .18s; } @media (prefers-reduced-motion: reduce) { .fus span { animation: none !important; } }
.fio { display: flex; flex-wrap: wrap; gap: 16px 14px; justify-content: center; max-width: 520px; padding: 14px 0; } .fio button { width: 50px; height: 164px; border: 3px solid var(--hard); border-top-width: 0; border-radius: 4px 4px 24px 24px; background: var(--bg); display: flex; flex-direction: column-reverse; overflow: hidden; padding: 0 0 0; transition: transform .12s; } .fio button i { height: 36px; flex: none; } .fio .sel { transform: translateY(-13px); box-shadow: 0 8px 0 -2px var(--sun); } .fio .ok { box-shadow: 0 0 0 3px var(--teal); }
.reu { width: 100%; max-width: 640px; background: #1d6b4a; border: 3px solid var(--hard); border-radius: 14px; padding: 10px; min-height: 380px; user-select: none; } .reu-h, .reu-t { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; } .reu-t { margin-top: 12px; align-items: start; } .reu-t > div { display: flex; flex-direction: column; } .ca { width: 100%; aspect-ratio: 5 / 7; border: 1.5px solid #1A2240; border-radius: 7px; background: #fff; padding: 0; position: relative; display: block; min-width: 0; } .ca span { position: absolute; left: 4px; top: 3px; font-size: clamp(.62rem, 2.5vw, .95rem); font-weight: 700; line-height: 1.05; text-align: center; } .ca b { position: absolute; right: 5px; bottom: 2px; font-size: clamp(1rem, 5vw, 2rem); line-height: 1; font-weight: 400; } .ca.rg { color: #c9283a; } .ca.nr { color: #1A2240; } .ca.vide { background: rgba(255,255,255,.1); border: 2px dashed rgba(255,255,255,.4); } .ca.dos { background: repeating-linear-gradient(45deg, #7354EA 0 6px, #5b3fd0 6px 12px); } .ca.sel { outline: 3px solid var(--sun); outline-offset: -1px; } .reu-t .ca + .ca { margin-top: -98%; } .reu-t .ca.dos + .ca { margin-top: -120%; }
.ngr { display: grid; gap: 2px; width: min(100%, 520px); justify-content: center; touch-action: none; user-select: none; } .ngr button { aspect-ratio: 1; min-width: 0; border: 0; border-radius: 4px; background: var(--line); padding: 0; position: relative; } .ngr .pl { background: var(--violet); } .ngr .cr::after { content: "✕"; position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); font-size: .8rem; } .ngr .ic { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; line-height: 1.15; } .ngr .il { display: flex; justify-content: flex-end; align-items: center; gap: 6px; padding-right: 7px; } .ngr b { font-size: .95rem; } .ngr .ok { opacity: .35; } .ngr.fini .pl { background: var(--teal); } .ngr.fini .cr::after { content: ""; }
.lum { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; width: min(100%, 370px); background: var(--board); padding: 12px; border-radius: 16px; } .lum button { aspect-ratio: 1; min-width: 0; border: 0; border-radius: 12px; background: var(--board-dim); transition: background .12s; } .lum .on { background: #FFD93B; box-shadow: 0 0 16px #FFD93B; }
.bis-n { font-family: var(--f-display); font-size: clamp(1.4rem, 6vw, 2.2rem); text-align: center; } .bis-z { position: relative; width: 100%; max-width: 520px; display: grid; place-items: center; overflow: hidden; } .bis-gros { font-size: 8.5rem; line-height: 1.15; border: 0; background: none; padding: 0 18px; touch-action: manipulation; user-select: none; -webkit-user-select: none; transition: transform .06s; } .bis-gros:active { transform: scale(.92); } .bis-p { position: absolute; font-weight: 800; pointer-events: none; animation: bis-m .8s forwards; } @keyframes bis-m { to { transform: translateY(-70px); opacity: 0; } } .bis-or { position: absolute; font-size: 2.6rem; border: 0; background: none; z-index: 2; }
.bis-l { width: 100%; max-width: 520px; display: grid; gap: 7px; } .bis-l button { display: flex; align-items: center; gap: 12px; border: 2px solid var(--hard); border-radius: 12px; background: var(--surface); color: var(--ink); padding: 7px 14px; text-align: left; } .bis-l button:disabled { opacity: .5; } .bis-l button[hidden] { display: none; } .bis-e { font-size: 1.7rem; } .bis-t { flex: 1; display: flex; flex-direction: column; } .bis-l b { font-family: var(--f-display); font-weight: 400; font-size: 1.3rem; }
`));

/* ===== Fiches ===== */
const emo = (L) => (g) => { g.textAlign = "center"; g.textBaseline = "middle"; L.forEach(([e, x, y, s]) => { g.font = s + "px sans-serif"; g.fillStyle = "#fff"; g.fillText(e, x, y); }); };
[
  { id: "fusion", title: "Fusion", genre: "Réflexion", color: "--sun", tags: ["Chiffres", "Record"], mount: mountFusion, desc: "Fais glisser les cases et fusionne les nombres pareils jusqu'à 2 048.", help: "Flèches, Z Q S D ou glissement du doigt : toutes les cases partent dans ce sens. Deux cases pareilles qui se touchent s'additionnent.", drawArt: (g) => { [["2", "#F5F1E6"], ["8", "#FFC659"], ["64", "#F0507E"], ["512", "#5AA7FF"]].forEach(([n, c], i) => { g.fillStyle = c; rr(g, 26 + i * 64, 32, 56, 56, 10); g.fillStyle = "#1A2240"; g.font = (n.length > 2 ? 19 : 25) + "px " + tok("--f-display"); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, 54 + i * 64, 62); }); } },
  { id: "blocs", title: "Blocs à caser", genre: "Réflexion", color: "--violet", tags: ["Tactile", "Record"], mount: mountBlocs, desc: "Pose les blocs sur la grille et remplis des lignes pour faire de la place. Enchaîne les séries.", help: "Fais glisser un des trois blocs sur la grille. Une ligne ou une colonne complète disparaît. Plusieurs d'un coup, ou plusieurs fois de suite, rapportent bien plus.", drawArt: (g) => { const p = ["..12...", "3.12255", "3412255", "3444666"]; p.forEach((l, y) => [...l].forEach((c, x) => { if (c !== ".") { g.fillStyle = tok(BC[c - 1]); rr(g, 58 + x * 27, 6 + y * 27, 25, 25, 5); } })); } },
  { id: "oiseau", title: "Drôle d'oiseau", genre: "Arcade", color: "--sun", tags: ["Une touche", "Record"], mount: mountOiseau, desc: "Bats des ailes au bon moment pour passer entre les tuyaux. Simple à comprendre, dur à lâcher.", help: "Espace, clic ou toucher pour battre des ailes. Les passages deviennent de plus en plus étroits.", drawArt: (g, W, H) => { g.fillStyle = "#8fd3f4"; g.fillRect(0, 0, W, H); [[190, 0, 38], [190, 88, 40], [265, 0, 20], [265, 66, 60]].forEach(([x, y, l]) => { g.fillStyle = "#1A2240"; g.fillRect(x - 2, y, 38, l); g.fillStyle = "#3fae5a"; g.fillRect(x, y, 34, l); }); g.fillStyle = "#1A2240"; rond(g, 95, 60, 25); g.fillStyle = "#F2B41F"; rond(g, 95, 60, 22); g.fillStyle = "#fff"; rond(g, 104, 53, 8); g.fillStyle = "#1A2240"; rond(g, 107, 53, 3.5); g.fillStyle = "#EE5A40"; g.beginPath(); g.moveTo(112, 58); g.lineTo(134, 65); g.lineTo(112, 71); g.fill(); } },
  { id: "renard", title: "Cours, renard !", genre: "Arcade", color: "--coral", tags: ["Course sans fin", "Record"], mount: mountRenard, desc: "Un renard pressé, des souches, des rochers et des chouettes. Va le plus loin possible.", help: "Espace ou flèche haut pour sauter, encore une fois en l'air pour un double saut. Flèche bas pour te baisser sous les chouettes. Ça accélère !", drawArt: (g, W, H) => { g.fillStyle = "#ffe2b8"; g.fillRect(0, 0, W, H); g.fillStyle = "#ffb65c"; rond(g, 240, 32, 20); g.fillStyle = "#6b8f3c"; g.fillRect(0, 96, W, 24); emo([["🦊", 90, 66, 54], ["🪨", 215, 82, 36]])(g); } },
  { id: "fioles", title: "Fioles", genre: "Réflexion", color: "--pink", tags: ["Niveaux", "Sans chrono"], mount: mountFioles, desc: "Verse les couleurs de fiole en fiole jusqu'à ce que chacune n'en contienne qu'une.", help: "Clique la fiole de départ, puis celle d'arrivée. On ne peut verser que sur la même couleur, ou dans une fiole vide. Les niveaux ajoutent des couleurs.", drawArt: (g) => { [[0, 1, 2, 1], [2, 0, 0, 3], [1, 3, 2], [3]].forEach((f, i) => { const x = 60 + i * 50; g.fillStyle = "#fff"; rr(g, x - 2, 10, 36, 102, 14); g.fillStyle = tok("--board"); rr(g, x, 8, 32, 101, 13); f.forEach((q, k) => { g.fillStyle = LIQ[q]; rr(g, x + 1, 84 - k * 23, 30, 23, k ? 0 : 10); }); }); } },
  { id: "reussite", title: "Réussite", genre: "Cartes", color: "--teal", tags: ["Classique", "Sans chrono"], mount: mountReussite, desc: "Le solitaire aux cartes de toujours : range les quatre familles de l'as au roi.", help: "Dans les colonnes, on pose en descendant et en alternant rouge et noir. Seul un roi va dans une colonne vide. En haut à droite, chaque famille monte de l'as au roi. Clique la carte puis sa destination, ou double-clique pour la monter.", drawArt: (g, W, H) => { g.fillStyle = "#1d6b4a"; g.fillRect(0, 0, W, H); [["R", "♠", "#1A2240"], ["D", "♥", "#c9283a"], ["V", "♣", "#1A2240"], ["10", "♦", "#c9283a"]].forEach(([v, e, c], i) => { g.save(); g.translate(75 + i * 50, 66); g.rotate((i - 1.5) * .13); g.fillStyle = "#1A2240"; rr(g, -29, -43, 58, 86, 7); g.fillStyle = "#fff"; rr(g, -27, -41, 54, 82, 6); g.fillStyle = c; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 17px " + tok("--f-body"); g.fillText(v, -15, -28); g.font = "32px 'DejaVu Sans', sans-serif"; g.fillText(e, 0, 8); g.restore(); }); } },
  { id: "image", title: "Image cachée", genre: "Réflexion", color: "--violet", tags: ["Logique", "15 images"], mount: mountImage, desc: "Des chiffres au bord de la grille, une image dedans. Remplis les bonnes cases pour la faire apparaître.", help: "« 3 1 » veut dire : un groupe de 3 cases pleines, au moins un vide, puis 1 case. Clic pour remplir, clic droit (ou le bouton) pour marquer une case vide. Tu peux glisser.", drawArt: (g) => { IMG["Envahisseur"].split(",").forEach((l, y) => [...l].forEach((c, x) => { g.fillStyle = tok(c === "1" ? "--violet" : "--board-dim"); rr(g, 74 + x * 14, 5 + y * 14, 12, 12, 3); })); } },
  { id: "lumieres", title: "Lumières", genre: "Réflexion", color: "--sun", tags: ["Niveaux", "Logique"], mount: mountLumieres, desc: "Éteins toute la grille, mais chaque interrupteur change aussi ses voisins.", help: "Un appui inverse la lampe et ses voisines du haut, du bas, de gauche et de droite. Il y a toujours une solution.", drawArt: (g) => { for (let i = 0; i < 24; i++) { const on = [1, 6, 7, 10, 13, 14, 20].includes(i); g.fillStyle = on ? "#FFD93B" : tok("--board-dim"); if (on) { g.shadowColor = "#FFD93B"; g.shadowBlur = 12; } rr(g, 34 + (i % 8) * 30, 16 + Math.floor(i / 8) * 31, 25, 25, 7); g.shadowBlur = 0; } } },
  { id: "golf", title: "Mini-golf", genre: "Sport", color: "--teal", tags: ["9 trous", "Record"], mount: mountGolf, desc: "Neuf trous avec des murs, du sable, de l'eau et des moulins. Finis en un minimum de coups.", help: "Pose la souris ou le doigt n'importe où, tire en arrière comme un élastique, puis lâche. Le sable freine, l'eau coûte un coup.", drawArt: (g, W, H) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 3; y++) { g.fillStyle = (x + y) % 2 ? "#4ba35d" : "#53ae66"; g.fillRect(x * 40, y * 40, 40, 40); } g.fillStyle = "#b8793a"; rr(g, 140, 0, 16, 72, 3); g.fillStyle = "#3f9fe0"; rr(g, 170, 80, 70, 30, 12); g.fillStyle = "#12331b"; rond(g, 250, 50, 10); g.fillStyle = "#fff"; g.fillRect(249, 12, 3, 38); rond(g, 55, 82, 9); g.fillStyle = tok("--coral"); g.beginPath(); g.moveTo(252, 10); g.lineTo(276, 19); g.lineTo(252, 28); g.fill(); } },
  { id: "garde", title: "Tour de garde", genre: "Réflexion", color: "--coral", tags: ["Défense", "Vagues sans fin"], mount: mountGarde, desc: "Place des archers, des canons et des tours de glace pour arrêter des vagues de monstres.", help: "Choisis une tour, clique l'herbe pour la poser, puis lance la vague. Clique une tour posée pour l'améliorer ou la vendre. Un chef arrive toutes les 5 vagues.", drawArt: (g, W, H) => { g.fillStyle = "#5a9a4a"; g.fillRect(0, 0, W, H); g.strokeStyle = "#d9b77c"; g.lineWidth = 26; g.beginPath(); g.moveTo(-10, 85); g.lineTo(150, 85); g.lineTo(150, 35); g.lineTo(310, 35); g.stroke(); [["--coral", 105, 38], ["--sky", 200, 85]].forEach(([c, x, y]) => { g.fillStyle = "#59617c"; rr(g, x - 19, y - 19, 38, 38, 8); g.fillStyle = tok(c); rond(g, x, y, 13); g.fillStyle = "#1A2240"; g.fillRect(x, y - 4, 21, 8); }); ["#8d5bd1", "#F08A24", "#8d5bd1"].forEach((c, i) => { g.fillStyle = "#1A2240"; rond(g, 30 + i * 40, 84, 12); g.fillStyle = c; rond(g, 30 + i * 40, 84, 10); }); } },
  { id: "biscuits", title: "Usine à biscuits", genre: "Arcade", color: "--sun", tags: ["Clics", "Continue sans toi"], mount: mountBiscuits, desc: "Clique un biscuit, puis un million. Achète des mamies, des fours et un volcan de chocolat.", help: "Chaque clic cuit des biscuits, et les machines en cuisent toutes seules, même quand tu fermes la page (jusqu'à 8 heures, à moitié vitesse). Attrape les étoiles dorées.", drawArt: emo([["🍪", 80, 62, 74], ["👵", 160, 40, 36], ["🏭", 215, 78, 42], ["🚀", 260, 34, 34]]) }
].forEach(x => S.register(Object.assign({ players: ["solo"] }, x)));
S.lib.imagesCachees = IMG;
})();
