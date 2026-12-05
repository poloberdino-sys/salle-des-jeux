/* Volte-Face : jeu de cartes de couleurs (2 à 6 joueurs), contre l'ordi ou en ligne. */
(function () {
"use strict";
const S = window.SDJ, R = window.SDJ_REGLES && window.SDJ_REGLES["volte-face"];
if (!S || !S.reseau || !R) return;
const { h, seg, store } = S;
const TEINTE = { rouge: "--coral", jaune: "--sun", vert: "--teal", violet: "--violet" };
const NOM = { rouge: "Rouge", jaune: "Jaune", vert: "Vert", violet: "Violet" };

document.head.append(h("style", {}, `
.vf { width: 100%; max-width: 820px; display: flex; flex-direction: column; gap: 12px; align-items: center; user-select: none; }
.vf-adv { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.vf-adv > div { border: 2px solid var(--hard); border-radius: 12px; padding: 6px 10px; background: var(--surface); display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 96px; }
.vf-adv > div.tour { box-shadow: 0 0 0 3px var(--sun); }
.vf-adv .dos-mini { display: flex; height: 26px; }
.vf-adv .dos-mini i { width: 16px; height: 24px; border-radius: 3px; border: 1.5px solid var(--hard); background: #1f2a55; margin-left: -9px; }
.vf-adv .dos-mini i:first-child { margin-left: 0; }
.vf-badge { font-size: .72rem; font-weight: 800; background: var(--coral); color: #fff; border-radius: 6px; padding: 1px 6px; }
.vf-table { display: flex; gap: 22px; align-items: center; justify-content: center; padding: 16px 22px; border-radius: 18px; background: var(--board); border: 2px solid var(--hard); position: relative; }
.vf-sens { color: var(--board-ink); font-family: var(--f-display); font-size: 1.6rem; opacity: .8; }
.vf-couleur { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff; }
.vf-carte { --cc: var(--ink); width: 74px; height: 110px; border-radius: 11px; border: 2.5px solid var(--hard); background: var(--cc); position: relative; flex: none; box-shadow: 3px 3px 0 var(--hard); color: #fff; font-family: var(--f-display); cursor: default; padding: 0; transition: transform .12s; }
.vf-carte::before { content: ""; position: absolute; inset: 14px 9px; background: rgba(255,255,255,.93); transform: skewY(-12deg); border-radius: 8px; }
.vf-carte .gros { position: absolute; inset: 0; display: grid; place-items: center; font-size: 1.9rem; color: var(--cc); z-index: 1; text-shadow: 1px 1px 0 rgba(0,0,0,.15); }
.vf-carte .coin { position: absolute; font-size: .85rem; z-index: 1; color: #fff; text-shadow: 1px 1px 0 rgba(0,0,0,.35); }
.vf-carte .coin.a { top: 4px; left: 6px; } .vf-carte .coin.b { bottom: 4px; right: 6px; transform: rotate(180deg); }
.vf-carte.joker { background: conic-gradient(var(--coral) 0 25%, var(--sun) 0 50%, var(--teal) 0 75%, var(--violet) 0); }
.vf-carte.joker .gros { color: var(--ink); }
.vf-carte.dos { background: repeating-linear-gradient(135deg, #1f2a55 0 8px, #27346a 8px 16px); }
.vf-carte.dos::before { inset: 30px 12px; background: var(--sun); transform: rotate(-12deg); }
.vf-carte.dos .gros { color: #1f2a55; font-size: 1.15rem; }
.vf-main { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; padding: 6px; }
.vf-main .vf-carte.ok { cursor: pointer; } .vf-main .vf-carte.ok:hover, .vf-main .vf-carte.ok:focus-visible { transform: translateY(-8px); }
.vf-main .vf-carte.non { filter: saturate(.35) brightness(.8); }
button.vf-carte:disabled { opacity: 1; }
.vf-journal { font-size: .9rem; color: var(--muted); text-align: center; min-height: 2.6em; }
.vf-choix { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.vf-choix button { width: 64px; height: 64px; border-radius: 50%; border: 3px solid var(--hard); font-weight: 800; color: #fff; text-shadow: 1px 1px 0 rgba(0,0,0,.4); }
@media (max-width: 520px) { .vf-carte { width: 56px; height: 84px; } .vf-carte .gros { font-size: 1.4rem; } .vf-carte::before { inset: 10px 7px; } }
`));

function symbole(v) { return v === "passe" ? "⊘" : v === "volte" ? "⇄" : v === "joker" ? "✦" : v === "+4" ? "+4" : v; }
function carte(k, opts) {
  opts = opts || {};
  if (!k) return h("div", { class: "vf-carte dos" }, h("span", { class: "gros" }, "VF"));
  const joker = R.estJoker(k);
  const el = h(opts.bouton ? "button" : "div", { class: "vf-carte" + (joker && !opts.couleurJoker ? " joker" : "") + (opts.cls ? " " + opts.cls : ""), type: opts.bouton ? "button" : undefined,
    style: "--cc: var(" + (k.c && (!joker || opts.couleurJoker) ? TEINTE[k.c] : "--ink") + ")",
    "aria-label": (joker ? (k.v === "+4" ? "Joker plus quatre" : "Joker") : (k.v === "passe" ? "Passe" : k.v === "volte" ? "Volte-face" : k.v)) + (k.c ? " " + k.c : "") },
    h("span", { class: "coin a" }, symbole(k.v)), h("span", { class: "gros" }, symbole(k.v)), h("span", { class: "coin b" }, symbole(k.v)));
  return el;
}

/* ---------- Contrôleur d'une partie (local ou en ligne) ---------- */
function demarrer(zone, ctx) {
  const box = h("div", { class: "vf" });
  zone.append(box);
  let v = null, choixJoker = null;
  function envoyer(m) { ctx.envoyer(m); }
  function rendu() {
    if (!v) return;
    box.textContent = "";
    const moiTour = v.tour === v.moi && !v.fin;
    const adv = h("div", { class: "vf-adv" });
    v.joueurs.forEach((j, i) => {
      if (i === v.moi) return;
      adv.append(h("div", { class: i === v.tour && !v.fin ? "tour" : "" },
        h("b", {}, j.pseudo), h("div", { class: "dos-mini" }, ...Array.from({ length: Math.min(12, j.cartes) }, () => h("i"))),
        h("small", {}, j.cartes + " carte" + (j.cartes > 1 ? "s" : "")), j.derniere ? h("span", { class: "vf-badge" }, "Dernière !") : null));
    });
    const pioche = h("button", { class: "vf-carte dos", type: "button", "aria-label": "Piocher une carte" }, h("span", { class: "gros" }, "VF"));
    pioche.disabled = !moiTour || v.aPioche !== null;
    pioche.style.cursor = pioche.disabled ? "default" : "pointer";
    pioche.addEventListener("click", () => envoyer({ t: "piocher" }));
    const table = h("div", { class: "vf-table" },
      h("div", { style: "display:flex;flex-direction:column;align-items:center;gap:4px;color:var(--board-ink)" }, pioche, h("small", {}, v.pioche + " à piocher")),
      carte(v.haut, { couleurJoker: true }),
      h("div", { style: "display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--board-ink)" },
        h("span", { class: "vf-couleur", style: "background:var(" + TEINTE[v.couleur] + ")", title: "Couleur demandée" }), h("small", {}, NOM[v.couleur]),
        h("span", { class: "vf-sens", title: "Sens du jeu" }, v.sens > 0 ? "↻" : "↺")));
    const journal = h("div", { class: "vf-journal", "aria-live": "polite" }, ...v.journal.slice(-2).map(t => h("div", {}, t)));
    const statut = h("div", { class: "status" });
    if (v.fin) statut.textContent = v.fin.gagnant === v.moi ? "Bravo, tu as gagné !" : v.fin.pseudo + " a gagné.";
    else if (moiTour) statut.textContent = v.aPioche !== null ? "Tu peux poser la carte piochée, ou la garder." : "À toi ! Pose une carte de la même couleur ou du même symbole, ou pioche.";
    else statut.textContent = "Au tour de " + v.joueurs[v.tour].pseudo + "…";
    const main = h("div", { class: "vf-main" });
    v.main.forEach(k => {
      const ok = moiTour && R.jouable({ couleur: v.couleur, haut: v.haut }, k) && (v.aPioche === null || v.aPioche === k.n);
      const el = carte(k, { bouton: true, cls: ok ? "ok" : (moiTour ? "non" : "") });
      el.disabled = !ok;
      el.addEventListener("click", () => {
        if (R.estJoker(k)) { choixJoker = k.n; rendu(); return; }
        envoyer({ t: "jouer", n: k.n });
      });
      main.append(el);
    });
    const actions = h("div", { class: "bar" });
    const moi = v.joueurs[v.moi];
    if (!v.fin && v.main.length <= 2 && !moi.derniere) actions.append(h("button", { class: "btn", type: "button", onclick: () => envoyer({ t: "derniere" }) }, "Dernière !"));
    if (moiTour && v.aPioche !== null) actions.append(h("button", { class: "btn ghost", type: "button", onclick: () => envoyer({ t: "garder" }) }, "Garder la carte"));
    if (!v.fin && v.oubli >= 0 && v.oubli !== v.moi) actions.append(h("button", { class: "btn", type: "button", style: "background:var(--coral);border-color:var(--coral)", onclick: () => envoyer({ t: "denoncer" }) }, "Contre ! " + v.joueurs[v.oubli].pseudo + " a oublié « Dernière ! »"));
    if (v.fin) {
      if (!ctx.enLigne) actions.append(h("button", { class: "btn", type: "button", onclick: ctx.rejouer }, "Rejouer"));
      else if (ctx.estHote()) actions.append(h("button", { class: "btn", type: "button", onclick: ctx.rejouer }, "Rejouer"), h("button", { class: "btn ghost", type: "button", onclick: ctx.retour }, "Retour au salon"));
      else actions.append(h("span", { class: "game-help" }, "L'hôte peut relancer une partie."));
    }
    box.append(adv, table, journal, statut);
    if (choixJoker !== null) {
      const choix = h("div", { class: "vf-choix" }, ...R.COULEURS.map(c => h("button", { type: "button", style: "background:var(" + TEINTE[c] + ")", onclick: () => { const n = choixJoker; choixJoker = null; envoyer({ t: "jouer", n, couleur: c }); } }, NOM[c])));
      box.append(h("div", { class: "status" }, "Quelle couleur demandes-tu ?"), choix, h("button", { class: "btn ghost small", type: "button", onclick: () => { choixJoker = null; rendu(); } }, "Annuler"));
    }
    box.append(actions, h("div", { class: "game-help" }, "Ta main (" + v.main.length + ")"), main);
  }
  return {
    vue(nv) { if (v && nv.version === v.version && nv.fin === v.fin) return; v = nv; if (choixJoker !== null && !v.main.some(k => k.n === choixJoker)) choixJoker = null; rendu(); },
    stop() { box.remove(); }
  };
}
S.reseau.jeux["volte-face"] = { demarrer };

/* ---------- Page du jeu ---------- */
function mount(stage) {
  let mode = "ordi", n = store.get("vf-n", 3), partie = null, ctrl = null, stopSalon = null;
  const zone = h("div", { class: "salon-jeu" });
  function arreter() { if (partie) partie.stop(); if (ctrl) ctrl.stop(); partie = ctrl = null; if (stopSalon) stopSalon(); stopSalon = null; zone.textContent = ""; }
  function local() {
    arreter();
    const joueurs = [{ id: "moi", pseudo: "Toi" }];
    for (let i = 1; i < n; i++) joueurs.push({ id: "o" + i, pseudo: "Ordi " + i, bot: true });
    ctrl = demarrer(zone, { enLigne: false, envoyer: (m) => partie && partie.envoyer(m), rejouer: local });
    partie = S.reseau.partieLocale(R, joueurs, ctrl);
  }
  const reglages = h("div", { class: "bar" });
  function barre() {
    reglages.textContent = "";
    reglages.append(seg([["ordi", "Contre l'ordi"], ["ligne", "En ligne"]], mode, (m) => { mode = m; barre(); go(); }));
    if (mode === "ordi") reglages.append(seg([[2, "1 ordi"], [3, "2"], [4, "3"], [5, "4"], [6, "5"]], n, (x) => { n = x; store.set("vf-n", x); local(); }),
      h("button", { class: "btn ghost", type: "button", onclick: local }, "Nouvelle partie"));
  }
  function go() { arreter(); if (mode === "ordi") local(); else stopSalon = S.reseau.ouvrirSalon(zone, { jeu: "volte-face" }); }
  barre();
  stage.append(reglages, zone);
  go();
  return arreter;
}

function drawArt(ctx, W, H, T, rr) {
  const cols = ["--coral", "--sun", "--teal", "--violet"];
  [["7", -0.35, 70], ["⇄", -0.1, 120], ["+2", 0.15, 170], ["✦", 0.4, 220]].forEach(([s, a, x], i) => {
    ctx.save(); ctx.translate(x, 64); ctx.rotate(a);
    ctx.fillStyle = "rgba(0,0,0,.35)"; rr(ctx, -24, -36, 52, 76, 9); ctx.fill();
    ctx.fillStyle = T(cols[i]); rr(ctx, -27, -39, 52, 76, 9); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.93)"; ctx.save(); ctx.transform(1, -0.2, 0, 1, 0, 0); rr(ctx, -21, -26, 40, 50, 6); ctx.fill(); ctx.restore();
    ctx.fillStyle = T(cols[i]); ctx.font = "22px " + T("--f-display"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(s, -1, 0);
    ctx.restore();
  });
}

S.register({ id: "volte-face", title: "Volte-Face", players: ["solo", "groupe", "ligne"], enLigneIntegre: true, genre: "Cartes", color: "--coral", tags: ["2 à 6 joueurs", "En ligne"], drawArt,
  desc: "Débarrasse-toi de toutes tes cartes en suivant la couleur ou le symbole. Les cartes spéciales font piocher, passer ou changer de sens.",
  help: "Pose une carte de la même couleur ou du même symbole. ⊘ fait passer le suivant, ⇄ change le sens, +2 et +4 font piocher. Quand il te reste 2 cartes, appuie sur « Dernière ! » avant de jouer, sinon un autre peut te faire piocher 2.",
  mount });
})();
