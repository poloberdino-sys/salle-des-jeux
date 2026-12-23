/* Salle des Jeux : connexion au serveur perso (WebSocket), salons en ligne, parties contre l'ordi
   avec les mêmes règles, et vocal entre joueurs (WebRTC, volume réglé par chaque jeu). */
(function () {
"use strict";
const S = window.SDJ;
if (!S) return;
const { h, store } = S;
const cfg = window.SDJ_CONFIG || {};

/* ---------- Styles communs aux salons ---------- */
document.head.append(h("style", {}, `
.salon { width: 100%; max-width: 760px; display: flex; flex-direction: column; gap: 12px; align-items: stretch; }
.salon-carte { border: 2px solid var(--hard); border-radius: 14px; background: var(--surface); padding: 14px; box-shadow: 4px 4px 0 var(--hard); display: flex; flex-direction: column; gap: 10px; }
.salon-carte h3 { margin: 0; font-family: var(--f-display); font-weight: 400; font-size: 1.15rem; }
.salon-ligne { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.salon input[type=text] { border: 2px solid var(--hard); border-radius: 10px; padding: 7px 10px; font: inherit; background: var(--bg); color: var(--ink); min-width: 0; flex: 1 1 140px; }
.salon-code { font-family: var(--f-display); font-size: 1.8rem; letter-spacing: .12em; }
.salon-joueurs { display: flex; flex-wrap: wrap; gap: 6px; }
.salon-joueurs span { border: 2px solid var(--hard); border-radius: 999px; padding: 3px 10px; background: color-mix(in srgb, var(--sky) 18%, var(--surface)); font-weight: 600; }
.salon-joueurs span.hote::after { content: " ★"; color: var(--sun); }
.salon-chat { max-height: 150px; overflow-y: auto; font-size: .92rem; display: flex; flex-direction: column; gap: 2px; }
.salon-chat b { margin-right: 4px; }
.salon-erreur { color: var(--coral); font-weight: 700; min-height: 1.2em; }
.salon-jeu { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.voix-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; font-size: .9rem; }
.voix-bar .on { background: var(--teal); border-color: var(--teal); color: #fff; }
`));

/* ---------- Adresse du serveur ---------- */
let adresseP = null;
function adresse() {
  if (adresseP) return adresseP;
  adresseP = (async () => {
    if (cfg.serveur) return cfg.serveur;
    if (!/^https?:$/.test(location.protocol) || /github\.io$/.test(location.hostname)) return "";
    try {
      const r = await fetch("/sante", { signal: AbortSignal.timeout(3000) });
      const j = await r.json();
      if (j && j.ok) return (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws";
    } catch (e) { /* pas de serveur ici */ }
    return "";
  })();
  return adresseP;
}

/* ---------- Connexion ---------- */
function connecter(url) {
  const ecoute = {}, file = [];
  let ws = null, ferme = false;
  const on = (t, cb) => { (ecoute[t] = ecoute[t] || []).push(cb); };
  const emettre = (t, m) => (ecoute[t] || []).forEach(cb => cb(m));
  const envoyer = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); else file.push(m); };
  ws = new WebSocket(url);
  ws.onopen = () => { while (file.length) ws.send(JSON.stringify(file.shift())); emettre("ouvert"); };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } emettre(m.t, m); emettre("*", m); };
  ws.onclose = () => { if (!ferme) emettre("coupe"); };
  ws.onerror = () => {};
  return { on, envoyer, fermer() { ferme = true; try { ws.close(); } catch (e) { /* déjà fermé */ } } };
}

/* ---------- Vocal : un lien WebRTC par joueur, le volume de chacun est réglable ---------- */
function creerVoix(conn) {
  const ice = cfg.iceServers || [{ urls: "stun:stun.cloudflare.com:3478" }, { urls: "stun:stun.l.google.com:19302" }];
  const pairs = new Map();
  let monId = null, micro = null, actif = false, sourd = false, actx = null;
  const gainsVoulus = {};
  const num = (id) => Number(String(id).replace(/\D/g, "")) || 0;
  function audioCtx() {
    if (actx) return actx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { try { actx = new AC(); } catch (e) { actx = null; } }
    return actx;
  }
  function appliquer(id) {
    const p = pairs.get(id); if (!p) return;
    const g = sourd ? 0 : (gainsVoulus[id] === undefined ? 1 : gainsVoulus[id]);
    if (p.gain) p.gain.gain.setTargetAtTime(g, p.gain.context.currentTime, 0.08);
    else if (p.audio) { try { p.audio.volume = Math.max(0, Math.min(1, g)); } catch (e) { /* iOS */ } }
  }
  function brancherMicro(p) { if (micro && p.tr && !p.tr.sender.track) p.tr.sender.replaceTrack(micro.getAudioTracks()[0]).catch(() => {}); }
  function nouveau(id, appelant) {
    const pc = new RTCPeerConnection({ iceServers: ice });
    const p = { pc, audio: null, gain: null, tr: null };
    pairs.set(id, p);
    if (appelant) { p.tr = pc.addTransceiver("audio", { direction: "sendrecv" }); brancherMicro(p); }
    pc.onicecandidate = (e) => { if (e.candidate) conn.envoyer({ t: "rtc", a: id, d: { ice: e.candidate } }); };
    pc.ontrack = (e) => {
      const flux = e.streams[0] || new MediaStream([e.track]);
      const audio = new Audio(); audio.autoplay = true; audio.srcObject = flux; p.audio = audio;
      const ctx = audioCtx();
      if (ctx) {
        audio.muted = true; // Chrome ne donne le son à WebAudio que si l'élément joue (même muet).
        const src = ctx.createMediaStreamSource(flux), g = ctx.createGain();
        src.connect(g); g.connect(ctx.destination); p.gain = g;
      }
      audio.play().catch(() => {});
      appliquer(id);
    };
    return p;
  }
  async function appeler(id) {
    const p = nouveau(id, true);
    const offre = await p.pc.createOffer();
    await p.pc.setLocalDescription(offre);
    conn.envoyer({ t: "rtc", a: id, d: { sdp: p.pc.localDescription } });
  }
  conn.on("rtc", async (m) => {
    const d = m.d || {};
    let p = pairs.get(m.de);
    try {
      if (d.sdp && d.sdp.type === "offer") {
        if (p) { p.pc.close(); pairs.delete(m.de); }
        p = nouveau(m.de, false);
        await p.pc.setRemoteDescription(d.sdp);
        p.tr = p.pc.getTransceivers()[0];
        if (p.tr) { p.tr.direction = "sendrecv"; brancherMicro(p); }
        const rep = await p.pc.createAnswer();
        await p.pc.setLocalDescription(rep);
        conn.envoyer({ t: "rtc", a: m.de, d: { sdp: p.pc.localDescription } });
      } else if (d.sdp && d.sdp.type === "answer" && p) await p.pc.setRemoteDescription(d.sdp);
      else if (d.ice && p) await p.pc.addIceCandidate(d.ice);
    } catch (e) { /* lien raté : on réessaiera au prochain changement de salle */ }
  });
  return {
    pairs,
    moi(id) { monId = id; },
    membres(ids) {
      ids.forEach(id => { if (id !== monId && !pairs.has(id) && num(monId) < num(id)) appeler(id).catch(() => {}); });
      [...pairs.keys()].forEach(id => { if (!ids.includes(id)) { pairs.get(id).pc.close(); pairs.delete(id); } });
    },
    gains(map) { Object.assign(gainsVoulus, map || {}); pairs.forEach((_, id) => appliquer(id)); },
    toutAFond() { Object.keys(gainsVoulus).forEach(k => delete gainsVoulus[k]); pairs.forEach((_, id) => appliquer(id)); },
    async micro(oui) {
      const ctx = audioCtx(); if (ctx && ctx.state === "suspended") ctx.resume();
      pairs.forEach(p => { if (p.audio) p.audio.play().catch(() => {}); });
      if (oui && !micro) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Ce navigateur ne permet pas le micro ici.");
        micro = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      }
      if (micro) micro.getAudioTracks().forEach(t => { t.enabled = !!oui; });
      pairs.forEach(brancherMicro);
      actif = !!oui; return actif;
    },
    sourdine(oui) { sourd = !!oui; const ctx = audioCtx(); if (ctx && ctx.state === "suspended") ctx.resume(); pairs.forEach((_, id) => appliquer(id)); },
    get actif() { return actif; },
    stop() { pairs.forEach(p => p.pc.close()); pairs.clear(); if (micro) micro.getTracks().forEach(t => t.stop()); micro = null; if (actx) actx.close().catch(() => {}); actx = null; }
  };
}
function barreVoix(voix, note) {
  const bMic = h("button", { class: "btn ghost small", type: "button" }, "🎤 Activer le micro");
  const bSon = h("button", { class: "btn ghost small", type: "button" }, "🔊 Son des autres : oui");
  const info = h("span", { class: "game-help" }, note || "");
  let sourd = false;
  bMic.addEventListener("click", async () => {
    try { const on = await voix.micro(!voix.actif); bMic.textContent = on ? "🎤 Micro ouvert (cliquer pour couper)" : "🎤 Micro coupé"; bMic.classList.toggle("on", on); info.textContent = note || ""; }
    catch (e) { info.textContent = "Micro refusé ou introuvable. Autorise le micro dans le navigateur."; }
  });
  bSon.addEventListener("click", () => { sourd = !sourd; voix.sourdine(sourd); bSon.textContent = sourd ? "🔇 Son des autres : non" : "🔊 Son des autres : oui"; });
  return h("div", { class: "voix-bar" }, bMic, bSon, info);
}

/* ---------- Partie locale : les ordis jouent avec les mêmes règles que le serveur ---------- */
function partieLocale(R, joueurs, ctrl) {
  const st = R.creer(joueurs, Date.now());
  let derniere = -1;
  const pousser = () => ctrl.vue(R.vue(st, "moi"));
  const minuteur = setInterval(() => {
    const change = R.tick ? R.tick(st, Date.now()) : false;
    if (R.continu || change) pousser();
    if (!R.continu && st.version !== derniere) { derniere = st.version; pousser(); }
  }, R.periode ? 25 : R.continu ? 50 : 120);
  pousser();
  return {
    envoyer(m) { if (R.action(st, "moi", m, Date.now())) pousser(); },
    etat: st,
    stop() { clearInterval(minuteur); }
  };
}

/* ---------- Salon en ligne ---------- */
const JEUX = {};
function ouvrirSalon(zone, opts) {
  let jeu = opts.jeu;
  const corps = h("div", { class: "salon" });
  zone.append(corps);
  let conn = null, voix = null, monId = null, salle = null, ctrl = null, ctrlJeu = null, fini = false;
  const erreur = h("div", { class: "salon-erreur", "aria-live": "polite" });
  const chatLog = h("div", { class: "salon-chat", "aria-live": "polite" });
  const ecouteChat = [];
  function vider() { corps.textContent = ""; }
  function arreterJeu() { if (ctrl) { ctrl.stop(); ctrl = null; ctrlJeu = null; } }
  function quitter() { fini = true; arreterJeu(); if (voix) voix.stop(); if (conn) conn.fermer(); }

  function accueil(url) {
    vider();
    const compte = window.SDJ_COMPTE && window.SDJ_COMPTE.pseudo && window.SDJ_COMPTE.pseudo();
    const pseudo = h("input", { type: "text", maxlength: "16", placeholder: "Ton pseudo", value: compte || store.get("pseudo-invite", "") });
    if (compte) pseudo.disabled = true;
    const prive = !!((window.SDJ_REGLES || {})[jeu] || {}).PRIVE;
    const code = h("input", { type: "text", maxlength: "5", placeholder: "Code (5 lettres)", value: opts.code || "", style: "text-transform:uppercase" });
    const go = (premier) => {
      const p = pseudo.value.trim();
      if (!compte && !/^[A-Za-z0-9_-]{3,16}$/.test(p)) { erreur.textContent = "Choisis un pseudo de 3 à 16 lettres ou chiffres."; return; }
      if (!compte) store.set("pseudo-invite", p);
      demarrer(url, p, premier);
    };
    corps.append(h("div", { class: "salon-carte" },
      h("h3", {}, "Jouer en ligne"),
      compte ? h("div", {}, "Tu joues avec ton compte : ", h("b", {}, compte)) : h("div", { class: "salon-ligne" }, h("span", {}, "Pseudo :"), pseudo),
      h("div", { class: "salon-ligne" },
        h("button", { class: "btn", type: "button", onclick: () => go({ t: "creer", jeu, prive: true }) }, "Créer une partie privée"),
        prive ? null : h("button", { class: "btn ghost", type: "button", onclick: () => go({ t: "rapide", jeu }) }, "Partie rapide")),
      h("div", { class: "salon-ligne" }, code, h("button", { class: "btn ghost", type: "button", onclick: () => { if (code.value.trim().length < 5) { erreur.textContent = "Le code fait 5 caractères."; return; } go({ t: "rejoindre", code: code.value.trim().toUpperCase() }); } }, "Rejoindre")),
      erreur));
    if (opts.code && (compte || store.get("pseudo-invite", ""))) go({ t: "rejoindre", code: opts.code });
  }

  async function demarrer(url, pseudo, premier) {
    erreur.textContent = "Connexion au serveur…";
    let jeton = null;
    try { jeton = window.SDJ_COMPTE && window.SDJ_COMPTE.jeton ? await window.SDJ_COMPTE.jeton() : null; } catch (e) { jeton = null; }
    conn = connecter(url);
    voix = creerVoix(conn); S.reseau.derniereVoix = voix;
    conn.on("ouvert", () => conn.envoyer({ t: "bonjour", pseudo, jeton }));
    conn.on("coupe", () => { if (fini) return; arreterJeu(); vider(); corps.append(h("div", { class: "salon-carte" }, h("h3", {}, "Connexion perdue"), h("div", {}, "Le serveur ne répond plus. Il est peut-être éteint."), h("button", { class: "btn", type: "button", onclick: () => { conn = null; accueil(url); } }, "Réessayer"))); });
    conn.on("erreur", (m) => { erreur.textContent = m.msg; if (ctrl && ctrl.erreur) ctrl.erreur(m.msg); });
    conn.on("info", (m) => { erreur.textContent = m.msg; });
    conn.on("bienvenue", (m) => { monId = m.id; voix.moi(m.id); erreur.textContent = ""; conn.envoyer(premier); });
    conn.on("sorti", () => { salle = null; arreterJeu(); accueil(url); });
    conn.on("chat", (m) => {
      chatLog.append(h("div", {}, h("b", {}, m.pseudo + " :"), m.txt)); chatLog.scrollTop = 1e6;
      ecouteChat.forEach(cb => cb(m));
    });
    conn.on("salle", (m) => {
      const avant = salle; salle = m; jeu = m.jeu;
      if (history.replaceState && m.prive && location.hash !== "#salle-" + m.code) history.replaceState(null, "", "#salle-" + m.code);
      voix.membres(m.joueurs.map(j => j.id));
      if (!m.enJeu) { arreterJeu(); voix.toutAFond(); afficherSalle(); }
      else if (!avant || !avant.enJeu || !ctrl) lancerJeu();
    });
    conn.on("vue", (m) => { if (!ctrl) lancerJeu(); if (ctrl) ctrl.vue(m.v); });
  }

  function afficherSalle() {
    vider();
    const estHote = salle.hote === monId;
    const lien = location.origin + location.pathname + "#salle-" + salle.code;
    const nb = salle.joueurs.length;
    const ordis = h("div", { class: "salon-ligne" });
    if (salle.sansOrdis) ordis.append(h("span", { class: "game-help" }, "Ce jeu se joue entre humains, sans ordis."));
    else if (estHote) {
      const moins = h("button", { class: "btn ghost small", type: "button", onclick: () => conn.envoyer({ t: "bots", n: salle.bots - 1 }) }, "−");
      const plus = h("button", { class: "btn ghost small", type: "button", onclick: () => conn.envoyer({ t: "bots", n: salle.bots + 1 }) }, "+");
      ordis.append(h("span", {}, "Ordis en plus :"), moins, h("b", {}, String(salle.bots)), plus);
    } else if (salle.bots) ordis.append(h("span", {}, salle.bots + " ordi" + (salle.bots > 1 ? "s" : "") + " en plus"));
    const total = nb + salle.bots;
    const lancer = h("button", { class: "btn", type: "button", onclick: () => conn.envoyer({ t: "lancer" }) }, "Lancer la partie (" + total + " joueurs)");
    lancer.disabled = total < salle.min;
    const msg = h("input", { type: "text", maxlength: "140", placeholder: "Écrire un message" });
    const envoyerMsg = () => { if (msg.value.trim()) { conn.envoyer({ t: "chat", txt: msg.value }); msg.value = ""; } };
    msg.addEventListener("keydown", (e) => { if (e.key === "Enter") envoyerMsg(); });
    const copier = h("button", { class: "btn ghost small", type: "button", onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(lien).then(() => { copier.textContent = "Lien copié !"; }, () => {}); } }, "Copier le lien");
    corps.append(h("div", { class: "salon-carte" },
      h("div", { class: "salon-ligne" }, h("span", {}, salle.prive ? "Code de la partie :" : "Partie publique"), salle.prive ? h("span", { class: "salon-code" }, salle.code) : null, salle.prive ? copier : null),
      h("h3", {}, "Joueurs (" + nb + "/" + salle.max + ")"),
      h("div", { class: "salon-joueurs" }, ...salle.joueurs.map(j => h("span", { class: j.id === salle.hote ? "hote" : "" }, j.pseudo + (j.id === monId ? " (toi)" : "")))),
      ordis,
      estHote ? h("div", { class: "salon-ligne" }, lancer, total < salle.min ? h("span", { class: "game-help" }, "Il faut " + salle.min + " joueurs au moins : " + (salle.sansOrdis ? "invite des amis avec le code." : "ajoute des ordis.")) : null)
        : h("div", { class: "game-help" }, "L'hôte (★) lance la partie quand tout le monde est là."),
      barreVoix(voix, "Le vocal marche dès que deux joueurs ont ouvert la page."),
      chatLog, h("div", { class: "salon-ligne" }, msg, h("button", { class: "btn ghost small", type: "button", onclick: envoyerMsg }, "Envoyer")),
      h("div", { class: "salon-ligne" }, h("button", { class: "btn ghost small", type: "button", onclick: () => conn.envoyer({ t: "quitter" }) }, "Quitter la salle")),
      erreur));
  }

  function lancerJeu() {
    if (ctrl || !salle) return;
    vider();
    const z = h("div", { class: "salon-jeu" });
    corps.append(z);
    ctrlJeu = JEUX[jeu];
    if (!ctrlJeu) { corps.append(h("div", {}, "Ce jeu n'est pas sur cette page.")); return; }
    ctrl = ctrlJeu.demarrer(z, {
      enLigne: true, moi: monId, voix,
      envoyer: (m) => conn.envoyer({ t: "jeu", m }),
      chat: (txt) => conn.envoyer({ t: "chat", txt }),
      surChat: (cb) => ecouteChat.push(cb),
      estHote: () => salle && salle.hote === monId,
      rejouer: () => conn.envoyer({ t: "lancer" }),
      retour: () => conn.envoyer({ t: "retour" }),
      quitter: () => conn.envoyer({ t: "quitter" })
    });
    z.append(barreVoix(voix, jeu === "abysses" ? "Tu entends les joueurs proches de toi. En réunion, tout le monde s'entend." : ""));
  }

  adresse().then(url => {
    if (fini) return;
    if (!url) {
      corps.append(h("div", { class: "salon-carte" }, h("h3", {}, "Serveur de jeu pas encore branché"),
        h("div", {}, "Les parties en ligne de ce jeu passent par le serveur de la Salle des Jeux. Il n'est pas encore en marche : en attendant, joue contre les ordis.")));
      return;
    }
    accueil(url);
  });
  return quitter;
}

/* ---------- Page d'un jeu qui se joue contre les ordis ou en ligne, avec les mêmes règles ---------- */
function page(id, opts) {
  opts = opts || {};
  return function mount(stage) {
    const R = window.SDJ_REGLES[id];
    const choix = []; for (let k = R.MIN; k <= R.MAX; k++) choix.push(k);
    let mode = R.SANS_ORDIS ? "ligne" : "ordi", n = store.get(id + "-nb", opts.defaut || Math.min(4, R.MAX)), partie = null, ctrl = null, stopSalon = null;
    if (!choix.includes(n)) n = R.MIN;
    const zone = h("div", { class: "salon-jeu" }), reglages = h("div", { class: "bar" });
    function arreter() { if (partie) partie.stop(); if (ctrl) ctrl.stop(); partie = ctrl = null; if (stopSalon) stopSalon(); stopSalon = null; zone.textContent = ""; }
    function local() {
      arreter();
      const joueurs = [{ id: "moi", pseudo: "Toi" }];
      for (let i = 1; i < n; i++) joueurs.push({ id: "o" + i, pseudo: "Ordi " + i, bot: true });
      ctrl = JEUX[id].demarrer(zone, { enLigne: false, envoyer: (m) => partie && partie.envoyer(m), rejouer: local });
      partie = partieLocale(R, joueurs, ctrl);
    }
    function barre() {
      reglages.textContent = "";
      if (!R.SANS_ORDIS) reglages.append(S.seg([["ordi", "Contre les ordis"], ["ligne", "En ligne"]], mode, (m) => { mode = m; barre(); go(); }));
      if (mode === "ordi") {
        if (choix.length > 1) reglages.append(S.seg(choix.map((k, i) => [k, i ? String(k) : k + " joueurs"]), n, (x) => { n = x; store.set(id + "-nb", x); local(); }));
        reglages.append(h("button", { class: "btn ghost", type: "button", onclick: (e) => { e.currentTarget.blur(); local(); } }, "Nouvelle partie"));
      }
    }
    function go() { arreter(); if (mode === "ordi") local(); else stopSalon = ouvrirSalon(zone, { jeu: id }); }
    barre(); stage.append(reglages, zone); go();
    return arreter;
  };
}
/* Boutons de fin de partie, les mêmes pour tous les jeux. */
function boutonsFin(ctx) {
  if (!ctx.enLigne) return h("div", { class: "bar" }, h("button", { class: "btn", type: "button", onclick: ctx.rejouer }, "Rejouer"));
  if (ctx.estHote()) return h("div", { class: "bar" }, h("button", { class: "btn", type: "button", onclick: ctx.rejouer }, "Rejouer"), h("button", { class: "btn ghost", type: "button", onclick: ctx.retour }, "Retour au salon"));
  return h("div", { class: "bar" }, h("span", { class: "game-help" }, "L'hôte (★) peut relancer une partie."));
}

/* Lien direct vers une salle : #salle-CODE */
window.SDJ_ROUTES = Object.assign(window.SDJ_ROUTES || {}, {
  /* #direct-<jeu> : le salon en ligne d'un jeu qui se joue aussi sur le même écran. */
  direct: { title: "Jouer en ligne", help: "", mount(stage, id) {
    const g = S.games.find(x => x.id === id), z = h("div", { class: "salon-jeu" });
    if (!g || !JEUX[id]) { stage.append(h("div", { class: "status" }, "Ce jeu ne se joue pas en ligne."), h("a", { class: "btn", href: "#accueil" }, "Voir tous les jeux")); return null; }
    document.getElementById("game-title").textContent = g.title + " en ligne";
    document.getElementById("game-help").textContent = JEUX[id].aide || g.help;
    stage.append(z, h("div", { class: "bar" }, h("a", { class: "btn ghost small", href: "#" + id }, "Jouer sur cet écran")));
    return ouvrirSalon(z, { jeu: id });
  } },
  salle: { title: "Partie en ligne", help: "Entre ton pseudo pour rejoindre la partie.", mount(stage, code) {
    const z = h("div", { class: "salon-jeu" });
    stage.append(z);
    const c = String(code || "").toUpperCase();
    const stop = ouvrirSalon(z, { jeu: "*", code: c });
    return () => stop && stop();
  } }
});

if (/^#(salle|direct)-/.test(location.hash)) setTimeout(() => S.route(), 0);
S.reseau = { adresse, connecter, creerVoix, barreVoix, partieLocale, ouvrirSalon, page, boutonsFin, jeux: JEUX };
})();
