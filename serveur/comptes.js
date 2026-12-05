/* Comptes, amis, blocages, discussion et parties au tour par tour, rangés dans SQLite.
   Reprend les règles qui étaient dans Supabase (supabase/mise-a-jour.sql). */
"use strict";
const crypto = require("crypto");
const bcrypt = require("./bcrypt");

const PSEUDO_RE = /^[A-Za-z0-9_-]{3,16}$/;
const ISO = () => new Date().toISOString();
const err = (msg) => { const e = new Error(msg); e.publique = true; return e; };

function hacher(mdp) {
  const sel = crypto.randomBytes(16);
  const h = crypto.scryptSync(mdp, sel, 32, { N: 16384, r: 8, p: 1 });
  return "scrypt$" + sel.toString("base64") + "$" + h.toString("base64");
}
function verifierMdp(mdp, empreinte) {
  if (String(empreinte).startsWith("scrypt$")) {
    const [, s, h] = empreinte.split("$");
    const calc = crypto.scryptSync(mdp, Buffer.from(s, "base64"), 32, { N: 16384, r: 8, p: 1 }), att = Buffer.from(h, "base64");
    return calc.length === att.length && crypto.timingSafeEqual(calc, att);
  }
  return bcrypt.verifier(mdp, empreinte);
}
const empreinteJeton = (j) => crypto.createHash("sha256").update(String(j)).digest("hex");

function creer(db, grossier) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS comptes (id TEXT PRIMARY KEY, pseudo TEXT NOT NULL UNIQUE COLLATE NOCASE, mdp TEXT NOT NULL,
    wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (jeton TEXT PRIMARY KEY, compte TEXT NOT NULL REFERENCES comptes(id) ON DELETE CASCADE, vu INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS tours (id TEXT PRIMARY KEY, game TEXT NOT NULL, host TEXT NOT NULL, players TEXT NOT NULL, max_players INTEGER NOT NULL,
    public INTEGER NOT NULL, state TEXT NOT NULL, turn INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'waiting', winner INTEGER,
    version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS amis (de TEXT NOT NULL, a TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'attente', created_at TEXT NOT NULL, PRIMARY KEY (de, a));
  CREATE INDEX IF NOT EXISTS amis_a ON amis (a);
  CREATE TABLE IF NOT EXISTS blocages (qui TEXT NOT NULL, bloque TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (qui, bloque));
  CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, de TEXT NOT NULL, a TEXT NOT NULL, texte TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS messages_de ON messages (de, created_at);
  CREATE INDEX IF NOT EXISTS messages_a ON messages (a, created_at);
  CREATE TABLE IF NOT EXISTS partie_msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, partie TEXT NOT NULL, de TEXT NOT NULL, code INTEGER NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS partie_msgs_partie ON partie_msgs (partie, created_at);
  CREATE TABLE IF NOT EXISTS signalements_comptes (id INTEGER PRIMARY KEY AUTOINCREMENT, qui TEXT NOT NULL, vise TEXT NOT NULL, raison TEXT NOT NULL,
    message_id INTEGER, extrait TEXT, created_at TEXT NOT NULL);
  `);
  const q = (sql) => db.prepare(sql);
  const S = {
    compteParPseudo: q("SELECT * FROM comptes WHERE pseudo = ? COLLATE NOCASE"),
    compte: q("SELECT id, pseudo, wins, losses, draws FROM comptes WHERE id = ?"),
    nouveauCompte: q("INSERT INTO comptes (id, pseudo, mdp, created_at) VALUES (?, ?, ?, ?)"),
    majMdp: q("UPDATE comptes SET mdp = ? WHERE id = ?"),
    nouvelleSession: q("INSERT INTO sessions (jeton, compte, vu) VALUES (?, ?, ?)"),
    session: q("SELECT compte, vu FROM sessions WHERE jeton = ?"),
    vuSession: q("UPDATE sessions SET vu = ? WHERE jeton = ?"),
    finSession: q("DELETE FROM sessions WHERE jeton = ?"),
    vieillesSessions: q("DELETE FROM sessions WHERE vu < ?"),
    tour: q("SELECT * FROM tours WHERE id = ?"),
    nouveauTour: q("INSERT INTO tours (id, game, host, players, max_players, public, state, turn, status, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'waiting', 0, ?, ?)"),
    joueursTour: q("UPDATE tours SET players = ? WHERE id = ? AND players = ? AND status = 'waiting'"),
    majTour: q("UPDATE tours SET state = ?, turn = ?, status = ?, winner = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?"),
    toursOuverts: q("SELECT id, game, host, players, max_players, created_at FROM tours WHERE status = 'waiting' AND public = 1 AND created_at >= ? ORDER BY created_at LIMIT 20"),
    toursOuvertsJeu: q("SELECT id, game, host, players, max_players, created_at FROM tours WHERE status = 'waiting' AND public = 1 AND created_at >= ? AND game = ? ORDER BY created_at LIMIT 20"),
    vieuxTours: q("DELETE FROM tours WHERE updated_at < ?"),
    gagne: q("UPDATE comptes SET wins = wins + 1 WHERE id = ?"),
    perd: q("UPDATE comptes SET losses = losses + 1 WHERE id = ?"),
    nul: q("UPDATE comptes SET draws = draws + 1 WHERE id = ?"),
    liens: q("SELECT de, a, status FROM amis WHERE de = ? OR a = ?"),
    lien: q("SELECT * FROM amis WHERE de = ? AND a = ?"),
    bloques: q("SELECT bloque FROM blocages WHERE qui = ?"),
    estBloque: q("SELECT 1 FROM blocages WHERE (qui = ? AND bloque = ?) OR (qui = ? AND bloque = ?)"),
    sontAmis: q("SELECT 1 FROM amis WHERE status = 'ami' AND ((de = ? AND a = ?) OR (de = ? AND a = ?))"),
    demandesDuJour: q("SELECT COUNT(*) AS n FROM amis WHERE de = ? AND created_at > ?"),
    demander: q("INSERT INTO amis (de, a, status, created_at) VALUES (?, ?, 'attente', ?)"),
    accepter: q("UPDATE amis SET status = 'ami' WHERE de = ? AND a = ? AND status = 'attente'"),
    retirer: q("DELETE FROM amis WHERE (de = ? AND a = ?) OR (de = ? AND a = ?)"),
    bloquer: q("INSERT OR IGNORE INTO blocages (qui, bloque, created_at) VALUES (?, ?, ?)"),
    debloquer: q("DELETE FROM blocages WHERE qui = ? AND bloque = ?"),
    signaler: q("INSERT INTO signalements_comptes (qui, vise, raison, message_id, extrait, created_at) VALUES (?, ?, ?, ?, ?, ?)"),
    msgs: q("SELECT id, de, a, texte, created_at FROM messages WHERE (de = ? AND a = ?) OR (de = ? AND a = ?) ORDER BY id DESC LIMIT 80"),
    msgsMinute: q("SELECT COUNT(*) AS n FROM messages WHERE de = ? AND created_at > ?"),
    nouveauMsg: q("INSERT INTO messages (de, a, texte, created_at) VALUES (?, ?, ?, ?)"),
    pmsgs: q("SELECT id, de, code, created_at FROM partie_msgs WHERE partie = ? ORDER BY id DESC LIMIT 6"),
    nouveauPmsg: q("INSERT INTO partie_msgs (partie, de, code, created_at) VALUES (?, ?, ?, ?)"),
    classement: q("SELECT id, pseudo, wins, losses, draws FROM comptes ORDER BY wins DESC LIMIT 10")
  };
  S.vieillesSessions.run(Date.now() - 60 * 86400000);

  /* Qui écoute quoi (connexions WebSocket) */
  const parCompte = new Map(), abonnesTour = new Map();
  const pousser = (c, obj) => { if (c.ws && c.ws.readyState === 1) c.ws.send(JSON.stringify(obj)); };
  const pousserCompte = (id, obj) => (parCompte.get(id) || new Set()).forEach(c => pousser(c, obj));
  function lier(c, compteId) {
    if (c.compteId) { const s = parCompte.get(c.compteId); if (s) s.delete(c); }
    c.compteId = compteId;
    if (compteId) { if (!parCompte.has(compteId)) parCompte.set(compteId, new Set()); parCompte.get(compteId).add(c); }
  }
  function oublier(c) { lier(c, null); abonnesTour.forEach(s => s.delete(c)); }

  const ligneTour = (r) => r && Object.assign({}, r, { players: JSON.parse(r.players), state: JSON.parse(r.state), public: !!r.public });
  const tentatives = new Map();
  function freiner(cle, max, fenetre) {
    const now = Date.now(), l = (tentatives.get(cle) || []).filter(t => now - t < fenetre);
    if (l.length >= max) throw err("Trop d'essais. Attends une minute.");
    l.push(now); tentatives.set(cle, l);
  }
  function ouvrirSession(c, compteId) {
    const jeton = crypto.randomBytes(32).toString("base64url");
    S.nouvelleSession.run(empreinteJeton(jeton), compteId, Date.now());
    lier(c, compteId);
    return { jeton, user: S.compte.get(compteId) };
  }
  function sessionDe(jeton) {
    if (!jeton || typeof jeton !== "string" || jeton.length > 100) return null;
    const e = empreinteJeton(jeton), s = S.session.get(e);
    if (!s) return null;
    if (Date.now() - s.vu > 3600000) S.vuSession.run(Date.now(), e);
    return S.compte.get(s.compte) || null;
  }
  const estJoueur = (t, id) => t && JSON.parse(t.players).includes(id);

  const M = {
    async inscription(c, pseudo, mdp) {
      pseudo = String(pseudo || "").trim(); mdp = String(mdp || "");
      freiner("ins:" + c.ip, 5, 3600000);
      if (!PSEUDO_RE.test(pseudo)) throw err("Pseudo : 3 à 16 lettres, chiffres, - ou _.");
      if (grossier(pseudo)) throw err("Ce pseudo n'est pas autorisé.");
      if (mdp.length < 6 || mdp.length > 72) throw err("Le mot de passe doit faire au moins 6 caractères.");
      if (S.compteParPseudo.get(pseudo)) throw err("Ce pseudo est déjà pris.");
      const id = crypto.randomUUID();
      S.nouveauCompte.run(id, pseudo, hacher(mdp), ISO());
      return ouvrirSession(c, id);
    },
    async connexion(c, pseudo, mdp) {
      pseudo = String(pseudo || "").trim(); mdp = String(mdp || "");
      freiner("cx:" + c.ip, 10, 60000); freiner("cxp:" + pseudo.toLowerCase(), 10, 60000);
      const cpt = S.compteParPseudo.get(pseudo);
      if (!cpt || !verifierMdp(mdp, cpt.mdp)) throw err("Pseudo ou mot de passe incorrect.");
      if (!cpt.mdp.startsWith("scrypt$")) S.majMdp.run(hacher(mdp), cpt.id);
      return ouvrirSession(c, cpt.id);
    },
    async reprendre(c, jeton) { const u = sessionDe(jeton); lier(c, u ? u.id : null); return u; },
    async deconnexion(c, jeton) { if (jeton) S.finSession.run(empreinteJeton(jeton)); lier(c, null); return true; }
  };
  /* Les fonctions suivantes demandent d'être connecté : moi = id du compte. */
  const A = {
    moi(c, moi) { return S.compte.get(moi); },
    createParty(c, moi, id, game, max, isPublic, state) {
      if (!/^[A-Z0-9]{5}$/.test(String(id)) || !/^[a-z0-9-]{2,30}$/.test(String(game)) || !(max >= 2 && max <= 4)) throw err("Impossible de créer la partie.");
      const now = ISO();
      try { S.nouveauTour.run(id, game, moi, JSON.stringify([moi]), max | 0, isPublic ? 1 : 0, JSON.stringify(state === undefined ? null : state), now, now); }
      catch (e) { throw err("Impossible de créer la partie."); }
      return ligneTour(S.tour.get(id));
    },
    joinParty(c, moi, p) {
      const t = S.tour.get(String(p && p.id));
      if (!t || t.status !== "waiting") return null;
      const joueurs = JSON.parse(t.players);
      if (joueurs.includes(moi) || joueurs.length >= t.max_players || JSON.stringify(joueurs) !== JSON.stringify(p.players)) return null;
      const r = S.joueursTour.run(JSON.stringify(joueurs.concat([moi])), t.id, t.players);
      if (!r.changes) return null;
      const n = ligneTour(S.tour.get(t.id));
      diffuserTour(n);
      return n;
    },
    getParty(c, moi, id) { return ligneTour(S.tour.get(String(id))); },
    updateParty(c, moi, id, version, patch) {
      const t = S.tour.get(String(id));
      if (!t || !estJoueur(t, moi)) throw err("Coup refusé.");
      patch = patch || {};
      if (Object.keys(patch).some(k => !["state", "turn", "status", "winner"].includes(k))) throw err("Modification interdite");
      const n = {
        state: "state" in patch ? JSON.stringify(patch.state) : t.state,
        turn: "turn" in patch ? patch.turn : t.turn,
        status: "status" in patch ? patch.status : t.status,
        winner: "winner" in patch ? patch.winner : t.winner
      };
      if (!(Number.isInteger(n.turn) && n.turn >= 0 && n.turn <= 3) || !["waiting", "playing", "done"].includes(n.status) || !(n.winner === null || (Number.isInteger(n.winner) && n.winner >= -1 && n.winner <= 3))) throw err("Coup refusé.");
      if (n.state.length > 20000) throw err("Coup refusé.");
      const r = S.majTour.run(n.state, n.turn, n.status, n.winner, ISO(), t.id, version);
      if (!r.changes) return null;
      const joueurs = JSON.parse(t.players);
      if (n.status === "done" && t.status !== "done" && joueurs.length >= 2) {
        if (n.winner === -1) joueurs.forEach(j => S.nul.run(j));
        else if (n.winner >= 0 && n.winner < joueurs.length) joueurs.forEach((j, i) => (i === n.winner ? S.gagne : S.perd).run(j));
      }
      const nt = ligneTour(S.tour.get(t.id));
      diffuserTour(nt);
      return nt;
    },
    watchParty(c, moi, id) { id = String(id); if (!abonnesTour.has(id)) abonnesTour.set(id, new Set()); abonnesTour.get(id).add(c); return true; },
    unwatchParty(c, moi, id) { const s = abonnesTour.get(String(id)); if (s) s.delete(c); return true; },
    openParties(c, moi, game) {
      const depuis = new Date(Date.now() - 20 * 60000).toISOString();
      return (game ? S.toursOuvertsJeu.all(depuis, String(game)) : S.toursOuverts.all(depuis)).map(r => Object.assign({}, r, { players: JSON.parse(r.players) }));
    },
    findPseudo(c, moi, pseudo) { const r = S.compteParPseudo.get(String(pseudo || "")); return r ? { id: r.id, pseudo: r.pseudo } : null; },
    social(c, moi) { return { links: S.liens.all(moi, moi), blocked: S.bloques.all(moi).map(r => r.bloque) }; },
    askFriend(c, moi, id) {
      id = String(id);
      if (id === moi || !S.compte.get(id)) throw err("Demande impossible.");
      if (S.estBloque.get(moi, id, id, moi)) throw err("Demande impossible.");
      if (S.lien.get(id, moi)) throw err("Cette personne t'a déjà fait une demande : accepte-la.");
      if (S.lien.get(moi, id)) throw err("Demande déjà envoyée.");
      if (S.demandesDuJour.get(moi, new Date(Date.now() - 86400000).toISOString()).n >= 30) throw err("Trop de demandes d'ami aujourd'hui.");
      S.demander.run(moi, id, ISO());
      return true;
    },
    acceptFriend(c, moi, id) { if (!S.accepter.run(String(id), moi).changes) throw err("Impossible d'accepter."); return true; },
    removeFriend(c, moi, id) { id = String(id); S.retirer.run(moi, id, id, moi); return true; },
    block(c, moi, id) {
      id = String(id);
      if (id === moi || !S.compte.get(id)) throw err("Impossible de bloquer.");
      S.bloquer.run(moi, id, ISO()); S.retirer.run(moi, id, id, moi); return true;
    },
    unblock(c, moi, id) { S.debloquer.run(moi, String(id)); return true; },
    report(c, moi, id, raison, messageId, extrait) {
      raison = String(raison || "").slice(0, 200);
      if (!raison || !S.compte.get(String(id))) throw err("Signalement impossible.");
      S.signaler.run(moi, String(id), raison, Number.isInteger(messageId) ? messageId : null, extrait ? String(extrait).slice(0, 300) : null, ISO());
      return true;
    },
    messages(c, moi, id) { id = String(id); return S.msgs.all(moi, id, id, moi).reverse(); },
    sendMessage(c, moi, id, texte) {
      id = String(id); texte = String(texte || "");
      if (texte.length < 1 || texte.length > 300) throw err("Message non envoyé.");
      if (grossier(texte)) throw err("Ce message contient un mot interdit.");
      if (!S.sontAmis.get(moi, id, id, moi) || S.estBloque.get(moi, id, id, moi)) throw err("Tu ne peux écrire qu'à tes amis.");
      if (S.msgsMinute.get(moi, new Date(Date.now() - 60000).toISOString()).n >= 20) throw err("Doucement ! Attends un peu avant d'écrire.");
      const r = S.nouveauMsg.run(moi, id, texte, ISO());
      const m = { id: Number(r.lastInsertRowid), de: moi, a: id, texte, created_at: ISO() };
      pousserCompte(moi, { t: "evt", k: "message", d: m }); pousserCompte(id, { t: "evt", k: "message", d: m });
      return m;
    },
    partyMsgs(c, moi, id) { const t = S.tour.get(String(id)); if (!estJoueur(t, moi)) return []; return S.pmsgs.all(t.id).reverse(); },
    sendPartyMsg(c, moi, id, code) {
      const t = S.tour.get(String(id));
      if (!estJoueur(t, moi) || !(Number.isInteger(code) && code >= 0 && code <= 7)) throw err("Message non envoyé.");
      const r = S.nouveauPmsg.run(t.id, moi, code, ISO());
      const m = { id: Number(r.lastInsertRowid), partie: t.id, de: moi, code, created_at: ISO() };
      JSON.parse(t.players).forEach(j => pousserCompte(j, { t: "evt", k: "pmsg", d: m }));
      return true;
    },
    leaderboard() { return S.classement.all(); },
    pseudos(c, moi, ids) {
      const out = {};
      [...new Set((Array.isArray(ids) ? ids : []).slice(0, 200).map(String))].forEach(id => { const r = S.compte.get(id); if (r) out[id] = r.pseudo; });
      return out;
    }
  };
  function diffuserTour(t) { (abonnesTour.get(t.id) || new Set()).forEach(c => pousser(c, { t: "evt", k: "partie", d: t })); }
  setInterval(() => { try { S.vieuxTours.run(new Date(Date.now() - 7 * 86400000).toISOString()); } catch (e) { /* plus tard */ } }, 3600000).unref();

  async function rpc(c, m, a) {
    a = Array.isArray(a) ? a : [];
    if (M[m]) return M[m](c, ...a);
    if (A[m]) {
      if (m === "leaderboard") return A.leaderboard();
      if (!c.compteId) throw err("Connecte-toi d'abord.");
      return A[m](c, c.compteId, ...a);
    }
    throw err("Action inconnue.");
  }
  return { rpc, sessionDe, oublier, lier, hacher };
}
module.exports = { creer, hacher };
