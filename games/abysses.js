/* Traîtres des Abysses : écran du jeu (carte, plongeurs, tâches, réunions), avec des ordis ou en ligne. */
(function () {
"use strict";
const S = window.SDJ, R = window.SDJ_REGLES && window.SDJ_REGLES.abysses;
if (!S || !S.reseau || !S.lib || !R) return;
const { h, seg, store, makeCanvas } = S;
const { keyState, touchPads, badWord } = S.lib;
const VW = 760, VH = 460;
const COUL = R.COULEURS;
const nomCouleur = (i) => i >= 0 ? COUL[i][0] : "Base";

document.head.append(h("style", {}, `
.ab { width: 100%; max-width: 780px; display: flex; flex-direction: column; gap: 8px; align-items: center; }
.ab-ecran { position: relative; width: 100%; max-width: ${VW}px; }
.ab-ecran canvas { width: 100%; display: block; border-radius: 14px; border: 2px solid var(--hard); touch-action: none; }
.ab-calque { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 10px; border-radius: 14px; }
.ab-calque[hidden] { display: none !important; }
.ab-boite { background: var(--surface); color: var(--ink); border: 2px solid var(--hard); border-radius: 14px; box-shadow: 4px 4px 0 var(--hard); padding: 14px; max-width: 560px; width: 100%; max-height: 100%; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
.ab-boite h3 { margin: 0; font-family: var(--f-display); font-weight: 400; font-size: 1.2rem; text-align: center; }
.ab-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.ab-actions button { min-width: 110px; }
.ab-actions button.rouge { background: var(--coral); border-color: var(--coral); }
.ab-votes { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
.ab-votes button { display: flex; align-items: center; gap: 6px; border: 2px solid var(--hard); border-radius: 10px; padding: 6px 8px; background: var(--bg); color: var(--ink); font-weight: 700; text-align: left; }
.ab-votes button:disabled { opacity: .55; }
.ab-votes button.mort { text-decoration: line-through; }
.ab-votes button.choisi { box-shadow: 0 0 0 3px var(--sun); }
.ab-pion { display: inline-block; vertical-align: middle; width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--hard); flex: none; }
.ab-msgs { max-height: 130px; overflow-y: auto; font-size: .9rem; display: flex; flex-direction: column; gap: 2px; border-top: 1px solid var(--line); padding-top: 6px; }
.ab-msgs .fant { opacity: .65; font-style: italic; }
.ab-ligne { display: flex; gap: 6px; }
.ab-ligne input { flex: 1; min-width: 0; border: 2px solid var(--hard); border-radius: 10px; padding: 6px 9px; font: inherit; background: var(--bg); color: var(--ink); }
.ab-mini { display: grid; place-items: center; gap: 10px; }
.ab-mini .zone { position: relative; width: 260px; height: 180px; border-radius: 12px; background: #0d2a47; border: 2px solid var(--hard); }
.ab-mini .bulle { position: absolute; width: 40px; height: 40px; border-radius: 50%; border: 2px solid #bfe9ff; background: radial-gradient(circle at 35% 30%, #fff8, #5ac8ff55); }
.ab-mini .num { display: grid; grid-template-columns: repeat(5, 48px); gap: 6px; }
.ab-mini .num button { height: 48px; border-radius: 10px; border: 2px solid var(--hard); font-family: var(--f-display); font-size: 1.2rem; background: var(--bg); color: var(--ink); }
.ab-mini .num button.ok { background: var(--teal); color: #fff; }
.ab-mini .jauge { width: 240px; height: 18px; border: 2px solid var(--hard); border-radius: 9px; overflow: hidden; background: var(--bg); }
.ab-mini .jauge i { display: block; height: 100%; width: 0; background: var(--teal); }
`));

/* ---------- Dessin ---------- */
function plongeur(ctx, x, y, col, opts) {
  opts = opts || {};
  const dir = opts.dir || 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  if (opts.fantome) ctx.globalAlpha = .45;
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(0, 15, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
  // Bouteille sur le dos.
  ctx.fillStyle = "#9aa7b8"; ctx.strokeStyle = "#0b1224"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-17, -6, 8, 16, 3); ctx.fill(); ctx.stroke();
  // Palmes.
  if (!opts.fantome) { ctx.fillStyle = "#0b1224"; ctx.beginPath(); ctx.ellipse(-5 + (opts.pas || 0), 14, 6, 3, 0, 0, Math.PI * 2); ctx.ellipse(6 - (opts.pas || 0), 14, 6, 3, 0, 0, Math.PI * 2); ctx.fill(); }
  // Corps.
  ctx.fillStyle = col; ctx.beginPath();
  if (opts.fantome) { ctx.moveTo(-11, 12); ctx.lineTo(-11, 0); ctx.arc(0, 0, 11, Math.PI, 0); ctx.lineTo(11, 12); for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(8 - i * 5.5, 7, 5.5 - i * 5.5, 12); }
  else ctx.roundRect(-11, -8, 22, 22, 9);
  ctx.fill(); ctx.stroke();
  // Casque en verre.
  ctx.fillStyle = "#cfefff"; ctx.beginPath(); ctx.arc(2, -11, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#3a6f9a"; ctx.beginPath(); ctx.arc(4, -10, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, -15, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function corps(ctx, x, y, col, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = col; ctx.strokeStyle = "#0b1224"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-14, -2, 24, 13, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#cfefff"; ctx.beginPath(); ctx.arc(14, 4, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(15, 5); ctx.lineTo(12, 9); ctx.moveTo(15, 5); ctx.lineTo(19, 3); ctx.stroke();
  ctx.fillStyle = "rgba(200,240,255,.7)";
  for (let i = 0; i < 3; i++) { const p = ((t / 1400) + i / 3) % 1; ctx.beginPath(); ctx.arc(14 + Math.sin(p * 9 + i) * 4, 2 - p * 34, 2 + i * .6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
function decor(ctx, t) {
  ctx.fillStyle = "#04101f"; ctx.fillRect(0, 0, R.W, R.H);
  ctx.fillStyle = "rgba(90,170,255,.05)";
  for (let i = 0; i < 6; i++) { const x = (i * 300 + t / 40) % (R.W + 300) - 150; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 120, 0); ctx.lineTo(x - 80, R.H); ctx.lineTo(x - 200, R.H); ctx.fill(); }
  const zone = (z, teinte) => {
    ctx.fillStyle = "#0b1730"; ctx.fillRect(z.x - 8, z.y - 8, z.w + 16, z.h + 16);
  };
  R.SALLES.forEach(z => zone(z)); R.COULOIRS.forEach(z => zone(z));
  R.COULOIRS.forEach(z => { ctx.fillStyle = "#33415e"; ctx.fillRect(z.x, z.y, z.w, z.h); });
  R.SALLES.forEach(z => {
    ctx.fillStyle = z.teinte; ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.strokeStyle = "rgba(255,255,255,.06)"; ctx.lineWidth = 1;
    for (let x = z.x + 40; x < z.x + z.w; x += 40) { ctx.beginPath(); ctx.moveTo(x, z.y); ctx.lineTo(x, z.y + z.h); ctx.stroke(); }
    for (let y = z.y + 40; y < z.y + z.h; y += 40) { ctx.beginPath(); ctx.moveTo(z.x, y); ctx.lineTo(z.x + z.w, y); ctx.stroke(); }
  });
  R.COULOIRS.forEach(z => { ctx.fillStyle = "rgba(255,255,255,.05)"; for (let i = 0; i < Math.max(z.w, z.h); i += 30) { if (z.w > z.h) ctx.fillRect(z.x + i, z.y + z.h / 2 - 2, 14, 4); else ctx.fillRect(z.x + z.w / 2 - 2, z.y + i, 4, 14); } });
  R.SALLES.forEach(z => {
    ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.font = "16px " + S.tok("--f-display"); ctx.textAlign = "center";
    ctx.fillText(z.nom.toUpperCase(), z.x + z.w / 2, z.y + 24);
  });
  // Hublots de l'aquarium.
  const aq = R.SALLES.find(z => z.nom === "Aquarium");
  ctx.fillStyle = "rgba(60,200,220,.25)"; ctx.beginPath(); ctx.arc(aq.x + 70, aq.y + 110, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f08a24"; const fx = aq.x + 70 + Math.sin(t / 700) * 18; ctx.beginPath(); ctx.ellipse(fx, aq.y + 108, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
}
function console_(ctx, s, mienne, faite, pres, t) {
  ctx.save(); ctx.translate(s.x, s.y);
  if (mienne && !faite) { ctx.fillStyle = "rgba(255,210,60," + (.25 + .15 * Math.sin(t / 250)) + ")"; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#1b2440"; ctx.strokeStyle = "#0b1224"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-13, -11, 26, 22, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = faite ? "#2ec4b4" : mienne ? "#ffd23c" : "#5a6a8f"; ctx.fillRect(-8, -6, 16, 8);
  if (pres) { ctx.fillStyle = "#fff"; ctx.font = "600 13px " + S.tok("--f-body"); ctx.textAlign = "center"; ctx.fillText(s.nom, 0, -18); }
  ctx.restore();
}

/* ---------- Mini-jeux des tâches ---------- */
function miniJeu(type, fini) {
  const el = h("div", { class: "ab-mini" });
  if (type === "maintenir") {
    const jauge = h("div", { class: "jauge" }, h("i")), b = h("button", { class: "btn", type: "button" }, "Maintenir appuyé");
    let t0 = 0, raf = 0;
    const tourne = () => { const p = Math.min(1, (performance.now() - t0) / 2000); jauge.firstChild.style.width = p * 100 + "%"; if (p >= 1) { fini(); return; } raf = requestAnimationFrame(tourne); };
    const go = (e) => { e.preventDefault(); t0 = performance.now(); raf = requestAnimationFrame(tourne); };
    const stop = () => { cancelAnimationFrame(raf); jauge.firstChild.style.width = "0"; };
    b.addEventListener("pointerdown", go); ["pointerup", "pointerleave", "pointercancel"].forEach(t => b.addEventListener(t, stop));
    el.append(jauge, b, h("small", {}, "Garde le bouton enfoncé jusqu'au bout."));
  } else if (type === "ordre") {
    let attendu = 1;
    const nums = [1, 2, 3, 4, 5].sort(() => Math.random() - .5);
    const grille = h("div", { class: "num" });
    nums.forEach(n => {
      const b = h("button", { type: "button" }, String(n));
      b.addEventListener("click", () => {
        if (n === attendu) { b.classList.add("ok"); attendu++; if (attendu > 5) fini(); }
        else { attendu = 1; grille.querySelectorAll("button").forEach(x => x.classList.remove("ok")); }
      });
      grille.append(b);
    });
    el.append(grille, h("small", {}, "Touche les nombres de 1 à 5, dans l'ordre."));
  } else {
    const zone = h("div", { class: "zone" });
    let reste = 6;
    for (let i = 0; i < 6; i++) {
      const b = h("button", { type: "button", class: "bulle", "aria-label": "Bulle", style: "left:" + (10 + Math.random() * 200) + "px;top:" + (10 + Math.random() * 125) + "px" });
      b.addEventListener("click", () => { b.remove(); if (--reste === 0) fini(); });
      zone.append(b);
    }
    el.append(zone, h("small", {}, "Éclate toutes les bulles."));
  }
  return el;
}

/* ---------- Contrôleur d'une partie (local ou en ligne) ---------- */
function demarrer(zone, ctx) {
  const box = h("div", { class: "ab" });
  const { c, ctx: g } = makeCanvas(VW, VH);
  const calque = h("div", { class: "ab-calque", hidden: "" });
  const ecran = h("div", { class: "ab-ecran" }, c, calque);
  const bUse = h("button", { class: "btn", type: "button" }, "Utiliser (E)");
  const bSig = h("button", { class: "btn rouge", type: "button" }, "Signaler (R)");
  const bTue = h("button", { class: "btn rouge", type: "button" }, "Éliminer (X)");
  const bSab = h("button", { class: "btn ghost", type: "button" }, "Couper la lumière (F)");
  const actions = h("div", { class: "ab-actions" }, bUse, bSig, bTue, bSab);
  const info = h("div", { class: "status", "aria-live": "polite" });
  const pads = touchPads();
  pads.set([{ name: "Bouger", col: "--sky", up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }]);
  box.append(ecran, actions, info, pads.el);
  zone.append(box);
  const keys = keyState({ ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d", q: "l", a: "l", d: "r", z: "u", w: "u", s: "d" });
  let v = null, moi = { x: 0, y: 0, corr: -1, dir: 1, pas: 0 }, envoiA = 0, dernierEnvoi = "", tache = null, calqueCle = "", raf = 0, vivant = true;
  const autres = new Map();
  const messages = []; let nMsgVus = 0;
  if (ctx.surChat) ctx.surChat((m) => { messages.push({ de: m.pseudo, txt: m.txt }); if (calqueCle.startsWith("reunion")) majMessages(); });

  const estProche = (p, d) => v && Math.hypot(p.x - moi.x, p.y - moi.y) <= d;
  function cible() {
    if (!v || v.moi.role !== "saboteur" || !v.moi.vivant) return null;
    let best = null, bd = R.PORTEE_TUER;
    v.autres.forEach(o => { const d = Math.hypot(o.x - moi.x, o.y - moi.y); const l = v.liste.find(x => x.id === o.id); if (o.vivant && (!l || l.role !== "saboteur") && d <= bd) { bd = d; best = o; } });
    return best;
  }
  function corpsProche() { return v && v.moi.vivant ? v.corps.find(k => estProche(k, R.PORTEE_SIGNAL)) : null; }
  function usage() {
    if (!v || v.phase !== "jeu") return null;
    if (v.moi.vivant && v.lumiere && estProche(R.PANNEAU, R.PORTEE_USAGE)) return { nom: "Réparer la lumière", go: () => ctx.envoyer({ t: "reparer" }) };
    const t = v.moi.taches.find(x => !x.fait && estProche(R.STATIONS.find(s => s.id === x.s), R.PORTEE_USAGE));
    if (t) { const s = R.STATIONS.find(x => x.id === t.s); return { nom: s.nom, go: () => ouvrirTache(s) }; }
    if (v.moi.vivant && v.moi.urgences > 0 && estProche(R.CLOCHE, R.PORTEE_USAGE)) return { nom: "Sonner la cloche", go: () => ctx.envoyer({ t: "urgence" }) };
    return null;
  }
  function ouvrirTache(s) {
    if (tache) return;
    tache = { s: s.id, t: performance.now() };
    ctx.envoyer({ t: "debut", s: s.id });
    calqueCle = "tache";
    calque.textContent = "";
    calque.hidden = false;
    const fermer = h("button", { class: "btn ghost small", type: "button", onclick: () => { tache = null; calque.hidden = true; calqueCle = ""; } }, "Fermer");
    calque.append(h("div", { class: "ab-boite" }, h("h3", {}, s.nom), miniJeu(s.type, () => {
      const attente = Math.max(0, 1400 - (performance.now() - tache.t));
      setTimeout(() => { if (tache && tache.s === s.id) ctx.envoyer({ t: "tache", s: s.id }); tache = null; calque.hidden = true; calqueCle = ""; }, attente);
    }), fermer));
  }
  bUse.addEventListener("click", () => { const u = usage(); if (u) u.go(); });
  bSig.addEventListener("click", () => { const k = corpsProche(); if (k) ctx.envoyer({ t: "signaler", id: k.id }); });
  bTue.addEventListener("click", () => { const o = cible(); if (o && !v.moi.recharge) ctx.envoyer({ t: "tuer", id: o.id }); });
  bSab.addEventListener("click", () => ctx.envoyer({ t: "saboter" }));
  const touches = (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "e") bUse.click(); else if (k === "r") bSig.click(); else if (k === "x") bTue.click(); else if (k === "f") bSab.click();
  };
  document.addEventListener("keydown", touches);

  /* ----- Calques : intro, réunion, éjection, fin ----- */
  function pion(i) { return h("span", { class: "ab-pion", style: "background:" + (i >= 0 ? COUL[i][1] : "#888") }); }
  let msgsEl = null;
  function majMessages() {
    if (!msgsEl) return;
    msgsEl.textContent = "";
    (v.messages || []).forEach(m => msgsEl.append(h("div", { class: m.mort ? "fant" : "" }, pion(m.couleur), " ", h("b", {}, m.de + " : "), m.txt)));
    messages.forEach(m => msgsEl.append(h("div", {}, h("b", {}, m.de + " : "), m.txt)));
    msgsEl.scrollTop = 1e6;
  }
  function zoneChat() {
    msgsEl = h("div", { class: "ab-msgs", "aria-live": "polite" });
    const inp = h("input", { type: "text", maxlength: "140", placeholder: ctx.enLigne ? "Écrire aux autres" : "Écrire (les ordis lisent « Je vote Rouge »)" });
    const env = () => {
      const t = inp.value.trim(); if (!t) return; inp.value = "";
      if (ctx.enLigne) ctx.chat(t);
      else if (badWord(t)) messages.push({ de: "Base", txt: "Message bloqué par le filtre." });
      else { ctx.dire(t); }
      majMessages();
    };
    inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") env(); });
    majMessages();
    return h("div", {}, msgsEl, h("div", { class: "ab-ligne" }, inp, h("button", { class: "btn ghost small", type: "button", onclick: env }, "Envoyer")));
  }
  function majCalque() {
    const cle = v.phase === "intro" ? "intro" : v.phase === "reunion" ? "reunion-" + (v.reunion.monVote || "") + "-" + v.reunion.aVote.length : v.phase === "ejection" ? "ejection" : v.phase === "fin" ? "fin" : (tache ? "tache" : "");
    if (v.phase === "reunion" || v.phase === "ejection") { const tm = calque.querySelector(".ab-temps"); if (tm) tm.textContent = v.reste + " s"; }
    if (v.phase === "reunion" && (v.messages || []).length !== nMsgVus) { nMsgVus = (v.messages || []).length; majMessages(); }
    if (cle === calqueCle) return;
    calqueCle = cle;
    if (cle !== "tache" && tache) tache = null;
    calque.textContent = ""; msgsEl = null;
    if (!cle) { calque.hidden = true; return; }
    calque.hidden = false;
    const bo = h("div", { class: "ab-boite" });
    if (cle === "intro") {
      const sab = v.moi.role === "saboteur";
      const amis = v.liste.filter(j => j.role === "saboteur" && j.id !== v.moi.id).map(j => j.pseudo);
      bo.append(h("h3", { style: "color:" + (sab ? "var(--coral)" : "var(--teal)") }, sab ? "Tu es SABOTEUR" : "Tu es PLONGEUR"),
        h("p", { style: "text-align:center;margin:0" }, sab ? "Élimine les plongeurs sans te faire voir. Coupe la lumière pour semer le trouble." + (amis.length ? " Ton équipier : " + amis.join(", ") + "." : "")
          : "Fais tes réparations (points jaunes sur la mini-carte) et démasque les saboteurs. Si tu trouves un corps, signale-le."),
        h("div", { style: "display:flex;justify-content:center" }, pion(v.moi.couleur), h("b", { style: "margin-left:6px" }, nomCouleur(v.moi.couleur))));
    } else if (v.phase === "reunion") {
      const r = v.reunion;
      bo.append(h("h3", {}, r.corps !== null ? "Corps trouvé !" : "Réunion d'urgence"),
        h("div", { style: "text-align:center" }, r.corps !== null ? nomCouleur(r.corps) + " a été trouvé dans " + r.lieu + ". " : "", "Votez pour éjecter quelqu'un. ", h("b", { class: "ab-temps" }, v.reste + " s")));
      const peutVoter = v.moi.vivant && !r.monVote;
      const grille = h("div", { class: "ab-votes" });
      v.liste.filter(j => !j.quitte).forEach(j => {
        const b = h("button", { type: "button", class: (j.vivant ? "" : "mort") + (r.monVote === j.id ? " choisi" : "") }, pion(j.couleur), j.pseudo + (j.id === v.moi.id && j.pseudo !== "Toi" ? " (toi)" : ""), r.aVote.includes(j.id) ? " ✓" : "");
        b.disabled = !peutVoter || !j.vivant;
        b.addEventListener("click", () => ctx.envoyer({ t: "voter", id: j.id }));
        grille.append(b);
      });
      const passer = h("button", { class: "btn ghost small" + (r.monVote === "passer" ? " choisi" : ""), type: "button", onclick: () => ctx.envoyer({ t: "voter", id: "passer" }) }, "Ne voter pour personne");
      passer.disabled = !peutVoter;
      bo.append(grille, h("div", { class: "ab-actions" }, passer, !v.moi.vivant ? h("span", { class: "game-help" }, "Tu es un fantôme : tu ne votes plus.") : null), zoneChat());
    } else if (cle === "ejection") {
      const e = v.ejection;
      bo.append(h("h3", {}, e.id ? e.pseudo + " est renvoyé à la surface." : "Personne n'est renvoyé."),
        e.id ? h("p", { style: "text-align:center;margin:0" }, e.etaitSab ? e.pseudo + " était un saboteur !" : e.pseudo + " n'était pas un saboteur.") : null,
        h("p", { style: "text-align:center;margin:0" }, "Il reste " + e.restants + " saboteur" + (e.restants > 1 ? "s" : "") + "."), h("small", { class: "ab-temps", style: "text-align:center" }, v.reste + " s"));
    } else if (cle === "fin") {
      const f = v.fin, gagne = f.gagnantsIds.includes(v.moi.id);
      bo.append(h("h3", { style: "color:" + (gagne ? "var(--teal)" : "var(--coral)") }, gagne ? "Victoire !" : "Défaite…"),
        h("p", { style: "text-align:center;margin:0" }, (f.gagnants === "plongeurs" ? "Les plongeurs gagnent. " : "Les saboteurs gagnent. ") + f.raison),
        h("div", { class: "ab-votes" }, ...v.liste.map(j => h("button", { type: "button", disabled: "" }, pion(j.couleur), j.pseudo + " : " + (j.role === "saboteur" ? "saboteur" : "plongeur")))));
      const acts = h("div", { class: "ab-actions" });
      if (!ctx.enLigne) acts.append(h("button", { class: "btn", type: "button", onclick: ctx.rejouer }, "Rejouer"));
      else if (ctx.estHote()) acts.append(h("button", { class: "btn", type: "button", onclick: ctx.rejouer }, "Rejouer"), h("button", { class: "btn ghost", type: "button", onclick: ctx.retour }, "Retour au salon"));
      else acts.append(h("span", { class: "game-help" }, "L'hôte peut relancer une partie."));
      bo.append(acts);
    }
    calque.append(bo);
  }

  /* ----- Boucle d'affichage ----- */
  function pas(dt) {
    if (!v) return;
    const libreDeBouger = (v.phase === "jeu" || v.phase === "intro") && !tache;
    if (libreDeBouger) {
      let dx = (keys.k.r ? 1 : 0) - (keys.k.l ? 1 : 0), dy = (keys.k.d ? 1 : 0) - (keys.k.u ? 1 : 0);
      if (dx || dy) {
        const n = Math.hypot(dx, dy); dx /= n; dy /= n;
        const nx = moi.x + dx * R.VITESSE * dt, ny = moi.y + dy * R.VITESSE * dt;
        if (R.libre(nx, moi.y)) moi.x = nx;
        if (R.libre(moi.x, ny)) moi.y = ny;
        if (dx) moi.dir = dx > 0 ? 1 : -1;
        moi.pas = Math.sin(performance.now() / 90) * 2;
      } else moi.pas = 0;
      const now = performance.now(), cle = Math.round(moi.x) + "," + Math.round(moi.y);
      if (now - envoiA > 66 && cle !== dernierEnvoi) { envoiA = now; dernierEnvoi = cle; ctx.envoyer({ t: "pos", x: Math.round(moi.x), y: Math.round(moi.y) }); }
    }
    autres.forEach(o => { const k = Math.min(1, dt * 12); if (o.tx - o.x) o.dir = o.tx > o.x ? 1 : -1; o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; });
    dessiner();
    // Boutons.
    const u = usage(), k = corpsProche(), t = cible();
    bUse.disabled = !u; bUse.textContent = u ? u.nom + " (E)" : "Utiliser (E)";
    bSig.disabled = !k;
    const sab = v.moi.role === "saboteur" && v.moi.vivant;
    bTue.hidden = !sab; bSab.hidden = !sab;
    bTue.disabled = !t || v.moi.recharge > 0; bTue.textContent = v.moi.recharge > 0 ? "Éliminer (" + v.moi.recharge + " s)" : "Éliminer (X)";
    bSab.disabled = v.moi.sabot > 0 || v.lumiere || v.phase !== "jeu"; bSab.textContent = v.moi.sabot > 0 ? "Couper la lumière (" + v.moi.sabot + " s)" : "Couper la lumière (F)";
  }
  function dessiner() {
    const t = performance.now();
    const z = Math.min(1, VW / 760);
    g.save();
    g.setTransform(g.getTransform().a, 0, 0, g.getTransform().d, 0, 0);
    const camX = Math.max(VW / 2, Math.min(R.W - VW / 2, moi.x)), camY = Math.max(VH / 2, Math.min(R.H - VH / 2, moi.y));
    g.translate(VW / 2 - camX * z, VH / 2 - camY * z);
    decor(g, t);
    // Cloche et panneau.
    g.fillStyle = "#c22"; g.strokeStyle = "#0b1224"; g.lineWidth = 2;
    g.beginPath(); g.arc(R.CLOCHE.x, R.CLOCHE.y, 16, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#fff"; g.font = "15px " + S.tok("--f-display"); g.textAlign = "center"; g.fillText("!", R.CLOCHE.x, R.CLOCHE.y + 6);
    g.fillStyle = v.lumiere ? "rgba(255,80,60," + (.5 + .4 * Math.sin(t / 150)) + ")" : "#3d4a6b";
    g.beginPath(); g.roundRect(R.PANNEAU.x - 12, R.PANNEAU.y - 16, 24, 32, 4); g.fill(); g.stroke();
    g.fillStyle = "#ffd23c"; g.beginPath(); g.moveTo(R.PANNEAU.x + 3, R.PANNEAU.y - 11); g.lineTo(R.PANNEAU.x - 5, R.PANNEAU.y + 2); g.lineTo(R.PANNEAU.x + 1, R.PANNEAU.y + 2); g.lineTo(R.PANNEAU.x - 3, R.PANNEAU.y + 12); g.lineTo(R.PANNEAU.x + 6, R.PANNEAU.y - 2); g.lineTo(R.PANNEAU.x, R.PANNEAU.y - 2); g.closePath(); g.fill();
    R.STATIONS.forEach(s => { const m = v.moi.taches.find(x => x.s === s.id); console_(g, s, !!m, m && m.fait, Math.hypot(s.x - moi.x, s.y - moi.y) < 110); });
    v.corps.forEach(k => corps(g, k.x, k.y, COUL[k.couleur][1], t));
    const liste = new Map(v.liste.map(j => [j.id, j]));
    const dessins = [...autres.values()].filter(o => o.vu).map(o => ({ x: o.x, y: o.y, col: COUL[o.couleur][1], fantome: !o.vivant, dir: o.dir, nom: (liste.get(o.id) || {}).pseudo, sab: (liste.get(o.id) || {}).role === "saboteur" && v.moi.role === "saboteur" }));
    dessins.push({ x: moi.x, y: moi.y, col: COUL[v.moi.couleur][1], fantome: !v.moi.vivant, dir: moi.dir, pas: moi.pas, nom: (liste.get(v.moi.id) || {}).pseudo, sab: v.moi.role === "saboteur" });
    dessins.sort((a, b) => a.y - b.y).forEach(d => {
      plongeur(g, d.x, d.y, d.col, d);
      g.font = "600 12px " + S.tok("--f-body"); g.textAlign = "center"; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.6)";
      g.fillStyle = d.sab ? "#ff7a66" : "#fff"; g.strokeText(d.nom || "", d.x, d.y - 26); g.fillText(d.nom || "", d.x, d.y - 26);
    });
    g.restore();
    // Obscurité autour de la vision.
    if (v.vision) {
      const sx = VW / 2 - (camX - moi.x) * z, sy = VH / 2 - (camY - moi.y) * z, r = v.vision * z;
      const gr = g.createRadialGradient(sx, sy, r * .65, sx, sy, r);
      gr.addColorStop(0, "rgba(1,5,16,0)"); gr.addColorStop(1, "rgba(1,5,16,.93)");
      g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
      g.fillStyle = "rgba(1,5,16,.93)";
      g.beginPath(); g.rect(0, 0, VW, VH); g.arc(sx, sy, r, 0, Math.PI * 2, true); g.fill();
    }
    // Barre des réparations.
    g.fillStyle = "rgba(4,12,28,.8)"; g.fillRect(10, 10, 230, 26);
    g.fillStyle = "#2ec4b4"; g.fillRect(14, 14, 222 * v.progres, 18);
    g.fillStyle = "#fff"; g.font = "600 12px " + S.tok("--f-body"); g.textAlign = "left"; g.fillText("Réparations : " + Math.round(v.progres * 100) + " %", 20, 28);
    g.textAlign = "right"; g.font = "13px " + S.tok("--f-display");
    g.fillStyle = v.moi.role === "saboteur" ? "#ff7a66" : "#7fe3d6";
    g.fillText((v.moi.vivant ? "" : "FANTÔME · ") + (v.moi.role === "saboteur" ? "SABOTEUR" : "PLONGEUR"), VW - 12, 26);
    if (v.lumiere) { g.fillStyle = "#ffb3a6"; g.font = "600 13px " + S.tok("--f-body"); g.textAlign = "center"; g.fillText("Lumière coupée ! Répare-la dans la salle des Machines (éclair).", VW / 2, VH - 14); }
    // Mini-carte.
    const k = 0.1, mx = VW - R.W * k - 10, my = 40;
    g.fillStyle = "rgba(4,12,28,.75)"; g.fillRect(mx - 4, my - 4, R.W * k + 8, R.H * k + 8);
    g.fillStyle = "rgba(150,180,220,.45)";
    R.SALLES.concat(R.COULOIRS).forEach(zz => g.fillRect(mx + zz.x * k, my + zz.y * k, zz.w * k, zz.h * k));
    v.moi.taches.forEach(tt => { if (tt.fait) return; const s = R.STATIONS.find(x => x.id === tt.s); g.fillStyle = "#ffd23c"; g.beginPath(); g.arc(mx + s.x * k, my + s.y * k, 3, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = COUL[v.moi.couleur][1]; g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.beginPath(); g.arc(mx + moi.x * k, my + moi.y * k, 4, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  function boucle(t0) {
    let last = t0;
    const f = (t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; pas(dt); raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
  }
  boucle(performance.now());

  return {
    vue(nv) {
      const premiere = !v;
      v = nv;
      if (v.spectateur) return;
      if (premiere || v.moi.corr !== moi.corr) { moi.x = v.moi.x; moi.y = v.moi.y; moi.corr = v.moi.corr; }
      if (vivant && !v.moi.vivant) { vivant = false; }
      autres.forEach(o => { o.vu = false; });
      v.autres.forEach(o => {
        let a = autres.get(o.id);
        if (!a || Math.hypot(a.x - o.x, a.y - o.y) > 200) { a = { id: o.id, x: o.x, y: o.y, dir: 1 }; autres.set(o.id, a); }
        Object.assign(a, { tx: o.x, ty: o.y, couleur: o.couleur, vivant: o.vivant, vu: true });
      });
      if (ctx.voix) ctx.voix.gains(v.voix);
      majCalque();
      const reste = v.moi.taches.filter(t => !t.fait).length;
      info.textContent = v.phase !== "jeu" ? "" : v.moi.role === "saboteur" ? "Fais semblant de réparer et élimine les plongeurs isolés." : reste ? "Il te reste " + reste + " réparation" + (reste > 1 ? "s" : "") + " (points jaunes)." : "Tes réparations sont faites. Surveille les autres !";
    },
    stop() { cancelAnimationFrame(raf); keys.off(); document.removeEventListener("keydown", touches); box.remove(); }
  };
}
S.reseau.jeux.abysses = { demarrer };

/* ---------- Page du jeu ---------- */
function mount(stage) {
  let mode = "ordi", n = store.get("ab-n", 6), role = store.get("ab-role", "hasard"), partie = null, ctrl = null, stopSalon = null;
  const zone = h("div", { class: "salon-jeu" });
  function arreter() { if (partie) partie.stop(); if (ctrl) ctrl.stop(); partie = ctrl = null; if (stopSalon) stopSalon(); stopSalon = null; zone.textContent = ""; }
  function local() {
    arreter();
    const joueurs = [{ id: "moi", pseudo: "Toi" }];
    for (let i = 1; i < n; i++) joueurs.push({ id: "o" + i, pseudo: COUL[i][0], bot: true });
    joueurs[0].pseudo = "Toi";
    ctrl = demarrer(zone, { enLigne: false, envoyer: (m) => partie && partie.envoyer(m), rejouer: local,
      dire: (txt) => { const st = partie.etat, j = st.joueurs[0]; st.messages.push({ n: ++st.nMsg, de: j.pseudo, couleur: j.couleur, txt, mort: !j.vivant }); } });
    partie = S.reseau.partieLocale(R, joueurs, ctrl);
    if (role !== "hasard") {
      // Choix du rôle : on échange avec un ordi qui a le rôle voulu.
      const st = partie.etat, moi = st.joueurs[0];
      if (moi.role !== role) {
        const autre = st.joueurs.find(j => j.bot && j.role === role);
        if (autre) { [moi.role, autre.role] = [autre.role, moi.role]; [moi.taches, autre.taches] = [autre.taches, moi.taches]; }
      }
    }
  }
  const reglages = h("div", { class: "bar" });
  function barre() {
    reglages.textContent = "";
    reglages.append(seg([["ordi", "Avec des ordis"], ["ligne", "En ligne"]], mode, (m) => { mode = m; barre(); go(); }));
    if (mode === "ordi") reglages.append(
      seg([[5, "5 joueurs"], [6, "6"], [8, "8"], [10, "10"]], n, (x) => { n = x; store.set("ab-n", x); local(); }),
      seg([["hasard", "Rôle au hasard"], ["plongeur", "Plongeur"], ["saboteur", "Saboteur"]], role, (x) => { role = x; store.set("ab-role", x); local(); }),
      h("button", { class: "btn ghost", type: "button", onclick: local }, "Nouvelle partie"));
  }
  function go() { arreter(); if (mode === "ordi") local(); else stopSalon = S.reseau.ouvrirSalon(zone, { jeu: "abysses" }); }
  barre();
  stage.append(reglages, zone);
  go();
  return arreter;
}

function drawArt(ctx, W, H, T, rr) {
  ctx.fillStyle = "#04101f"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#1d6b78"; ctx.fillRect(20, 20, 120, 80); ctx.fillStyle = "#6b5a24"; ctx.fillRect(160, 30, 120, 70); ctx.fillStyle = "#33415e"; ctx.fillRect(140, 50, 20, 24);
  const g = ctx.createRadialGradient(150, 62, 30, 150, 62, 110); g.addColorStop(0, "rgba(1,5,16,0)"); g.addColorStop(1, "rgba(1,5,16,.85)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  plongeur(ctx, 110, 70, "#e8483b", { dir: 1 }); plongeur(ctx, 190, 74, "#3466e0", { dir: -1 }); plongeur(ctx, 240, 58, "#2ea84f", { fantome: true, dir: -1 });
  corps(ctx, 60, 86, "#f2c230", 0);
  void rr; void T;
}

S.register({ id: "abysses", title: "Traîtres des Abysses", players: ["solo", "groupe", "ligne"], enLigneIntegre: true, genre: "Enquête", color: "--teal", tags: ["4 à 10 joueurs", "Vocal de proximité"], drawArt,
  desc: "Dans une base sous-marine, les plongeurs réparent tout pendant que des saboteurs cachés les éliminent. Discutez, votez, démasquez-les !",
  help: "Flèches ou ZQSD pour nager. E : utiliser (réparation, cloche), R : signaler un corps. Saboteur : X pour éliminer, F pour couper la lumière. En ligne, le vocal baisse avec la distance.",
  mount });
})();
