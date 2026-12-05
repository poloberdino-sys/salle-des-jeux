/* Traîtres des Abysses : règles partagées entre le site (partie avec des ordis) et le serveur perso (en ligne).
   Une base sous-marine, des plongeurs qui réparent, un ou deux saboteurs cachés parmi eux.
   Interface commune des jeux du serveur : creer, action, tick, vue, quitte, chatPermis. */
(function (root) {
"use strict";
const MIN = 4, MAX = 10;
const W = 1600, H = 1000, VITESSE = 170, RAYON = 12;
const VISION = 210, VISION_NOIR = 90, VISION_SAB = 280;
const PORTEE_TUER = 75, PORTEE_SIGNAL = 100, PORTEE_USAGE = 65;
const RECHARGE = 30000, RECHARGE_SAB = 60000, NOIR = 45000, REUNION = 60000, EJECTION = 6000, INTRO = 5000;
const TACHES_PAR_JOUEUR = 5;

const SALLES = [
  { nom: "Serre", x: 100, y: 80, w: 320, h: 220, teinte: "#1f6b4f" },
  { nom: "Radar", x: 680, y: 60, w: 240, h: 170, teinte: "#24527a" },
  { nom: "Labo", x: 1180, y: 80, w: 320, h: 220, teinte: "#4b3f86" },
  { nom: "Réacteur", x: 60, y: 410, w: 220, h: 180, teinte: "#7a3a2c" },
  { nom: "Cantine", x: 650, y: 380, w: 300, h: 240, teinte: "#6b5a24" },
  { nom: "Aquarium", x: 1320, y: 410, w: 220, h: 180, teinte: "#1d6b78" },
  { nom: "Machines", x: 100, y: 700, w: 320, h: 220, teinte: "#55565e" },
  { nom: "Sas", x: 680, y: 800, w: 240, h: 150, teinte: "#2d4d66" },
  { nom: "Pompes", x: 1180, y: 700, w: 320, h: 220, teinte: "#3f5e2c" }
];
const COULOIRS = [
  [420, 140, 260, 70], [920, 140, 260, 70], [765, 230, 70, 150], [765, 620, 70, 180],
  [420, 840, 260, 70], [920, 840, 260, 70], [280, 465, 370, 70], [950, 465, 370, 70],
  [160, 300, 70, 110], [160, 590, 70, 110], [1380, 300, 70, 110], [1380, 590, 70, 110]
].map(([x, y, w, h]) => ({ x, y, w, h }));
const ZONES = SALLES.concat(COULOIRS);
const STATIONS = [
  { id: "s1", nom: "Arroser les algues", x: 200, y: 160, type: "maintenir" },
  { id: "s2", nom: "Trier les graines", x: 350, y: 250, type: "ordre" },
  { id: "s3", nom: "Régler le sonar", x: 800, y: 110, type: "ordre" },
  { id: "s4", nom: "Analyser un échantillon", x: 1260, y: 150, type: "maintenir" },
  { id: "s5", nom: "Nettoyer le hublot", x: 1440, y: 250, type: "bulles" },
  { id: "s6", nom: "Purger les bulles", x: 110, y: 500, type: "bulles" },
  { id: "s7", nom: "Nourrir les poissons", x: 1480, y: 460, type: "bulles" },
  { id: "s8", nom: "Graisser la turbine", x: 180, y: 780, type: "maintenir" },
  { id: "s9", nom: "Amorcer la pompe", x: 1260, y: 860, type: "ordre" },
  { id: "s10", nom: "Vérifier la pression", x: 1440, y: 760, type: "maintenir" },
  { id: "s11", nom: "Vérifier les combinaisons", x: 860, y: 900, type: "ordre" },
  { id: "s12", nom: "Vider les filtres", x: 700, y: 580, type: "bulles" }
];
const CLOCHE = { x: 800, y: 500 }, PANNEAU = { x: 380, y: 740 };
const COULEURS = [["Rouge", "#e8483b"], ["Bleu", "#3466e0"], ["Vert", "#2ea84f"], ["Jaune", "#f2c230"], ["Violet", "#8a4fe0"],
  ["Orange", "#f08a24"], ["Rose", "#ef6fae"], ["Cyan", "#3cc8d8"], ["Blanc", "#e9eef5"], ["Brun", "#8a5a36"]];

const dans = (x, y) => ZONES.some(z => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);
const libre = (x, y, r) => { r = r === undefined ? RAYON : r; return dans(x - r, y - r) && dans(x + r, y - r) && dans(x - r, y + r) && dans(x + r, y + r); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nomSalle = (x, y) => { const s = SALLES.find(z => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h); return s ? s.nom : "un couloir"; };

/* ---------- Grille pour que les ordis trouvent leur chemin ---------- */
const CASE = 20, GW = W / CASE, GH = H / CASE;
const marche = new Uint8Array(GW * GH);
for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) marche[gx + gy * GW] = libre(gx * CASE + 10, gy * CASE + 10) ? 1 : 0;
function caseDe(x, y) {
  let gx = Math.max(0, Math.min(GW - 1, Math.floor(x / CASE))), gy = Math.max(0, Math.min(GH - 1, Math.floor(y / CASE)));
  if (marche[gx + gy * GW]) return gx + gy * GW;
  let best = -1, bd = 1e9;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const nx = gx + dx, ny = gy + dy;
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || !marche[nx + ny * GW]) continue;
    if (dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = nx + ny * GW; }
  }
  return best;
}
function chemin(ax, ay, bx, by) {
  const a = caseDe(ax, ay), b = caseDe(bx, by);
  if (a < 0 || b < 0) return [];
  const prev = new Int32Array(GW * GH).fill(-1); prev[a] = a;
  const file = [a];
  for (let i = 0; i < file.length && prev[b] < 0; i++) {
    const c = file[i], cx = c % GW, cy = (c - cx) / GW;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = nx + ny * GW;
      if (!marche[n] || prev[n] >= 0) continue;
      if (dx && dy && (!marche[cx + dx + cy * GW] || !marche[cx + (cy + dy) * GW])) continue;
      prev[n] = c; file.push(n);
    }
  }
  if (prev[b] < 0) return [];
  const pts = [];
  for (let c = b; c !== a; c = prev[c]) pts.push({ x: (c % GW) * CASE + 10, y: Math.floor(c / GW) * CASE + 10 });
  pts.reverse();
  if (libre(bx, by)) pts.push({ x: bx, y: by });
  return pts;
}

function melange(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const auHasard = (a) => a[Math.floor(Math.random() * a.length)];

/* ---------- Création ---------- */
function autourDeLaTable(st) {
  const vivants = st.joueurs.filter(j => !j.quitte);
  vivants.forEach((j, i) => {
    const a = (i / vivants.length) * Math.PI * 2;
    j.x = CLOCHE.x + Math.cos(a) * 85; j.y = CLOCHE.y + Math.sin(a) * 75; j.posT = st.now; j.corr++;
    if (j.bot) { j.ia.chemin = []; j.ia.attente = st.now + 800 + Math.random() * 1500; j.ia.but = null; }
  });
}
function creer(joueurs, now) {
  now = now || 0;
  const n = joueurs.length, nbSab = n >= 7 ? 2 : 1;
  const sabs = new Set(melange(joueurs.map((_, i) => i)).slice(0, nbSab));
  const st = { jeu: "abysses", now, phase: "intro", phaseFin: now + INTRO, corps: [], reunion: null, ejection: null, lumiere: null, fin: null,
    messages: [], nMsg: 0, journal: [] };
  st.joueurs = joueurs.map((j, i) => ({
    id: j.id, pseudo: j.pseudo, bot: !!j.bot, couleur: i % COULEURS.length, x: 0, y: 0, posT: now, corr: 0,
    vivant: true, quitte: false, role: sabs.has(i) ? "saboteur" : "plongeur",
    taches: sabs.has(i) ? [] : melange(STATIONS.slice()).slice(0, TACHES_PAR_JOUEUR).map(s => ({ s: s.id, fait: false })),
    recharge: now + INTRO + 12000, sabotA: now + INTRO + 20000, urgences: 1, debutTache: null,
    ia: j.bot ? { chemin: [], attente: 0, but: null, vus: {}, temoin: [], voteA: 0, repare: false, recalc: 0, parle: false } : null
  }));
  autourDeLaTable(st);
  return st;
}
const joueur = (st, id) => st.joueurs.find(j => j.id === id);
const visionDe = (st, j) => !j.vivant ? Infinity : j.role === "saboteur" ? VISION_SAB : (st.lumiere ? VISION_NOIR : VISION);
function dire(st, j, txt) { st.messages.push({ n: ++st.nMsg, de: j.pseudo, couleur: j.couleur, txt, mort: !j.vivant }); if (st.messages.length > 30) st.messages.shift(); }

function verifierFin(st) {
  if (st.fin) return true;
  const vivants = st.joueurs.filter(j => j.vivant && !j.quitte);
  const sabs = vivants.filter(j => j.role === "saboteur").length, plongeurs = vivants.length - sabs;
  const tachesTot = st.joueurs.reduce((a, j) => a + (j.quitte ? 0 : j.taches.length), 0), faites = st.joueurs.reduce((a, j) => a + (j.quitte ? 0 : j.taches.filter(t => t.fait).length), 0);
  let g = null, raison = "";
  if (!sabs) { g = "plongeurs"; raison = "Tous les saboteurs ont été démasqués."; }
  else if (sabs >= plongeurs) { g = "saboteurs"; raison = "Les saboteurs sont aussi nombreux que les plongeurs."; }
  else if (tachesTot && faites >= tachesTot) { g = "plongeurs"; raison = "Toutes les réparations sont faites."; }
  if (!g) return false;
  st.fin = { gagnants: g, raison, gagnantsIds: st.joueurs.filter(j => (j.role === "saboteur") === (g === "saboteurs")).map(j => j.id) };
  st.phase = "fin";
  return true;
}

/* ---------- Réunions ---------- */
function ouvrirReunion(st, par, corps) {
  st.phase = "reunion"; st.phaseFin = st.now + REUNION;
  st.reunion = { appelant: par.id, corps: corps ? corps.couleur : null, lieu: corps ? nomSalle(corps.x, corps.y) : null, votes: {}, debut: st.now, ou: corps ? { x: corps.x, y: corps.y } : null };
  st.lumiere = null;
  st.joueurs.forEach(j => { j.debutTache = null; if (j.bot && j.vivant) j.ia.voteA = st.now + 5000 + Math.random() * 20000; });
  st.messages = [];
  const nomCorps = corps ? COULEURS[corps.couleur][0] : null;
  dire(st, { pseudo: "Base", couleur: -1, vivant: true }, corps ? par.pseudo + " a trouvé " + nomCorps + " dans " + nomSalle(corps.x, corps.y) + "." : par.pseudo + " a sonné la cloche.");
  // Les ordis disent ce qu'ils ont vu.
  st.joueurs.forEach(j => {
    if (!j.bot || !j.vivant) return;
    const t = j.ia.temoin.map(id => joueur(st, id)).find(x => x && x.vivant);
    if (t && j.role === "plongeur") dire(st, j, "J'ai vu " + COULEURS[t.couleur][0] + " éliminer quelqu'un !");
    else if (Math.random() < .35) dire(st, j, auHasard(["J'étais dans " + nomSalle(j.x, j.y) + ".", "Je n'ai rien vu.", "Qui était près du corps ?", "Je faisais mes tâches."]));
  });
}
function finirVote(st) {
  const compte = {};
  Object.values(st.reunion.votes).forEach(v => { compte[v] = (compte[v] || 0) + 1; });
  let max = 0, choix = null, egal = false;
  Object.entries(compte).forEach(([k, n]) => { if (n > max) { max = n; choix = k; egal = false; } else if (n === max) egal = true; });
  const cible = !egal && choix && choix !== "passer" ? joueur(st, choix) : null;
  if (cible) { cible.vivant = false; st.nEject = (st.nEject || 0) + 1; }
  st.ejection = { id: cible ? cible.id : null, pseudo: cible ? cible.pseudo : null, couleur: cible ? cible.couleur : null, etaitSab: cible ? cible.role === "saboteur" : false,
    restants: st.joueurs.filter(j => j.vivant && !j.quitte && j.role === "saboteur").length, votes: Object.assign({}, st.reunion.votes) };
  st.phase = "ejection"; st.phaseFin = st.now + EJECTION;
}
function reprendre(st) {
  st.reunion = null; st.ejection = null; st.corps = [];
  if (verifierFin(st)) return;
  st.phase = "jeu";
  st.joueurs.forEach(j => { if (j.role === "saboteur") { j.recharge = Math.max(j.recharge, st.now + 15000); j.sabotA = Math.max(j.sabotA, st.now + 15000); } if (j.bot) j.ia.temoin = j.ia.temoin.filter(id => { const x = joueur(st, id); return x && x.vivant; }); });
  autourDeLaTable(st);
}

/* ---------- Actions des joueurs ---------- */
function tuer(st, k, cible) {
  cible.vivant = false;
  st.corps.push({ id: cible.id, x: cible.x, y: cible.y, couleur: cible.couleur });
  k.recharge = st.now + RECHARGE;
  st.joueurs.forEach(j => { if (j.bot && j.vivant && j !== k && dist(j, k) < visionDe(st, j)) j.ia.temoin.push(k.id); });
  verifierFin(st);
}
function action(st, id, m, now) {
  if (!m || st.fin) return false;
  if (now) st.now = Math.max(st.now, now);
  const j = joueur(st, id);
  if (!j || j.quitte) return false;
  switch (m.t) {
    case "pos": {
      if (st.phase !== "jeu" && st.phase !== "intro") return false;
      const x = +m.x, y = +m.y;
      if (!isFinite(x) || !isFinite(y)) return false;
      const dt = Math.min(0.4, Math.max(0.05, (st.now - j.posT) / 1000));
      if (!libre(x, y, RAYON - 2) || Math.hypot(x - j.x, y - j.y) > VITESSE * dt * 1.5 + 30) { j.corr++; return false; }
      j.x = x; j.y = y; j.posT = st.now; return true;
    }
    case "tuer": {
      const c = joueur(st, m.id);
      if (st.phase !== "jeu" || j.role !== "saboteur" || !j.vivant || j.recharge > st.now || !c || !c.vivant || c.role === "saboteur" || dist(j, c) > PORTEE_TUER + 10) return false;
      tuer(st, j, c); return true;
    }
    case "signaler": {
      const c = st.corps.find(x => x.id === m.id);
      if (st.phase !== "jeu" || !j.vivant || !c || dist(j, c) > PORTEE_SIGNAL + 10) return false;
      ouvrirReunion(st, j, c); return true;
    }
    case "urgence": {
      if (st.phase !== "jeu" || !j.vivant || j.urgences < 1 || dist(j, CLOCHE) > PORTEE_USAGE + 10) return false;
      j.urgences--; ouvrirReunion(st, j, null); return true;
    }
    case "voter": {
      if (st.phase !== "reunion" || !j.vivant || st.reunion.votes[j.id]) return false;
      const c = m.id === "passer" ? null : joueur(st, m.id);
      if (m.id !== "passer" && (!c || !c.vivant || c.quitte)) return false;
      st.reunion.votes[j.id] = m.id === "passer" ? "passer" : c.id;
      return true;
    }
    case "saboter": {
      if (st.phase !== "jeu" || j.role !== "saboteur" || !j.vivant || j.sabotA > st.now || st.lumiere) return false;
      st.lumiere = { fin: st.now + NOIR }; j.sabotA = st.now + RECHARGE_SAB;
      st.joueurs.forEach(b => { if (b.bot && b.vivant && b.role === "plongeur") b.ia.repare = dist(b, PANNEAU) < 700 && Math.random() < .5; });
      return true;
    }
    case "reparer": {
      if (st.phase !== "jeu" || !st.lumiere || !j.vivant || dist(j, PANNEAU) > PORTEE_USAGE + 10) return false;
      st.lumiere = null; return true;
    }
    case "debut": {
      const t = j.taches.find(x => x.s === m.s && !x.fait), s = STATIONS.find(x => x.id === m.s);
      if (st.phase !== "jeu" || !t || !s || dist(j, s) > PORTEE_USAGE + 10) return false;
      j.debutTache = { s: m.s, t: st.now }; return true;
    }
    case "tache": {
      const t = j.taches.find(x => x.s === m.s && !x.fait), s = STATIONS.find(x => x.id === m.s);
      if (st.phase !== "jeu" || !t || !s || !j.debutTache || j.debutTache.s !== m.s || st.now - j.debutTache.t < 1200 || dist(j, s) > PORTEE_USAGE + 20) return false;
      t.fait = true; j.debutTache = null; verifierFin(st); return true;
    }
  }
  return false;
}

/* ---------- Les ordis ---------- */
function allerVers(st, b, x, y) { b.ia.chemin = chemin(b.x, b.y, x, y); b.ia.cible = { x, y }; }
function avancer(st, b, dt) {
  const p = b.ia.chemin[0];
  if (!p) return true;
  const d = Math.hypot(p.x - b.x, p.y - b.y), pas = VITESSE * 0.9 * dt;
  if (d <= pas) { b.x = p.x; b.y = p.y; b.ia.chemin.shift(); return !b.ia.chemin.length; }
  b.x += (p.x - b.x) / d * pas; b.y += (p.y - b.y) / d * pas;
  return false;
}
function iaJeu(st, b, dt) {
  const ia = b.ia;
  if (b.vivant) st.joueurs.forEach(o => { if (o !== b && o.vivant && !o.quitte && dist(o, b) < visionDe(st, b)) ia.vus[o.id] = { x: o.x, y: o.y, t: st.now }; });
  if (ia.attente > st.now) return;
  // Plongeur vivant : un corps en vue ? On va le signaler.
  if (b.vivant && b.role === "plongeur") {
    const c = st.corps.find(x => dist(x, b) < visionDe(st, b));
    if (c) {
      if (dist(c, b) <= PORTEE_SIGNAL - 10) { ouvrirReunion(st, b, c); return; }
      if (!ia.but || ia.but.corps !== c.id) { ia.but = { corps: c.id }; allerVers(st, b, c.x, c.y); }
      avancer(st, b, dt); return;
    }
    if (st.lumiere && ia.repare) {
      if (dist(b, PANNEAU) <= PORTEE_USAGE - 10) { st.lumiere = null; ia.repare = false; ia.but = null; ia.attente = st.now + 1500; return; }
      if (!ia.but || !ia.but.panneau) { ia.but = { panneau: true }; allerVers(st, b, PANNEAU.x, PANNEAU.y); }
      avancer(st, b, dt); return;
    }
  }
  // Saboteur vivant : chercher une victime isolée.
  if (b.vivant && b.role === "saboteur" && st.phase === "jeu") {
    if (!st.lumiere && b.sabotA <= st.now && Math.random() < 0.002) { action(st, b.id, { t: "saboter" }); }
    if (b.recharge <= st.now && (ia.hesite || 0) < st.now) {
      if (Math.random() < .003) ia.hesite = st.now + 8000;
      const proies = st.joueurs.filter(o => o.vivant && !o.quitte && o.role === "plongeur" && dist(o, b) < 320);
      for (const p of proies) {
        const temoins = st.joueurs.filter(o => o.vivant && !o.quitte && o !== b && o !== p && dist(o, p) < VISION + 30);
        if (temoins.length) continue;
        if (dist(p, b) <= PORTEE_TUER - 5) { tuer(st, b, p); const s = auHasard(STATIONS); ia.but = { fuite: true }; allerVers(st, b, s.x, s.y); return; }
        if (!ia.but || ia.but.proie !== p.id || ia.recalc < st.now) { ia.but = { proie: p.id }; ia.recalc = st.now + 700; allerVers(st, b, p.x, p.y); }
        avancer(st, b, dt); return;
      }
      if (ia.but && ia.but.proie) ia.but = null;
    }
  }
  // Tâches (ou faire semblant).
  if (!ia.but || ia.but.corps || ia.but.panneau || ia.but.proie) {
    const reste = b.taches.filter(t => !t.fait);
    const vraie = b.role === "plongeur" && reste.length > 0 && Math.random() < .7;
    const s = vraie ? STATIONS.find(x => x.id === reste[0].s) : auHasard(STATIONS);
    ia.but = { station: s.id, vraie };
    allerVers(st, b, s.x + (Math.random() * 30 - 15), s.y + (Math.random() * 30 - 15));
  }
  if (avancer(st, b, dt)) {
    if (ia.but && ia.but.station && !ia.but.arrive) { ia.but.arrive = true; ia.attente = st.now + 4000 + Math.random() * 4000; return; }
    if (ia.but && ia.but.vraie) { const t = b.taches.find(x => x.s === ia.but.station); if (t) t.fait = true; verifierFin(st); }
    ia.but = null;
  }
}
function iaVote(st, b) {
  const ia = b.ia, vivants = st.joueurs.filter(o => o.vivant && !o.quitte && o !== b);
  let choix = "passer";
  if (b.role === "plongeur") {
    const sur = ia.temoin.find(id => vivants.some(o => o.id === id));
    const accuse = (re) => st.messages.map(m => m.txt.match(re)).filter(Boolean).map(r => vivants.find(o => COULEURS[o.couleur][0].toLowerCase() === r[1].toLowerCase() || o.pseudo.toLowerCase() === r[1].toLowerCase())).find(Boolean);
    const vu = accuse(/^j'ai vu (\S+) éliminer/i), soupcon = accuse(/^je vote (\S+)/i);
    if (sur) choix = sur;
    else if (vu && Math.random() < .9) choix = vu.id;
    else {
      let best = null, bd = 380;
      if (st.reunion.ou) vivants.forEach(o => { const v = ia.vus[o.id]; if (v && st.reunion.debut - v.t < 40000) { const d = Math.hypot(v.x - st.reunion.ou.x, v.y - st.reunion.ou.y); if (d < bd) { bd = d; best = o; } } });
      if (best && Math.random() < .75) { choix = best.id; dire(st, b, "Je vote " + COULEURS[best.couleur][0] + " : je l'ai vu près de " + nomSalle(ia.vus[best.id].x, ia.vus[best.id].y) + "."); }
      else if (soupcon && Math.random() < .6) choix = soupcon.id;
    }
  } else {
    const deja = Object.values(st.reunion.votes).filter(v => v !== "passer" && vivants.some(o => o.id === v && o.role !== "saboteur"));
    if (deja.length && Math.random() < .7) choix = deja[0];
    else if (Math.random() < .4) { const c = vivants.filter(o => o.role !== "saboteur"); if (c.length) choix = auHasard(c).id; }
  }
  st.reunion.votes[b.id] = choix;
}

/* ---------- Horloge ---------- */
function tick(st, now) {
  if (st.fin) return false;
  const dt = Math.min(0.2, Math.max(0, (now - st.now) / 1000));
  st.now = now;
  if (st.phase === "intro") { if (now >= st.phaseFin) st.phase = "jeu"; return true; }
  if (st.phase === "jeu") {
    if (st.lumiere && now >= st.lumiere.fin) st.lumiere = null;
    for (const b of st.joueurs) { if (b.bot && !b.quitte && st.phase === "jeu") iaJeu(st, b, dt); }
    verifierFin(st);
    return true;
  }
  if (st.phase === "reunion") {
    st.joueurs.forEach(b => { if (b.bot && b.vivant && !b.quitte && !st.reunion.votes[b.id] && now >= b.ia.voteA) iaVote(st, b); });
    const votants = st.joueurs.filter(j => j.vivant && !j.quitte);
    if (now >= st.phaseFin || votants.every(j => st.reunion.votes[j.id])) finirVote(st);
    return true;
  }
  if (st.phase === "ejection" && now >= st.phaseFin) { reprendre(st); return true; }
  return true;
}
function quitte(st, id) {
  const j = joueur(st, id);
  if (!j || j.quitte) return false;
  j.quitte = true; j.vivant = false;
  if (st.reunion) delete st.reunion.votes[id];
  verifierFin(st);
  return true;
}
function chatPermis(st, de, a) {
  const j = joueur(st, de), d = joueur(st, a);
  if (!j || !d || st.fin) return true;
  if (st.phase === "reunion" || st.phase === "ejection") return j.vivant || !d.vivant;
  return !j.vivant && !d.vivant;
}

/* ---------- Ce que chaque joueur a le droit de voir ---------- */
function gain(st, moi, o) {
  if (o.quitte) return 0;
  if (st.fin) return 1;
  if (!o.vivant && moi.vivant) return 0;
  if (st.phase === "reunion" || st.phase === "ejection") return 1;
  const d = dist(moi, o);
  return d <= 120 ? 1 : d >= 450 ? 0 : 1 - (d - 120) / 330;
}
function vue(st, id) {
  const moi = joueur(st, id);
  if (!moi) return { jeu: "abysses", phase: st.phase, spectateur: true };
  const vis = visionDe(st, moi), reunionOuFin = st.phase !== "jeu" && st.phase !== "intro";
  const v = { jeu: "abysses", phase: st.phase, reste: Math.max(0, Math.round((st.phaseFin - st.now) / 1000)), lumiere: !!st.lumiere,
    moi: { id: moi.id, couleur: moi.couleur, role: moi.role, vivant: moi.vivant, x: moi.x, y: moi.y, corr: moi.corr, urgences: moi.urgences,
      recharge: Math.max(0, Math.ceil((moi.recharge - st.now) / 1000)), sabot: Math.max(0, Math.ceil((moi.sabotA - st.now) / 1000)),
      taches: moi.taches.map(t => ({ s: t.s, fait: t.fait })) },
    vision: vis === Infinity ? 0 : vis,
    autres: [], corps: [], voix: {},
    liste: st.joueurs.map(j => ({ id: j.id, pseudo: j.pseudo, couleur: j.couleur, bot: j.bot, quitte: j.quitte,
      vivant: (reunionOuFin || !moi.vivant || j === moi) ? (j.vivant && !j.quitte) : !j.quitte,
      role: st.fin || j === moi || (moi.role === "saboteur" && j.role === "saboteur") ? j.role : null }))
  };
  const tot = st.joueurs.reduce((a, j) => a + (j.quitte ? 0 : j.taches.length), 0), faites = st.joueurs.reduce((a, j) => a + (j.quitte ? 0 : j.taches.filter(t => t.fait).length), 0);
  v.progres = tot ? faites / tot : 0;
  st.joueurs.forEach(o => {
    if (o === moi || o.quitte) return;
    if (!o.bot) v.voix[o.id] = gain(st, moi, o);
    if (st.phase !== "jeu" && st.phase !== "intro") return;
    if (!o.vivant && moi.vivant) return;
    if (dist(o, moi) > vis + 40) return;
    v.autres.push({ id: o.id, x: Math.round(o.x), y: Math.round(o.y), couleur: o.couleur, vivant: o.vivant });
  });
  if (st.phase === "jeu") st.corps.forEach(c => { if (dist(c, moi) <= vis + 40) v.corps.push({ id: c.id, x: c.x, y: c.y, couleur: c.couleur }); });
  if (st.reunion) v.reunion = { appelant: st.reunion.appelant, corps: st.reunion.corps, lieu: st.reunion.lieu, aVote: Object.keys(st.reunion.votes), monVote: st.reunion.votes[moi.id] || null };
  if (st.ejection) v.ejection = st.ejection;
  if (st.phase === "reunion" || st.phase === "ejection") v.messages = st.messages.filter(m => !m.mort || !moi.vivant);
  if (st.fin) v.fin = st.fin;
  return v;
}

const R = { id: "abysses", MIN, MAX, continu: true, W, H, VITESSE, RAYON, SALLES, COULOIRS, STATIONS, CLOCHE, PANNEAU, COULEURS,
  PORTEE_TUER, PORTEE_SIGNAL, PORTEE_USAGE, libre, nomSalle, creer, action, tick, vue, quitte, chatPermis };
if (typeof module !== "undefined" && module.exports) module.exports = R;
else { root.SDJ_REGLES = root.SDJ_REGLES || {}; root.SDJ_REGLES.abysses = R; }
})(typeof window !== "undefined" ? window : globalThis);
