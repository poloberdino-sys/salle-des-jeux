/* Importe l'export Supabase (supabase/export-vers-serveur.sql) dans la base du serveur.
   Usage : node importer.js chemin/vers/export.json   (ou le fichier .csv téléchargé)
   On peut le relancer sans risque : ce qui existe déjà n'est pas recopié. Arrête le serveur avant. */
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const fichier = process.argv[2];
if (!fichier) { console.log("Usage : node importer.js chemin/vers/export.json"); process.exit(1); }
let brut = fs.readFileSync(fichier, "utf8").trim().replace(/^﻿/, "");
if (!brut.startsWith("{")) {
  // Export CSV : une ligne d'en-tête « export », puis le JSON entre guillemets (les " sont doublés).
  const debut = brut.indexOf("\n");
  brut = brut.slice(debut + 1).trim();
  if (brut.startsWith('"')) brut = brut.slice(1, brut.endsWith('"') ? -1 : undefined).replace(/""/g, '"');
}
let data;
try { data = JSON.parse(brut); } catch (e) { console.error("Fichier illisible : ce n'est pas l'export attendu."); process.exit(1); }
if (data.export) data = typeof data.export === "string" ? JSON.parse(data.export) : data.export;

const db = new DatabaseSync(process.env.BASE || path.join(__dirname, "donnees.sqlite"));
require("./comptes").creer(db, () => false); // crée les tables si besoin
const iso = (t) => { const d = new Date(t || Date.now()); return isNaN(d) ? new Date().toISOString() : d.toISOString(); };
const compte = db.prepare("INSERT OR IGNORE INTO comptes (id, pseudo, mdp, wins, losses, draws, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
const ami = db.prepare("INSERT OR IGNORE INTO amis (de, a, status, created_at) VALUES (?, ?, ?, ?)");
const bloc = db.prepare("INSERT OR IGNORE INTO blocages (qui, bloque, created_at) VALUES (?, ?, ?)");
const msgExiste = db.prepare("SELECT 1 FROM messages WHERE de = ? AND a = ? AND texte = ? AND created_at = ?");
const msg = db.prepare("INSERT INTO messages (de, a, texte, created_at) VALUES (?, ?, ?, ?)");
const sig = db.prepare("INSERT INTO signalements_comptes (qui, vise, raison, message_id, extrait, created_at) VALUES (?, ?, ?, ?, ?, ?)");
const n = { comptes: 0, sansMotDePasse: 0, amis: 0, blocages: 0, messages: 0, signalements: 0 };
db.exec("BEGIN");
try {
  for (const c of data.comptes || []) {
    if (!c.id || !c.pseudo) continue;
    if (!c.mdp) n.sansMotDePasse++;
    n.comptes += compte.run(String(c.id), String(c.pseudo), String(c.mdp || "!"), c.wins | 0, c.losses | 0, c.draws | 0, iso(c.created_at)).changes;
  }
  for (const a of data.amis || []) n.amis += ami.run(String(a.de), String(a.a), a.status === "ami" ? "ami" : "attente", iso(a.created_at)).changes;
  for (const b of data.blocages || []) n.blocages += bloc.run(String(b.qui), String(b.bloque), iso(b.created_at)).changes;
  for (const m of data.messages || []) {
    const t = iso(m.created_at);
    if (msgExiste.get(String(m.de), String(m.a), String(m.texte), t)) continue;
    msg.run(String(m.de), String(m.a), String(m.texte), t); n.messages++;
  }
  if (n.comptes) for (const s of data.signalements || []) { sig.run(String(s.qui), String(s.vise), String(s.raison || ""), null, s.extrait || null, iso(s.created_at)); n.signalements++; }
  db.exec("COMMIT");
} catch (e) { db.exec("ROLLBACK"); console.error("Import annulé :", e.message); process.exit(1); }
console.log("Importé : " + n.comptes + " comptes, " + n.amis + " liens d'amitié, " + n.blocages + " blocages, " + n.messages + " messages, " + n.signalements + " signalements.");
if (n.sansMotDePasse) console.log(n.sansMotDePasse + " compte(s) sans mot de passe : ils ne pourront pas se connecter.");
console.log("Les joueurs se connectent avec leur pseudo et leur mot de passe habituels.");
