/* Serveur perso de la Salle des Jeux : salles de jeu en temps réel (WebSocket), relais du vocal (WebRTC),
   historique et classement dans SQLite. Peut aussi servir le site lui-même.
   Lancement : node serveur.js   (Node 22.13 ou plus récent). Voir README.md. */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("./ws-mini");
const { DatabaseSync } = require("node:sqlite");

const RACINE = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 8787);
const ORIGINES = (process.env.ORIGINES || "https://poloberdino-sys.github.io").split(",").map(s => s.trim()).filter(Boolean);
const BASE = process.env.BASE || path.join(__dirname, "donnees.sqlite");

/* Les jeux que le serveur sait arbitrer. Mêmes fichiers que ceux du site. */
const JEUX = {
  "volte-face": require("../games/volte-face-regles.js"),
  "abysses": require("../games/abysses-regles.js"),
  ...require("../games/action-regles.js"),
  ...require("../games/soiree-regles.js")
};

/* ---------- Base de données ---------- */
const db = new DatabaseSync(BASE);
db.exec(`
CREATE TABLE IF NOT EXISTS parties (id INTEGER PRIMARY KEY AUTOINCREMENT, jeu TEXT NOT NULL, debut INTEGER NOT NULL, fin INTEGER NOT NULL, joueurs TEXT NOT NULL, gagnants TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS victoires (pseudo TEXT NOT NULL, jeu TEXT NOT NULL, gagnees INTEGER NOT NULL DEFAULT 0, jouees INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (pseudo, jeu));
CREATE TABLE IF NOT EXISTS signalements (id INTEGER PRIMARY KEY AUTOINCREMENT, quand INTEGER NOT NULL, de TEXT NOT NULL, cible TEXT NOT NULL, salle TEXT, motif TEXT);
`);
const sqlPartie = db.prepare("INSERT INTO parties (jeu, debut, fin, joueurs, gagnants) VALUES (?, ?, ?, ?, ?)");
const sqlVictoire = db.prepare("INSERT INTO victoires (pseudo, jeu, gagnees, jouees) VALUES (?, ?, ?, 1) ON CONFLICT (pseudo, jeu) DO UPDATE SET gagnees = gagnees + excluded.gagnees, jouees = jouees + 1");
const sqlClassement = db.prepare("SELECT pseudo, gagnees, jouees FROM victoires WHERE jeu = ? ORDER BY gagnees DESC, jouees ASC LIMIT 20");
const sqlSignal = db.prepare("INSERT INTO signalements (quand, de, cible, salle, motif) VALUES (?, ?, ?, ?, ?)");

/* ---------- Filtre de mots (le même que sur le site) ---------- */
const MAUVAIS = /(^|[^a-z])(con|conne|connard|connasse|salop|salope|pute|putain|encule|batard|merde|nique|niquer|ntm|fdp|tg|ta gueule|pd|gouine|negre|bouffon|abruti|debile|cretin|chier|bite|couille|couilles|suce|sexe|porn|porno|fuck|shit|bitch|dick|cunt|nigger|nigga|whore|slut|kys|creve)([^a-z]|$)/;
const grossier = (t) => MAUVAIS.test(String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/@/g, "a").replace(/\$/g, "s"));
const PSEUDO_RE = /^[A-Za-z0-9_-]{3,16}$/;

/* ---------- Comptes, amis, discussion, parties au tour par tour ---------- */
const comptes = require("./comptes").creer(db, grossier);

/* ---------- Site statique (facultatif) ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
function servirFichier(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const f = path.normalize(path.join(RACINE, p));
  const rel = path.relative(RACINE, f);
  if (rel.startsWith("..") || path.isAbsolute(rel) || rel.split(path.sep).some(s => s.startsWith(".")) || rel.startsWith("serveur") || rel.startsWith("supabase") || !TYPES[path.extname(f)]) { res.writeHead(404); res.end("Introuvable"); return; }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); res.end("Introuvable"); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)], "Cache-Control": "no-cache" });
    res.end(data);
  });
}

const serveur = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const origine = req.headers.origin;
  if (origine && ORIGINES.includes(origine)) res.setHeader("Access-Control-Allow-Origin", origine);
  if (u.pathname === "/sante") { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: true, salles: salles.size, joueurs: wss.clients.size })); return; }
  if (u.pathname === "/classement") {
    const jeu = u.searchParams.get("jeu");
    if (!JEUX[jeu]) { res.writeHead(400); res.end("[]"); return; }
    res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(sqlClassement.all(jeu))); return;
  }
  if (req.method !== "GET") { res.writeHead(405); res.end(); return; }
  servirFichier(req, res);
});

/* ---------- Salles ---------- */
const salles = new Map();
const LETTRES = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nouveauCode = () => { let c; do { c = Array.from({ length: 5 }, () => LETTRES[Math.floor(Math.random() * LETTRES.length)]).join(""); } while (salles.has(c)); return c; };
let prochainId = 1;

function envoyer(ws, obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function infoSalle(s) {
  return { t: "salle", code: s.code, jeu: s.jeu, prive: s.prive, hote: s.hote, enJeu: !!s.etat, bots: s.bots,
    max: JEUX[s.jeu].MAX, min: JEUX[s.jeu].MIN, sansOrdis: !!JEUX[s.jeu].SANS_ORDIS, joueurs: [...s.membres.values()].map(m => ({ id: m.id, pseudo: m.pseudo })) };
}
function diffuserSalle(s) { const info = infoSalle(s); s.membres.forEach(m => envoyer(m.ws, info)); }
function envoyerVues(s) {
  const R = JEUX[s.jeu];
  s.membres.forEach(m => envoyer(m.ws, { t: "vue", v: R.vue(s.etat, m.id) }));
}
function quitterSalle(c) {
  const s = c.salle; if (!s) return;
  c.salle = null;
  s.membres.delete(c.id);
  if (s.etat) JEUX[s.jeu].quitte(s.etat, c.id, Date.now());
  if (![...s.membres.values()].length) { salles.delete(s.code); return; }
  if (s.hote === c.id) s.hote = s.membres.keys().next().value;
  diffuserSalle(s);
  s.membres.forEach(m => envoyer(m.ws, { t: "parti", id: c.id }));
}
function entrer(c, s) {
  if (c.salle) quitterSalle(c);
  if (s.etat) return envoyer(c.ws, { t: "erreur", msg: "La partie a déjà commencé. Attends la suivante." });
  if (s.membres.size >= JEUX[s.jeu].MAX) return envoyer(c.ws, { t: "erreur", msg: "La salle est pleine." });
  s.membres.set(c.id, c); c.salle = s;
  diffuserSalle(s);
}
function enregistrer(s) {
  const st = s.etat, fin = st.fin;
  try {
    const joueurs = st.joueurs.filter(j => !j.bot);
    const gagnants = new Set(fin.gagnantsIds || (fin.gagnant !== undefined ? [st.joueurs[fin.gagnant].id] : []));
    sqlPartie.run(s.jeu, s.debut, Date.now(), JSON.stringify(st.joueurs.map(j => j.pseudo)), JSON.stringify(st.joueurs.filter(j => gagnants.has(j.id)).map(j => j.pseudo)));
    joueurs.forEach(j => { if (j.compte) sqlVictoire.run(j.compte, s.jeu, gagnants.has(j.id) ? 1 : 0); });
  } catch (e) { console.error("Enregistrement impossible :", e.message); }
}

/* ---------- Connexions ---------- */
const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 });
serveur.on("upgrade", (req, socket, tete) => {
  const u = new URL(req.url, "http://x");
  const origine = req.headers.origin || "";
  const memeHote = origine && new URL(origine).host === req.headers.host;
  if (u.pathname !== "/ws" || (origine && !memeHote && !ORIGINES.includes(origine))) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, tete, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws, req) => {
  const ip = String((req && (req.headers["cf-connecting-ip"] || req.socket.remoteAddress)) || "?");
  const c = { id: "j" + (prochainId++), ws, ip, pseudo: null, compte: null, compteId: null, salle: null, compteur: 0, fenetre: Date.now(), chats: [] };
  ws.on("message", async (brut) => {
    const now = Date.now();
    if (now - c.fenetre > 1000) { c.fenetre = now; c.compteur = 0; }
    if (++c.compteur > 80) return;
    let m; try { m = JSON.parse(brut); } catch (e) { return; }
    if (!m || typeof m.t !== "string") return;
    if (m.t === "rpc") {
      const n = m.n;
      comptes.rpc(c, String(m.m || ""), m.a).then(r => envoyer(ws, { t: "rep", n, r: r === undefined ? null : r }),
        (e) => { if (!e.publique) console.error("Erreur :", e); envoyer(ws, { t: "rep", n, err: e.publique ? e.message : "Erreur du serveur." }); });
      return;
    }
    if (m.t === "bonjour") {
      const cpt = comptes.sessionDe(m.jeton);
      if (cpt) { c.pseudo = cpt.pseudo; c.compte = cpt.pseudo; comptes.lier(c, cpt.id); }
      else {
        const p = String(m.pseudo || "").trim();
        if (!PSEUDO_RE.test(p) || grossier(p)) return envoyer(ws, { t: "erreur", msg: "Pseudo refusé : 3 à 16 lettres, chiffres, - ou _, sans gros mots." });
        c.pseudo = p + " (invité)";
      }
      return envoyer(ws, { t: "bienvenue", id: c.id, pseudo: c.pseudo, compte: !!c.compte });
    }
    if (!c.pseudo) return envoyer(ws, { t: "erreur", msg: "Dis bonjour d'abord." });
    const s = c.salle;
    switch (m.t) {
      case "creer": {
        if (!JEUX[m.jeu]) return;
        const ns = { code: nouveauCode(), jeu: m.jeu, prive: !!m.prive || !!JEUX[m.jeu].PRIVE, hote: c.id, membres: new Map(), etat: null, bots: 0, debut: 0, enregistree: false, vuA: 0 };
        salles.set(ns.code, ns); entrer(c, ns); return;
      }
      case "rejoindre": {
        const ns = salles.get(String(m.code || "").toUpperCase().trim());
        if (!ns) return envoyer(ws, { t: "erreur", msg: "Aucune salle avec ce code." });
        entrer(c, ns); return;
      }
      case "rapide": {
        if (!JEUX[m.jeu]) return;
        if (JEUX[m.jeu].PRIVE) return envoyer(ws, { t: "erreur", msg: "Ce jeu se joue seulement en partie privée, avec un code." });
        const libre = [...salles.values()].find(x => x.jeu === m.jeu && !x.prive && !x.etat && x.membres.size < JEUX[x.jeu].MAX);
        if (libre) entrer(c, libre);
        else { const ns = { code: nouveauCode(), jeu: m.jeu, prive: false, hote: c.id, membres: new Map(), etat: null, bots: 0, debut: 0, enregistree: false, vuA: 0 }; salles.set(ns.code, ns); entrer(c, ns); }
        return;
      }
      case "quitter": quitterSalle(c); envoyer(ws, { t: "sorti" }); return;
      case "bots": {
        if (!s || s.hote !== c.id || s.etat) return;
        const R = JEUX[s.jeu];
        if (R.SANS_ORDIS) return;
        s.bots = Math.max(0, Math.min(R.MAX - s.membres.size, Number(m.n) || 0));
        diffuserSalle(s); return;
      }
      case "lancer": {
        if (!s || s.hote !== c.id || (s.etat && !s.etat.fin)) return;
        const R = JEUX[s.jeu];
        const humains = [...s.membres.values()];
        const nbBots = Math.max(0, Math.min(R.MAX - humains.length, s.bots));
        if (humains.length + nbBots < R.MIN) return envoyer(ws, { t: "erreur", msg: "Il faut au moins " + R.MIN + " joueurs (ajoute des ordis)." });
        const joueurs = humains.map(h => ({ id: h.id, pseudo: h.pseudo, compte: h.compte }));
        for (let i = 0; i < nbBots; i++) joueurs.push({ id: "ordi" + i, pseudo: "Ordi " + (i + 1), bot: true });
        s.etat = R.creer(joueurs, Date.now());
        s.etat.joueurs.forEach((j, i) => { j.compte = joueurs[i] && joueurs[i].compte; });
        s.debut = Date.now(); s.enregistree = false; s.figee = false;
        diffuserSalle(s); envoyerVues(s); return;
      }
      case "retour": {
        if (!s || s.hote !== c.id || !s.etat || !s.etat.fin) return;
        s.etat = null; diffuserSalle(s); return;
      }
      case "jeu": {
        if (!s || !s.etat) return;
        const R = JEUX[s.jeu];
        if (R.texteDe && grossier(R.texteDe(m.m))) return envoyer(ws, { t: "erreur", msg: "Message bloqué par le filtre." });
        if (R.action(s.etat, c.id, m.m, now) && !R.continu) envoyerVues(s);
        return;
      }
      case "rtc": {
        if (!s) return;
        const cible = s.membres.get(m.a);
        if (cible && cible !== c) envoyer(cible.ws, { t: "rtc", de: c.id, d: m.d });
        return;
      }
      case "chat": {
        if (!s) return;
        const txt = String(m.txt || "").replace(/\s+/g, " ").trim().slice(0, 140);
        if (!txt) return;
        c.chats = c.chats.filter(t => now - t < 10000);
        if (c.chats.length >= 5) return envoyer(ws, { t: "erreur", msg: "Doucement : 5 messages toutes les 10 secondes au plus." });
        c.chats.push(now);
        if (grossier(txt)) return envoyer(ws, { t: "erreur", msg: "Message bloqué par le filtre." });
        const R = JEUX[s.jeu];
        s.membres.forEach(dest => { if (!s.etat || !R.chatPermis || R.chatPermis(s.etat, c.id, dest.id)) envoyer(dest.ws, { t: "chat", de: c.id, pseudo: c.pseudo, txt }); });
        return;
      }
      case "signaler": {
        if (!s) return;
        const cible = s.membres.get(m.id);
        if (cible) { sqlSignal.run(now, c.pseudo, cible.pseudo, s.code, String(m.motif || "").slice(0, 200)); envoyer(ws, { t: "info", msg: "Merci, c'est noté." }); }
        return;
      }
    }
  });
  ws.on("close", () => { quitterSalle(c); comptes.oublier(c); });
  ws.on("error", () => {});
});

/* ---------- Horloge des parties ---------- */
setInterval(() => {
  const now = Date.now();
  salles.forEach(s => {
    if (!s.etat) return;
    const R = JEUX[s.jeu];
    const change = R.tick ? R.tick(s.etat, now) : false;
    if (R.continu ? !s.figee && now - s.vuA >= (R.periode || 100) - 5 : change) { s.vuA = now; envoyerVues(s); if (s.etat.fin && R.figeFin) s.figee = true; }
    if (s.etat.fin && !s.enregistree) { s.enregistree = true; enregistrer(s); }
  });
}, 25);

/* Ping pour garder les connexions ouvertes à travers le tunnel. */
setInterval(() => { wss.clients.forEach(ws => { if (ws.readyState === 1) ws.ping(); }); }, 25000);

serveur.listen(PORT, () => {
  console.log("Salle des Jeux : serveur prêt sur http://localhost:" + PORT);
  console.log("Origines acceptées : " + ORIGINES.join(", ") + " (et le site servi par ce serveur)");
});
