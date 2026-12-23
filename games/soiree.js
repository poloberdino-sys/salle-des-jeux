/* Jeux de soirée : écrans de Quiz éclair, Pierre-feuille-ciseaux, Dés menteurs, Dactylo Grand Prix et Gribouille.
   Les règles sont dans soiree-regles.js (les mêmes sur le serveur). */
(function () {
"use strict";
const S = window.SDJ, REGLES = window.SDJ_REGLES;
if (!S || !S.lib || !S.reseau || !REGLES || !REGLES.quiz) return;
const { h, tok, rr, makeCanvas } = S;
const { badWord } = S.lib;
const COL = ["--coral", "--sun", "--teal", "--violet", "--sky", "--pink", "#8BC34A", "#F08A24"];
const css = (c) => c[0] === "-" ? "var(" + c + ")" : c;

document.head.append(h("style", {}, `
.soi { width: 100%; max-width: 720px; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.soi-j { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.soi-j > div { border: 2px solid var(--line); border-radius: 12px; background: var(--bg); padding: 6px 11px; display: flex; flex-direction: column; align-items: center; min-width: 84px; border-bottom: 5px solid var(--c); }
.soi-j > div.moi { border-color: var(--hard); border-bottom-color: var(--c); font-weight: 700; } .soi-j > div.tour { box-shadow: 0 0 0 3px var(--sun); } .soi-j > div.out { opacity: .4; }
.soi-j b { font-family: var(--f-display); font-weight: 400; font-size: 1.1rem; } .soi-j small { min-height: 1.3em; }
.soi-temps { width: 100%; height: 12px; border: 2px solid var(--hard); border-radius: 999px; overflow: hidden; background: var(--bg); } .soi-temps i { display: block; height: 100%; background: var(--sun); }
.soi-q { font-size: 1.35rem; font-weight: 700; text-align: center; text-wrap: balance; min-height: 2.4em; display: grid; place-items: center; }
.soi-rep { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: 100%; } @media (max-width: 480px) { .soi-rep { grid-template-columns: 1fr; } }
.soi-rep button { min-height: 64px; border: 3px solid var(--hard); border-radius: 14px; background: color-mix(in srgb, var(--c) 32%, var(--surface)); color: var(--ink); font-size: 1.08rem; font-weight: 600; box-shadow: 4px 4px 0 var(--hard); padding: 8px 12px; }
.soi-rep button.choisi { outline: 4px solid var(--ink); outline-offset: 2px; } .soi-rep button.bonne { background: var(--teal); color: #fff; } .soi-rep button.fausse { opacity: .4; }
.pfc-choix { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; } .pfc-choix button { width: 104px; height: 104px; border-radius: 50%; border: 3px solid var(--hard); background: var(--surface); font-size: 2.9rem; box-shadow: 4px 4px 0 var(--hard); } .pfc-choix button.choisi { background: var(--sun); }
.soi-main { font-size: 2.1rem; line-height: 1.1; min-height: 1.1em; }
.des { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; } .de { width: 42px; height: 42px; border-radius: 9px; border: 2px solid var(--hard); background: #fff; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); padding: 5px; } .de.petit { width: 25px; height: 25px; border-radius: 6px; padding: 2px; } .de i { border-radius: 50%; margin: 12%; } .de i.p { background: #1A2240; } .de.ok { background: var(--sun); } .de.cache { background: #1f2a55; }
.soi-mise { font-family: var(--f-display); font-size: 1.5rem; display: flex; align-items: center; gap: 10px; justify-content: center; min-height: 46px; }
.soi-note { color: var(--muted); font-size: .92rem; text-align: center; min-height: 2.8em; }
.dac-txt { font: 1.15rem/1.7 ui-monospace, "Cascadia Code", Menlo, Consolas, monospace; background: var(--bg); border: 2px solid var(--line); border-radius: 12px; padding: 12px 16px; user-select: none; } .dac-txt .ok { color: var(--teal); } .dac-txt .ko { background: var(--coral); color: #fff; } .dac-txt .ici { border-bottom: 3px solid var(--sun); }
.dac-in { width: 100%; font: 1.1rem ui-monospace, Menlo, Consolas, monospace; padding: 10px 12px; border: 2px solid var(--hard); border-radius: 10px; background: var(--surface); color: var(--ink); }
.dac-piste { width: 100%; display: flex; flex-direction: column; gap: 6px; } .dac-piste > div { position: relative; height: 30px; border: 2px solid var(--line); border-radius: 8px; background: var(--bg); overflow: hidden; } .dac-piste i { position: absolute; inset: 0 auto 0 0; background: color-mix(in srgb, var(--c) 55%, transparent); transition: width .2s linear; } .dac-piste span { position: relative; padding: 0 10px; line-height: 27px; font-size: .9rem; font-weight: 600; }
.gri-mot { font-family: var(--f-display); font-size: 1.4rem; letter-spacing: .18em; text-align: center; min-height: 1.5em; }
.gri-outils { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; } .gri-outils button.cc { width: 32px; height: 32px; border-radius: 50%; border: 2px solid var(--hard); background: var(--c); } .gri-outils button.on { outline: 3px solid var(--sun); outline-offset: 1px; }
.gri-essais { width: 100%; max-height: 130px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; font-size: .95rem; } .gri-essais .ok { color: var(--teal); font-weight: 700; }
.soi form { display: flex; gap: 8px; width: 100%; max-width: 520px; } .soi form input { flex: 1; min-width: 0; font: inherit; padding: 9px 12px; border: 2px solid var(--hard); border-radius: 10px; background: var(--surface); color: var(--ink); }
`));

const joueurs = (v, extra, cls) => h("div", { class: "soi-j" }, ...v.j.map((j, k) => h("div", { class: (k === v.moi ? "moi " : "") + (cls ? cls(j, k) : ""), style: "--c:" + css(COL[k]) }, h("span", {}, k === v.moi ? "Toi" : j.p), extra(j, k))));
/* Barre de temps : le serveur dit combien il reste, l'écran décompte tout seul. */
function minuterie(total) {
  const i = h("i"), el = h("div", { class: "soi-temps" }, i); let fin = 0, tot = total;
  const id = setInterval(() => { i.style.width = Math.max(0, Math.min(100, (fin - Date.now()) / tot * 100)) + "%"; }, 80);
  return { el, regle(reste, t) { fin = Date.now() + reste; if (t) tot = t; }, stop() { clearInterval(id); } };
}
/* Petit squelette commun : redessine à chaque nouvelle version. */
function ecran(rendu, total) {
  return (zone, ctx) => {
    const box = h("div", { class: "soi" }), m = minuterie(total); zone.append(box);
    let ver = null, v = null; const outils = { m, ctx, redessine: () => { if (v) dessine(); }, mem: {} };
    const dessine = () => { box.textContent = ""; rendu(box, v, outils); if (v.fin) box.append(h("div", { class: "status" }, v.fin.txt), S.reseau.boutonsFin(ctx)); };
    return { vue(nv) { if (nv.version === ver && v && !!v.fin === !!nv.fin && nv.k === v.k) return; ver = nv.version; v = nv; dessine(); }, stop() { m.stop(); if (outils.fermer) outils.fermer(); box.remove(); } };
  };
}
const J = S.reseau.jeux;

/* ===== Quiz éclair ===== */
J.quiz = { demarrer: ecran((box, v, o) => {
  const rev = v.phase === "reponse"; o.m.regle(rev ? 0 : v.reste, 14000);
  const rep = h("div", { class: "soi-rep" }, ...v.ch.map((t, i) => { const b = h("button", { type: "button", style: "--c:" + css(COL[i]), class: (v.rep === i ? "choisi " : "") + (v.bonne === null ? "" : v.bonne === i ? "bonne" : "fausse"), onclick: () => o.ctx.envoyer({ t: "rep", r: i }) }, t); b.disabled = v.rep !== null || v.bonne !== null || v.moi < 0; return b; }));
  const moi = v.j[v.moi];
  box.append(h("div", { class: "game-help" }, "Question " + (v.k + 1) + " sur " + v.n), h("div", { class: "soi-q" }, v.q), o.m.el, rep,
    h("div", { class: "status" }, v.fin ? "" : rev ? (moi && moi.gain ? "Bonne réponse ! +" + moi.gain : v.rep === null ? "Trop tard !" : "Raté.") : v.rep !== null ? "Réponse envoyée. On attend les autres…" : "Réponds vite : plus tu es rapide, plus tu gagnes de points."),
    joueurs(v, (j) => h("span", {}, h("b", {}, String(j.s)), " ", rev ? (j.gain ? "✅" : "❌") : j.ok ? "✔" : "…")));
}, 14000) };

/* ===== Pierre-feuille-ciseaux ===== */
const MAINS = ["🪨", "📄", "✂️"], NOMS = ["Pierre", "Feuille", "Ciseaux"];
J.pfc = { demarrer: ecran((box, v, o) => {
  const rev = v.phase !== "choix", moi = v.j[v.moi]; o.m.regle(rev ? 0 : v.reste, 9000);
  box.append(h("div", { class: "game-help" }, "Manche " + v.k + " sur " + v.n + ". Un point par adversaire battu."), joueurs(v, (j) => h("span", { style: "display:contents" }, h("span", { class: "soi-main" }, rev ? (j.c === null ? "💤" : MAINS[j.c]) : j.ok ? "✊" : "…"), h("b", {}, String(j.s)), h("small", {}, rev && j.gain ? "+" + j.gain : ""))), o.m.el,
    h("div", { class: "pfc-choix" }, ...MAINS.map((e, i) => { const b = h("button", { type: "button", "aria-label": NOMS[i], title: NOMS[i], class: v.c === i ? "choisi" : "", onclick: () => o.ctx.envoyer({ t: "choix", c: i }) }, e); b.disabled = rev || v.c !== null; return b; })),
    h("div", { class: "status" }, v.fin ? "" : rev ? (moi && moi.gain ? "Tu bats " + moi.gain + " joueur" + (moi.gain > 1 ? "s" : "") + " !" : "Rien cette fois.") : v.c !== null ? "C'est choisi. On attend les autres…" : "Choisis !"));
}, 9000) };

/* ===== Dés menteurs ===== */
const POINTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const de = (n, cls) => h("span", { class: "de " + (cls || "") + (n ? "" : " cache"), role: "img", "aria-label": n ? "Dé " + n : "Dé caché" }, ...Array.from({ length: 9 }, (_, i) => h("i", { class: n && POINTS[n].includes(i) ? "p" : "" })));
J.menteurs = { demarrer: ecran((box, v, o) => {
  const f = v.revele && v.revele.f, rev = v.phase === "revele", aMoi = v.tour === v.moi && !rev && !v.fin, mem = o.mem, moi = v.j[v.moi];
  box.append(joueurs(v, (j, k) => h("span", { style: "display:contents" }, k !== v.moi || rev ? h("div", { class: "des" }, ...(j.des ? j.des.map(d => de(d, "petit" + (rev && (d === f || d === 1) ? " ok" : ""))) : Array.from({ length: j.s }, () => de(0, "petit")))) : null, h("small", {}, j.s + " dé" + (j.s > 1 ? "s" : ""))), (j, k) => (k === v.tour && !rev && !v.fin ? "tour " : "") + (j.s ? "" : "out")));
  box.append(h("div", { class: "soi-mise" }, v.mise ? "Annonce : " + v.mise.q + " ×" : "Pas encore d'annonce", v.mise ? de(v.mise.f) : null));
  if (rev) box.append(h("div", { class: "status" }, "Il y a vraiment " + v.revele.n + " dé" + (v.revele.n > 1 ? "s" : "") + " qui compte" + (v.revele.n > 1 ? "nt" : "") + " : l'annonce était " + (v.revele.n >= v.revele.q ? "vraie." : "fausse !")));
  else if (moi && moi.s) box.append(h("div", { class: "game-help" }, "Tes dés (les 1 sont des jokers) :"), h("div", { class: "des" }, ...moi.des.map(d => de(d, d === 1 ? "ok" : ""))));
  if (aMoi) {
    if (!mem.q || mem.pour !== v.version) { mem.pour = v.version; mem.f = v.mise ? v.mise.f : 3; mem.q = v.mise ? Math.min(v.total, v.mise.q + 1) : 1; }
    const ok = () => REGLES.menteurs.valide({ mise: v.mise, joueurs: v.j }, mem.q, mem.f), mod = (fn) => () => { fn(); o.redessine(); }, B = (t, fn, c) => h("button", { class: "btn " + (c || "ghost small"), type: "button", onclick: fn }, t);
    const annoncer = B("Annoncer " + mem.q + " × " + mem.f, () => o.ctx.envoyer({ t: "mise", q: mem.q, f: mem.f }), " "); annoncer.disabled = !ok();
    box.append(h("div", { class: "bar" }, h("span", {}, "Combien :"), B("−", mod(() => { mem.q = Math.max(1, mem.q - 1); })), h("b", {}, String(mem.q)), B("+", mod(() => { mem.q = Math.min(v.total, mem.q + 1); })), h("span", {}, "Valeur :"), ...[2, 3, 4, 5, 6].map(n => { const b = h("button", { type: "button", "aria-label": "Valeur " + n, style: "padding:0;border:0;background:none", onclick: mod(() => { mem.f = n; }) }, de(n, mem.f === n ? "ok" : "")); return b; })),
      h("div", { class: "bar" }, annoncer, v.mise ? h("button", { class: "btn", type: "button", style: "background:var(--coral);border-color:var(--coral)", onclick: () => o.ctx.envoyer({ t: "menteur" }) }, "Menteur !") : null));
    if (!ok()) box.append(h("small", { class: "game-help" }, "Il faut annoncer plus de dés, ou le même nombre avec une valeur plus haute."));
  } else if (!rev && !v.fin) box.append(h("div", { class: "status" }, "Au tour de " + v.j[v.tour].p + "…"));
  box.append(h("div", { class: "soi-note", "aria-live": "polite" }, ...v.journal.slice(-3).map(t => h("div", {}, t))));
}, 1000) };

/* ===== Dactylo Grand Prix ===== */
J.dactylo = { demarrer(zone, ctx) {
  const txt = h("div", { class: "dac-txt" }), inp = h("input", { class: "dac-in", type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": "Recopie le texte ici", placeholder: "Recopie le texte ici" }), piste = h("div", { class: "dac-piste" }), status = h("div", { class: "status", "aria-live": "polite" }), fin = h("div", {});
  const box = h("div", { class: "soi" }, piste, txt, inp, status, fin); zone.append(box);
  let v = null, texte = "", finie = false, debut = false;
  const net = (s) => s.replace(/[’‘]/g, "'").replace(/\u00a0/g, " ");
  function montrer() {
    const t = net(inp.value); let ok = 0; while (ok < t.length && t[ok] === texte[ok]) ok++;
    const faux = t.length - ok; txt.textContent = "";
    txt.append(h("span", { class: "ok" }, texte.slice(0, ok)), h("span", { class: "ko" }, texte.slice(ok, ok + faux)), h("span", { class: "ici" }, texte.slice(ok + faux, ok + faux + 1)), texte.slice(ok + faux + 1)); return ok;
  }
  inp.addEventListener("input", () => { if (v && !v.fin) ctx.envoyer({ t: "av", n: montrer() }); });
  inp.addEventListener("paste", (e) => e.preventDefault()); inp.addEventListener("drop", (e) => e.preventDefault());
  return {
    vue(nv) {
      v = nv; if (v.txt !== texte || (finie && !v.fin)) { texte = v.txt; inp.value = ""; finie = false; debut = false; fin.textContent = ""; montrer(); }
      piste.textContent = ""; v.j.forEach((j, k) => piste.append(h("div", { style: "--c:" + css(COL[k]) }, h("i", { style: "width:" + (j.av / texte.length * 100) + "%" }), h("span", {}, (k === v.moi ? "Toi" : j.p) + (j.place ? " · " + j.place + (j.place === 1 ? "er" : "e") + " · " + j.s + " mots/min" : "")))));
      inp.disabled = v.avant > 0 || !!v.fin || v.moi < 0 || !!v.j[v.moi].place;
      if (!v.avant && !debut && !v.fin) { debut = true; inp.disabled = false; inp.focus(); }
      status.textContent = v.fin ? v.fin.txt : v.avant ? "Départ dans " + Math.ceil(v.avant / 1000) + "…" : v.j[v.moi] && v.j[v.moi].place ? "Arrivé !" : "Tape ! Les lettres en rouge sont à corriger.";
      if (v.avant && v.avant < 700) setTimeout(() => { if (!debut && !finie) { inp.disabled = false; inp.focus(); } }, v.avant);
      if (v.fin && !finie) { finie = true; fin.append(S.reseau.boutonsFin(ctx)); }
    },
    stop() { box.remove(); }
  };
} };

/* ===== Gribouille ===== */
const ENCRE = ["#1A2240", "#ffffff", "#8a8f9f", "#EE5A40", "#F08A24", "#F2B41F", "#8BC34A", "#179E91", "#2F7FF0", "#7354EA", "#E04C87", "#8a5a2b"];
J.gribouille = { demarrer(zone, ctx) {
  const W = 700, H = 440, { c, ctx: g } = makeCanvas(W, H); c.style.margin = "0 auto"; c.style.touchAction = "none"; c.style.background = "#fff";
  const m = minuterie(80000), mot = h("div", { class: "gri-mot" }), jj = h("div", {}), choix = h("div", { class: "bar" }), outils = h("div", { class: "gri-outils" }), essais = h("div", { class: "gri-essais", "aria-live": "polite" }), status = h("div", { class: "status" }), fin = h("div", {});
  const inp = h("input", { type: "text", maxlength: "40", placeholder: "Ta réponse…", autocomplete: "off", "aria-label": "Ta réponse" }), form = h("form", {}, inp, h("button", { class: "btn", type: "submit" }, "Deviner"));
  const box = h("div", { class: "soi" }, jj, mot, m.el, choix, h("div", { class: "canvas-box" }, c), outils, status, form, essais, fin); zone.append(box);
  let v = null, no = -1, encre = 0, taille = 5, trace = null, dernier = 0, finie = false, versEssais = "";
  const blanc = () => { g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); };
  const trait = (co, e, p) => { g.strokeStyle = g.fillStyle = ENCRE[co] || ENCRE[0]; g.lineWidth = e; g.lineCap = g.lineJoin = "round"; g.beginPath(); if (p.length === 2) { g.arc(p[0], p[1], e / 2, 0, 7); g.fill(); } else { for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); } };
  const dessine = () => v && !v.fin && v.phase === "dessin" && v.moi === v.dess;
  form.addEventListener("submit", (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; if (badWord(t)) { status.textContent = "Ce mot est bloqué par le filtre."; return; } ctx.envoyer({ t: "essai", txt: t }); inp.value = ""; });
  ENCRE.forEach((x, i) => outils.append(h("button", { type: "button", class: "cc", style: "--c:" + x, "aria-label": "Couleur " + (i + 1), "data-c": String(i), onclick: () => { encre = i; marque(); } })));
  [3, 6, 14, 30].forEach(t => outils.append(h("button", { type: "button", class: "btn ghost small", "data-t": String(t), onclick: () => { taille = t; marque(); } }, { 3: "Fin", 6: "Moyen", 14: "Gros", 30: "Énorme" }[t])));
  outils.append(h("button", { type: "button", class: "btn ghost small", onclick: () => ctx.envoyer({ t: "effacer" }) }, "Tout effacer"));
  const marque = () => outils.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.c === String(encre) || b.dataset.t === String(taille)));
  taille = 6; marque();
  const pos = (e) => { const r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * W / r.width), Math.round((e.clientY - r.top) * H / r.height)]; };
  /* Celui qui dessine voit son trait tout de suite ; les autres le reçoivent par petits morceaux. */
  const envoi = (tout) => { if (!trace || trace.length < 2 || (!tout && performance.now() - dernier < 60)) return; dernier = performance.now(); ctx.envoyer({ t: "trait", c: encre, e: taille, p: trace }); trace = tout ? null : trace.slice(-2); };
  c.addEventListener("pointerdown", (e) => { if (!dessine()) return; e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } trace = pos(e); trait(encre, taille, trace); envoi(true); trace = pos(e); });
  c.addEventListener("pointermove", (e) => { if (!trace || !dessine()) return; const p = pos(e), n = trace.length; if (Math.hypot(p[0] - trace[n - 2], p[1] - trace[n - 1]) < 2) return; trait(encre, taille, [trace[n - 2], trace[n - 1], ...p]); trace.push(...p); envoi(false); });
  const stop = () => { if (trace && trace.length > 2) envoi(true); trace = null; }; c.addEventListener("pointerup", stop); c.addEventListener("pointercancel", stop);
  blanc();
  return {
    erreur(t) { status.textContent = t; },
    vue(nv) {
      const chDess = !v || v.dess !== nv.dess || v.phase !== nv.phase; v = nv;
      if (v.no !== no) { no = v.no; blanc(); if (chDess) trace = null; }
      if (v.moi !== v.dess || chDess) v.traits.forEach(([co, e, ...p]) => trait(co, e, p));
      const moi = v.moi === v.dess, nomD = v.j[v.dess].p, r = v.j[v.moi];
      m.regle(v.reste, { choix: 15000, dessin: 80000, fin: 5500 }[v.phase]);
      jj.textContent = ""; jj.append(joueurs(v, (j, k) => h("span", {}, h("b", {}, String(j.s)), k === v.dess ? " ✏️" : j.trouve ? " ✅" : ""), (j, k) => (k === v.dess ? "tour " : "") + (j.parti ? "out" : "")));
      mot.textContent = v.phase === "choix" ? "Dessin " + v.k + " sur " + v.n : v.mot || "";
      const sc = JSON.stringify(v.choix); if (choix.dataset.s !== sc) { choix.dataset.s = sc; choix.textContent = ""; if (v.choix) v.choix.forEach((w, k) => choix.append(h("button", { class: "btn", type: "button", onclick: () => ctx.envoyer({ t: "mot", k }) }, w))); }
      outils.hidden = !dessine(); form.hidden = moi || v.phase !== "dessin" || !!v.fin || (r && r.trouve);
      if (chDess || v.fin) status.textContent = v.fin ? v.fin.txt : v.phase === "choix" ? (moi ? "À toi de dessiner : choisis un mot." : nomD + " choisit un mot…") : v.phase === "fin" ? "Le mot était « " + v.mot + " »." : moi ? "Dessine ! N'écris pas de lettres." : "Que dessine " + nomD + " ?";
      const se = JSON.stringify(v.essais); if (se !== versEssais) { versEssais = se; essais.textContent = ""; v.essais.forEach(([k, t]) => essais.append(h("div", { class: t === null ? "ok" : "" }, t === null ? v.j[k].p + " a trouvé !" : v.j[k].p + " : " + t))); essais.scrollTop = 1e6; }
      if (v.fin && !finie) { finie = true; fin.append(S.reseau.boutonsFin(ctx)); } if (!v.fin && finie) { finie = false; fin.textContent = ""; }
    },
    stop() { m.stop(); box.remove(); }
  };
} };

/* ===== Fiches ===== */
const T = (c) => c[0] === "-" ? tok(c) : c;
const fiche = (id, title, color, nb, desc, help, drawArt, defaut) => S.register({ id, title, players: REGLES[id].SANS_ORDIS ? ["groupe", "ligne"] : ["solo", "groupe", "ligne"], enLigneIntegre: true, genre: "Soirée", color, tags: [nb, REGLES[id].SANS_ORDIS ? "En ligne, entre amis" : "Ordis ou en ligne"], desc, help, drawArt, mount: S.reseau.page(id, { defaut }) });
fiche("quiz", "Quiz éclair", "--violet", "2 à 8 joueurs", "Dix questions de culture générale. Réponds juste, et surtout réponds vite.", "Dix questions tirées au hasard, 14 secondes pour chacune. Une bonne réponse vaut de 500 à 1 000 points selon ta vitesse.", (g, W, H, TT, r) => { ["--coral", "--sun", "--teal", "--violet"].forEach((c, i) => { g.fillStyle = T(c); r(g, 150 + (i % 2) * 68, 24 + Math.floor(i / 2) * 38, 60, 30, 8); }); g.font = "84px " + T("--f-display"); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText("?", 85, 64); });
fiche("pfc", "Pierre-feuille-ciseaux", "--sun", "2 à 8 joueurs", "Le grand classique, mais jusqu'à huit en même temps : un point pour chaque adversaire battu.", "La pierre casse les ciseaux, les ciseaux coupent la feuille, la feuille emballe la pierre. Sept manches, 9 secondes pour choisir.", (g) => { g.font = "50px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; ["🪨", "📄", "✂️"].forEach((e, i) => { g.fillStyle = T(["--coral", "--sun", "--teal"][i]); g.beginPath(); g.arc(70 + i * 80, 60, 36, 0, 7); g.fill(); g.fillStyle = "#111"; g.fillText(e, 70 + i * 80, 63); }); });
fiche("menteurs", "Dés menteurs", "--coral", "2 à 6 joueurs", "Annonce combien de dés sont cachés sur la table… ou accuse le voisin de mentir.", "Chacun a 5 dés cachés. Annonce par exemple « 4 × 5 » : il y aurait au moins quatre 5 sur toute la table, les 1 comptant comme jokers. Le suivant doit annoncer plus, ou dire « Menteur ! ». Celui qui a tort perd un dé.", (g, W, H, TT, r) => { [[1, 60, -.2], [5, 130, .12], [3, 200, -.1], [0, 255, .2]].forEach(([n, x, a]) => { g.save(); g.translate(x, 60); g.rotate(a); g.fillStyle = n ? "#fff" : T("--violet"); r(g, -28, -28, 56, 56, 11); g.fillStyle = n === 1 ? T("--coral") : "#1A2240"; (POINTS[n] || []).forEach(i => { g.beginPath(); g.arc((i % 3 - 1) * 16, (Math.floor(i / 3) - 1) * 16, 5, 0, 7); g.fill(); }); if (!n) { g.fillStyle = "#fff"; g.font = "28px " + T("--f-display"); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", 0, 2); } g.restore(); }); });
fiche("dactylo", "Dactylo Grand Prix", "--sky", "2 à 6 joueurs", "Une course où l'accélérateur, c'est ton clavier : recopie le texte plus vite que les autres.", "Recopie la phrase sans faute. Les lettres fausses s'affichent en rouge : corrige-les pour avancer. Il faut les accents et la ponctuation.", (g, W, H, TT, r) => { ["AZERTY", "QSDFG"].forEach((l, y) => [...l].forEach((c, x) => { g.fillStyle = c === "R" ? T("--sun") : T("--board-dim"); r(g, 40 + x * 38 + y * 14, 22 + y * 40, 33, 34, 7); g.fillStyle = c === "R" ? "#1A2240" : "#fff"; g.font = "17px " + T("--f-display"); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(c, 57 + x * 38 + y * 14, 40 + y * 40); })); }, 3);
fiche("gribouille", "Gribouille", "--pink", "2 à 8 joueurs", "L'un dessine un mot secret, les autres devinent en écrivant. En partie privée, avec tes amis.", "Crée une partie privée et envoie le code à tes amis. Chacun son tour, on choisit un mot parmi trois et on a 80 secondes pour le faire deviner. Plus tu trouves vite, plus tu gagnes.", (g, W, H) => { g.fillStyle = "#fff"; g.fillRect(20, 10, W - 40, H - 20); g.lineCap = "round"; g.lineWidth = 6; g.strokeStyle = "#EE5A40"; g.beginPath(); g.moveTo(70, 65); g.lineTo(110, 32); g.lineTo(150, 65); g.stroke(); g.strokeStyle = "#1A2240"; g.strokeRect(80, 65, 60, 34); g.strokeStyle = "#F2B41F"; g.beginPath(); g.arc(215, 45, 15, 0, 7); g.stroke(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(215 + Math.cos(a) * 22, 45 + Math.sin(a) * 22); g.lineTo(215 + Math.cos(a) * 30, 45 + Math.sin(a) * 30); g.stroke(); } });
})();
