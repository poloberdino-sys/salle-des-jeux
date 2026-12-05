/* Volte-Face : règles du jeu de cartes, partagées entre le site (parties contre l'ordi)
   et le serveur perso (parties en ligne). Aucun accès à l'écran ici.
   Interface commune des jeux du serveur : creer(joueurs, now), action(st, id, msg, now), tick(st, now), vue(st, id), quitte(st, id). */
(function (root) {
"use strict";
const COULEURS = ["rouge", "jaune", "vert", "violet"];
const MIN = 2, MAX = 6, MAIN = 7, DELAI_ORDI = 1100;

function melange(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function paquet() {
  const p = []; let n = 0;
  for (const c of COULEURS) {
    p.push({ n: n++, c, v: "0" });
    for (const v of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "+2", "passe", "volte"]) { p.push({ n: n++, c, v }); p.push({ n: n++, c, v }); }
  }
  for (let i = 0; i < 4; i++) { p.push({ n: n++, c: null, v: "joker" }); p.push({ n: n++, c: null, v: "+4" }); }
  return melange(p);
}
const estJoker = (k) => k.v === "joker" || k.v === "+4";
function jouable(st, k) { return estJoker(k) || k.c === st.couleur || k.v === st.haut.v; }

function piocher(st, seat, nb) {
  const pris = [];
  for (let i = 0; i < nb; i++) {
    if (!st.pioche.length) {
      if (st.defausse.length <= 1) break;
      const dessus = st.defausse.pop();
      st.pioche = melange(st.defausse.map(k => estJoker(k) ? { n: k.n, c: null, v: k.v } : k));
      st.defausse = [dessus];
    }
    const k = st.pioche.pop(); st.mains[seat].push(k); pris.push(k);
  }
  return pris;
}
const suivant = (st, seat, pas) => ((seat + st.sens * (pas || 1)) % st.n + st.n) % st.n;

function creer(joueurs, now) {
  const n = joueurs.length;
  const st = { n, joueurs: joueurs.map(j => ({ id: j.id, pseudo: j.pseudo, bot: !!j.bot })), mains: joueurs.map(() => []), pioche: paquet(), defausse: [],
    tour: 0, sens: 1, couleur: null, haut: null, aPioche: null, derniere: Array(n).fill(false), oubli: -1, fin: null, journal: [], version: 0, botA: 0 };
  for (let r = 0; r < MAIN; r++) for (let s = 0; s < n; s++) piocher(st, s, 1);
  let k = st.pioche.pop();
  while (estJoker(k) || k.v === "+2" || k.v === "passe" || k.v === "volte") { st.pioche.unshift(k); k = st.pioche.pop(); }
  st.defausse.push(k); st.haut = k; st.couleur = k.c;
  st.tour = Math.floor(Math.random() * n);
  note(st, "La partie commence. " + st.joueurs[st.tour].pseudo + " joue en premier.");
  prepareOrdi(st, now || 0);
  return st;
}
function note(st, t) { st.journal.push(t); if (st.journal.length > 6) st.journal.shift(); st.version++; }
function prepareOrdi(st, now) { st.botA = st.joueurs[st.tour] && st.joueurs[st.tour].bot && !st.fin ? now + DELAI_ORDI : 0; }
const siege = (st, id) => st.joueurs.findIndex(j => j.id === id);

function finTour(st, seat, now) {
  if (!st.mains[seat].length) {
    st.fin = { gagnant: seat, pseudo: st.joueurs[seat].pseudo };
    note(st, st.joueurs[seat].pseudo + " n'a plus de cartes et gagne !");
    st.botA = 0; return;
  }
  prepareOrdi(st, now);
}

/* msg : {t:"jouer", n, couleur?} {t:"piocher"} {t:"garder"} {t:"derniere"} {t:"denoncer"} */
function action(st, id, msg, now) {
  if (st.fin || !msg) return false;
  const seat = siege(st, id);
  if (seat < 0) return false;
  const nom = st.joueurs[seat].pseudo;
  if (msg.t === "denoncer") {
    if (st.oubli < 0 || st.oubli === seat) return false;
    const fautif = st.oubli; st.oubli = -1;
    piocher(st, fautif, 2);
    note(st, nom + " a vu que " + st.joueurs[fautif].pseudo + " n'a pas dit « Dernière ! » : 2 cartes pour lui.");
    return true;
  }
  if (msg.t === "derniere") {
    if (st.mains[seat].length > 2 || st.derniere[seat]) return false;
    st.derniere[seat] = true;
    if (st.oubli === seat) st.oubli = -1;
    note(st, nom + " : « Dernière ! »");
    return true;
  }
  if (seat !== st.tour) return false;
  if (msg.t === "piocher") {
    if (st.aPioche !== null) return false;
    const [k] = piocher(st, seat, 1);
    st.derniere[seat] = false; st.oubli = st.oubli === seat ? -1 : st.oubli;
    if (k && jouable(st, k)) { st.aPioche = k.n; note(st, nom + " pioche une carte."); prepareOrdi(st, now); return true; }
    note(st, nom + " pioche une carte et passe.");
    st.tour = suivant(st, seat); finTour(st, seat, now); return true;
  }
  if (msg.t === "garder") {
    if (st.aPioche === null) return false;
    st.aPioche = null; note(st, nom + " garde sa carte.");
    st.tour = suivant(st, seat); finTour(st, seat, now); return true;
  }
  if (msg.t !== "jouer") return false;
  const main = st.mains[seat], i = main.findIndex(k => k.n === msg.n);
  if (i < 0) return false;
  const k = main[i];
  if (st.aPioche !== null && k.n !== st.aPioche) return false;
  if (!jouable(st, k)) return false;
  if (estJoker(k) && COULEURS.indexOf(msg.couleur) < 0) return false;
  main.splice(i, 1); st.aPioche = null;
  if (st.oubli >= 0 && st.oubli !== seat) st.oubli = -1;
  const pose = estJoker(k) ? { n: k.n, c: msg.couleur, v: k.v } : k;
  st.defausse.push(pose); st.haut = pose; st.couleur = pose.c;
  if (main.length === 1 && !st.derniere[seat]) st.oubli = seat;
  if (main.length !== 1) st.derniere[seat] = false;
  let pas = 1, txt = nom + " pose " + nomCarte(pose) + ".";
  if (k.v === "passe") { pas = 2; txt += " " + st.joueurs[suivant(st, seat)].pseudo + " passe son tour."; }
  if (k.v === "volte") {
    st.sens = -st.sens; txt += " Le sens change !";
    if (st.n === 2) pas = 2;
  }
  if (k.v === "+2" || k.v === "+4") {
    const vic = suivant(st, seat), nb = k.v === "+2" ? 2 : 4;
    piocher(st, vic, nb); st.derniere[vic] = false; pas = 2;
    txt += " " + st.joueurs[vic].pseudo + " pioche " + nb + " et passe son tour.";
  }
  note(st, txt);
  st.tour = suivant(st, seat, pas);
  finTour(st, seat, now);
  return true;
}
function nomCarte(k) {
  const coul = k.c ? " " + k.c : "";
  if (k.v === "joker") return "un joker (" + k.c + ")";
  if (k.v === "+4") return "un joker +4 (" + k.c + ")";
  if (k.v === "passe") return "un « passe »" + coul;
  if (k.v === "volte") return "une volte-face" + coul;
  return "un " + k.v + coul;
}

/* L'ordi : il dénonce, dit « Dernière ! », puis joue la carte la plus utile. */
function coupOrdi(st, seat) {
  if (st.oubli >= 0 && st.oubli !== seat && Math.random() < .7) return { t: "denoncer" };
  const main = st.mains[seat];
  if (main.length === 2 && !st.derniere[seat] && Math.random() < .85) return { t: "derniere" };
  const possibles = main.filter(k => jouable(st, k) && (st.aPioche === null || k.n === st.aPioche));
  if (!possibles.length) return st.aPioche !== null ? { t: "garder" } : { t: "piocher" };
  const prochain = suivant(st, seat), menace = st.mains[prochain].length <= 2;
  const score = (k) => (k.v === "+4" ? (menace ? 60 : 2) : k.v === "joker" ? 1 : k.v === "+2" ? (menace ? 50 : 20) : (k.v === "passe" || k.v === "volte") ? (menace ? 45 : 15) : 10 + Number(k.v)) + (k.c === st.couleur ? 3 : 0);
  possibles.sort((a, b) => score(b) - score(a));
  const k = possibles[0], m = { t: "jouer", n: k.n };
  if (estJoker(k)) {
    const compte = {}; COULEURS.forEach(c => { compte[c] = 0; });
    main.forEach(x => { if (x.c) compte[x.c]++; });
    m.couleur = COULEURS.slice().sort((a, b) => compte[b] - compte[a])[0];
  }
  return m;
}
function tick(st, now) {
  if (st.fin || !st.botA || now < st.botA) return false;
  const seat = st.tour;
  if (!st.joueurs[seat].bot) { st.botA = 0; return false; }
  const m = coupOrdi(st, seat);
  const ok = action(st, st.joueurs[seat].id, m, now);
  if (!ok) { action(st, st.joueurs[seat].id, st.aPioche !== null ? { t: "garder" } : { t: "piocher" }, now); }
  if (!st.fin && st.joueurs[st.tour].bot && !st.botA) prepareOrdi(st, now);
  else if (m.t === "derniere" || m.t === "denoncer") st.botA = now + 500;
  return true;
}
function quitte(st, id) {
  const seat = siege(st, id);
  if (seat < 0 || st.joueurs[seat].bot) return false;
  st.joueurs[seat].bot = true; st.joueurs[seat].pseudo += " (ordi)";
  note(st, "Un joueur est parti, l'ordi le remplace.");
  if (st.tour === seat) prepareOrdi(st, Date.now());
  return true;
}
function vue(st, id) {
  const seat = siege(st, id);
  return { jeu: "volte-face", moi: seat, tour: st.tour, sens: st.sens, couleur: st.couleur, haut: st.haut, pioche: st.pioche.length,
    main: seat >= 0 ? st.mains[seat].slice() : [], aPioche: seat === st.tour ? st.aPioche : null,
    joueurs: st.joueurs.map((j, i) => ({ pseudo: j.pseudo, bot: j.bot, cartes: st.mains[i].length, derniere: st.derniere[i] })),
    oubli: st.oubli, fin: st.fin, journal: st.journal.slice(), version: st.version };
}
const R = { id: "volte-face", MIN, MAX, COULEURS, creer, action, tick, vue, quitte, jouable, estJoker };
if (typeof module !== "undefined" && module.exports) module.exports = R;
else { root.SDJ_REGLES = root.SDJ_REGLES || {}; root.SDJ_REGLES["volte-face"] = R; }
})(typeof window !== "undefined" ? window : globalThis);
