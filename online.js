/* Salle des Jeux : comptes et parties en ligne (Supabase). */
(function () {
"use strict";
const SDJ = window.SDJ;
if (!SDJ) return;
const { h, seg, stat } = SDJ;

/* ---------- Accès aux données ---------- */
const PSEUDO_RE = /^[A-Za-z0-9_-]{3,16}$/;
function makeApi(cfg) {
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  const emailOf = (pseudo) => pseudo.toLowerCase() + "@" + cfg.emailDomain;
  const err = (e, fallback) => { const m = (e && e.message) || fallback; return new Error(m); };
  async function profile(id) {
    const { data } = await sb.from("profiles").select("id,pseudo,wins,losses,draws").eq("id", id).maybeSingle();
    return data;
  }
  return {
    async getUser() {
      const { data } = await sb.auth.getSession();
      const u = data.session && data.session.user;
      if (!u) return null;
      return (await profile(u.id)) || { id: u.id, pseudo: (u.user_metadata && u.user_metadata.pseudo) || "?", wins: 0, losses: 0, draws: 0 };
    },
    onAuth(cb) { sb.auth.onAuthStateChange(() => cb()); },
    async signUp(pseudo, password) {
      const { error } = await sb.auth.signUp({ email: emailOf(pseudo), password, options: { data: { pseudo } } });
      if (error) {
        if (/registered|exists/i.test(error.message)) throw new Error("Ce pseudo est déjà pris.");
        throw err(error, "Inscription impossible.");
      }
      let { data } = await sb.auth.getSession();
      if (!data.session) {
        const r = await sb.auth.signInWithPassword({ email: emailOf(pseudo), password });
        if (r.error || !r.data.session) throw new Error("Compte créé, mais la connexion a échoué. Le site n'est pas encore complètement réglé : réessaie un peu plus tard.");
      }
    },
    async signIn(pseudo, password) {
      const { error } = await sb.auth.signInWithPassword({ email: emailOf(pseudo), password });
      if (error) {
        if (/not confirmed/i.test(error.message)) throw new Error("Ce compte n'est pas activé. Le site n'est pas encore complètement réglé : réessaie un peu plus tard.");
        throw new Error("Pseudo ou mot de passe incorrect.");
      }
    },
    async signOut() { await sb.auth.signOut(); },
    async createMatch(id, game, state) {
      const { data: s } = await sb.auth.getSession();
      const { data, error } = await sb.from("matches").insert({ id, game, state, p1: s.session.user.id, turn: 1, status: "waiting", version: 0 }).select().single();
      if (error) throw err(error, "Impossible de créer la partie.");
      return data;
    },
    async joinMatch(id) {
      const { data: s } = await sb.auth.getSession();
      const { data, error } = await sb.from("matches").update({ p2: s.session.user.id, status: "playing" })
        .eq("id", id).eq("status", "waiting").is("p2", null).select().maybeSingle();
      if (error) throw err(error, "Impossible de rejoindre.");
      return data;
    },
    async getMatch(id) {
      const { data } = await sb.from("matches").select("*").eq("id", id).maybeSingle();
      return data;
    },
    async updateMatch(id, version, patch) {
      const { data, error } = await sb.from("matches").update(Object.assign({}, patch, { version: version + 1, updated_at: new Date().toISOString() }))
        .eq("id", id).eq("version", version).select().maybeSingle();
      if (error) throw err(error, "Coup refusé.");
      return data;
    },
    watchMatch(id, cb) {
      const ch = sb.channel("match-" + id)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "matches", filter: "id=eq." + id }, (p) => cb(p.new))
        .subscribe();
      return () => sb.removeChannel(ch);
    },
    async openMatches() {
      const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
      const { data } = await sb.from("matches").select("id,game,p1,created_at").eq("status", "waiting").gte("created_at", since).order("created_at", { ascending: false }).limit(12);
      return data || [];
    },
    async leaderboard() {
      const { data } = await sb.from("profiles").select("id,pseudo,wins,losses,draws").order("wins", { ascending: false }).limit(10);
      return data || [];
    },
    async pseudos(ids) {
      const list = ids.filter(Boolean);
      if (!list.length) return {};
      const { data } = await sb.from("profiles").select("id,pseudo").in("id", list);
      const out = {}; (data || []).forEach(p => { out[p.id] = p.pseudo; }); return out;
    }
  };
}

/* ---------- Règles des jeux en ligne (communes aux deux joueurs) ---------- */
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const DOTS_N = 4, DOTS_S = 2 * DOTS_N + 1;
const dotsSides = (r, c) => [(r - 1) + "," + c, (r + 1) + "," + c, r + "," + (c - 1), r + "," + (c + 1)];
const dotsBoxesOf = (k) => { const [r, c] = k.split(",").map(Number); return (r % 2 === 0 ? [[r - 1, c], [r + 1, c]] : [[r, c - 1], [r, c + 1]]).filter(([a, b]) => a > 0 && b > 0 && a < DOTS_S && b < DOTS_S); };
const RULES = {
  morpion: {
    title: "Morpion", init: () => ({ b: Array(9).fill(0) }),
    play(st, mv, p) {
      if (typeof mv !== "number" || st.b[mv]) return null;
      const b = st.b.slice(); b[mv] = p;
      const won = LINES.find(l => b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]);
      return { state: { b, line: won || null }, next: 3 - p, winner: won ? p : (b.every(Boolean) ? 0 : null) };
    }
  },
  quatre: {
    title: "Quatre alignés", init: () => ({ g: Array.from({ length: 7 }, () => Array(6).fill(0)) }),
    play(st, x, p) {
      const g = st.g.map(c => c.slice());
      let y = -1; for (let k = 5; k >= 0; k--) if (!g[x] || !g[x][k]) { y = k; break; }
      if (!g[x] || y < 0) return null;
      g[x][y] = p;
      let line = null;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const l = [[x, y]];
        for (const s of [1, -1]) for (let i = 1; ; i++) { const nx = x + dx * i * s, ny = y + dy * i * s; if (nx < 0 || ny < 0 || nx > 6 || ny > 5 || g[nx][ny] !== p) break; l.push([nx, ny]); }
        if (l.length >= 4) { line = l; break; }
      }
      return { state: { g, line }, next: 3 - p, winner: line ? p : (g.every(c => c.every(Boolean)) ? 0 : null) };
    }
  },
  pipopipette: {
    title: "Pipopipette", init: () => ({ lines: {}, boxes: {} }),
    play(st, k, p) {
      if (typeof k !== "string" || st.lines[k]) return null;
      const [r, c] = k.split(",").map(Number);
      if (!(r >= 0 && c >= 0 && r < DOTS_S && c < DOTS_S) || (r + c) % 2 !== 1) return null;
      const lines = Object.assign({}, st.lines, { [k]: p }), boxes = Object.assign({}, st.boxes);
      let got = false;
      for (const [a, b] of dotsBoxesOf(k)) if (dotsSides(a, b).every(s => lines[s])) { boxes[a + "," + b] = p; got = true; }
      let winner = null;
      if (Object.keys(boxes).length === DOTS_N * DOTS_N) {
        const n1 = Object.values(boxes).filter(v => v === 1).length, n2 = DOTS_N * DOTS_N - n1;
        winner = n1 === n2 ? 0 : (n1 > n2 ? 1 : 2);
      }
      return { state: { lines, boxes }, next: got ? p : 3 - p, winner };
    }
  }
};

/* ---------- Affichage des plateaux en ligne ---------- */
function drawBoard(game, st, canPlay, onMove) {
  if (game === "morpion") {
    const g = h("div", { class: "ttt" });
    st.b.forEach((v, i) => {
      const b = h("button", { type: "button", class: (v ? (v === 1 ? "x" : "o") : "") + (st.line && st.line.includes(i) ? " win" : ""), "aria-label": "Case " + (i + 1) }, v ? (v === 1 ? "X" : "O") : "");
      b.disabled = !canPlay || !!v; b.addEventListener("click", () => onMove(i)); g.append(b);
    });
    return g;
  }
  if (game === "quatre") {
    const g = h("div", { class: "c4" });
    const win = new Set((st.line || []).map(([x, y]) => x + "," + y));
    st.g.forEach((col, x) => {
      const b = h("button", { type: "button", class: "c4col", "aria-label": "Colonne " + (x + 1) });
      col.forEach((v, y) => b.append(h("span", { class: "c4cell" + (v ? " p" + v : "") + (win.has(x + "," + y) ? " win" : "") })));
      b.disabled = !canPlay || !!col[0]; b.addEventListener("click", () => onMove(x)); g.append(b);
    });
    return g;
  }
  const g = h("div", { class: "dots" });
  const tpl = Array.from({ length: DOTS_S }, (_, i) => i % 2 ? "1fr" : "12px").join(" ");
  g.style.gridTemplateColumns = tpl; g.style.gridTemplateRows = tpl;
  for (let r = 0; r < DOTS_S; r++) for (let c = 0; c < DOTS_S; c++) {
    const k = r + "," + c;
    if (r % 2 === 0 && c % 2 === 0) g.append(h("span", { class: "d" }));
    else if (r % 2 === 1 && c % 2 === 1) g.append(h("span", { class: "bx" + (st.boxes[k] ? " p" + st.boxes[k] : "") }));
    else { const b = h("button", { type: "button", class: "ln" + (st.lines[k] ? " p" + st.lines[k] : ""), "aria-label": "Trait" }); b.disabled = !canPlay || !!st.lines[k]; b.addEventListener("click", () => onMove(k)); g.append(b); }
  }
  return g;
}

/* ---------- Application ---------- */
const cfg = window.SDJ_CONFIG || {};
let api = window.SDJ_MOCK_API || null;
if (!api) {
  if (!cfg.url || !cfg.anonKey || !window.supabase) {
    console.warn("Salle des Jeux : Supabase n'est pas configuré, le jeu en ligne reste caché.");
    return;
  }
  api = makeApi(cfg);
}
let me = null;
const slot = document.getElementById("account-slot");
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
const safeText = (s) => String(s == null ? "" : s);

function header() {
  slot.textContent = "";
  if (me) {
    slot.append(h("a", { href: "#en-ligne", class: "acct-link" }, "Connecté : " + safeText(me.pseudo)));
  } else {
    slot.append(h("a", { href: "#compte", class: "acct-link" }, "Se connecter ou créer un compte"));
  }
}
function homeShelf() {
  const shelf = document.getElementById("shelf-online");
  shelf.hidden = false; shelf.textContent = "";
  shelf.append(
    h("div", { class: "shelf-head" }, h("h2", {}, "En ligne"), h("span", {}, "joue contre un ami sur un autre appareil")),
    h("div", { class: "online-band" },
      h("div", { class: "online-copy" },
        h("b", {}, me ? "Salut " + safeText(me.pseudo) + " !" : "Crée ton compte pour jouer en ligne"),
        h("span", {}, "Morpion, Quatre alignés et Pipopipette se jouent à distance. Crée une partie, envoie le code à ton ami, et c'est parti.")),
      h("a", { class: "btn", href: me ? "#en-ligne" : "#compte" }, me ? "Aller au salon" : "Créer un compte"))
  );
  const foot = document.getElementById("foot");
  if (foot) foot.textContent = "Les records solo restent sur cet appareil. Les victoires en ligne comptent dans le classement.";
}
async function refreshMe() { try { me = await api.getUser(); } catch (e) { me = null; } header(); homeShelf(); }

/* Page compte */
function mountCompte(stage) {
  if (me) {
    stage.append(
      h("div", { class: "status" }, "Tu es connecté en tant que " + safeText(me.pseudo) + "."),
      h("div", { class: "bar" },
        h("a", { class: "btn", href: "#en-ligne" }, "Aller au salon"),
        h("button", { class: "btn ghost", type: "button", onclick: async () => { await api.signOut(); await refreshMe(); location.hash = "accueil"; } }, "Se déconnecter"))
    );
    return;
  }
  let mode = "signup";
  const pseudo = h("input", { id: "f-pseudo", type: "text", autocomplete: "username", maxlength: "16", required: "", placeholder: "ex. Comete_42" });
  const pw = h("input", { id: "f-pw", type: "password", autocomplete: "new-password", minlength: "6", required: "" });
  const msg = h("div", { class: "status", "aria-live": "polite" });
  const submit = h("button", { class: "btn", type: "submit" }, "Créer mon compte");
  const form = h("form", { class: "acct-form" },
    h("label", { for: "f-pseudo" }, "Pseudo"), pseudo,
    h("small", {}, "3 à 16 lettres, chiffres, - ou _. C'est ce que les autres joueurs verront."),
    h("label", { for: "f-pw" }, "Mot de passe"), pw,
    h("small", {}, "Au moins 6 caractères. Pas besoin d'e-mail, alors retiens-le bien."),
    submit, msg);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const p = pseudo.value.trim();
    if (!PSEUDO_RE.test(p)) { msg.textContent = "Le pseudo doit faire 3 à 16 caractères : lettres, chiffres, - ou _."; return; }
    if (pw.value.length < 6) { msg.textContent = "Le mot de passe doit faire au moins 6 caractères."; return; }
    submit.disabled = true; msg.textContent = mode === "signup" ? "Création du compte…" : "Connexion…";
    try {
      if (mode === "signup") await api.signUp(p, pw.value); else await api.signIn(p, pw.value);
      await refreshMe(); location.hash = "en-ligne";
    } catch (ex) { msg.textContent = ex.message; submit.disabled = false; }
  });
  const modeSeg = seg([["signup", "Créer un compte"], ["signin", "J'ai déjà un compte"]], mode, (v) => {
    mode = v; submit.textContent = v === "signup" ? "Créer mon compte" : "Me connecter";
    pw.setAttribute("autocomplete", v === "signup" ? "new-password" : "current-password"); msg.textContent = "";
  });
  stage.append(h("div", { class: "bar" }, modeSeg), form);
}

/* Salon */
function mountSalon(stage) {
  if (!me) { location.hash = "compte"; return; }
  let alive = true, timer = null;
  const errBox = h("div", { class: "status", "aria-live": "polite" });
  let game = SDJ.store.get("online-game", "quatre");
  const gameSeg = seg(Object.keys(RULES).map(k => [k, RULES[k].title]), game, (v) => { game = v; SDJ.store.set("online-game", v); });
  const create = h("button", { class: "btn", type: "button" }, "Créer une partie");
  create.addEventListener("click", async () => {
    create.disabled = true; errBox.textContent = "";
    try { const m = await api.createMatch(newCode(), game, RULES[game].init()); location.hash = "partie-" + m.id; }
    catch (e) { errBox.textContent = e.message; create.disabled = false; }
  });
  const codeIn = h("input", { id: "f-code", type: "text", maxlength: "5", placeholder: "CODE", autocomplete: "off", class: "code-in" });
  const joinForm = h("form", { class: "join" }, codeIn, h("button", { class: "btn ghost", type: "submit" }, "Rejoindre"));
  joinForm.addEventListener("submit", (e) => { e.preventDefault(); const c = codeIn.value.trim().toUpperCase(); if (c.length === 5) join(c); else errBox.textContent = "Un code fait 5 caractères."; });
  async function join(code) {
    errBox.textContent = "";
    try {
      const m = await api.getMatch(code);
      if (!m) { errBox.textContent = "Aucune partie avec le code " + code + "."; return; }
      if (m.p1 === me.id || m.p2 === me.id) { location.hash = "partie-" + code; return; }
      const j = await api.joinMatch(code);
      if (!j) { errBox.textContent = "Cette partie a déjà deux joueurs."; return; }
      location.hash = "partie-" + code;
    } catch (e) { errBox.textContent = e.message; }
  }
  const openList = h("div", { class: "list" });
  const board = h("ol", { class: "ranking" });
  const mine = h("div", { class: "stats" });
  async function refresh() {
    if (!alive) return;
    try {
      me = await api.getUser() || me;
      mine.textContent = "";
      mine.append(stat("Victoires", me.wins || 0).el, stat("Nuls", me.draws || 0).el, stat("Défaites", me.losses || 0).el);
      const open = (await api.openMatches()).filter(m => m.p1 !== me.id);
      const names = await api.pseudos(open.map(m => m.p1));
      openList.textContent = "";
      if (!open.length) openList.append(h("p", { class: "empty" }, "Personne n'attend pour l'instant. Crée une partie et envoie le code à un ami."));
      open.forEach(m => {
        const row = h("div", { class: "row" },
          h("span", {}, h("b", {}, safeText(names[m.p1] || "Un joueur")), " attend pour " + (RULES[m.game] ? RULES[m.game].title : m.game)),
          h("button", { class: "btn ghost", type: "button", onclick: () => join(m.id) }, "Jouer"));
        openList.append(row);
      });
      const top = await api.leaderboard();
      board.textContent = "";
      top.forEach(p => board.append(h("li", { class: p.id === me.id ? "you" : "" }, h("span", {}, safeText(p.pseudo)), h("b", {}, (p.wins || 0) + " V"))));
      if (!top.length) board.append(h("li", {}, "Personne n'a encore gagné."));
    } catch (e) { errBox.textContent = "Connexion au serveur difficile. Nouvel essai dans quelques secondes."; }
    timer = setTimeout(refresh, 6000);
  }
  stage.append(
    mine,
    h("div", { class: "panel" }, h("h3", {}, "Nouvelle partie"), h("div", { class: "bar" }, gameSeg, create)),
    h("div", { class: "panel" }, h("h3", {}, "Rejoindre avec un code"), joinForm),
    errBox,
    h("div", { class: "panel" }, h("h3", {}, "Parties qui attendent un joueur"), openList),
    h("div", { class: "panel" }, h("h3", {}, "Classement"), board)
  );
  refresh();
  return () => { alive = false; clearTimeout(timer); };
}

/* Partie */
function mountPartie(stage, code) {
  if (!me) { location.hash = "compte"; return; }
  let match = null, names = {}, alive = true, poll = null, sending = false;
  const top = h("div", { class: "stats" });
  const boardBox = h("div", { class: "board-box" });
  const status = h("div", { class: "status", "aria-live": "polite" }, "Chargement de la partie…");
  const actions = h("div", { class: "bar" });
  stage.append(top, boardBox, status, actions);
  const myNum = () => match.p1 === me.id ? 1 : (match.p2 === me.id ? 2 : 0);
  const nameOf = (n) => safeText(names[n === 1 ? match.p1 : match.p2] || (n === 1 ? "Joueur 1" : "Joueur 2"));
  const colorWord = (n) => match.game === "morpion" ? (n === 1 ? "X" : "O") : (n === 1 ? "rouge" : "jaune");
  async function show(m) {
    if (!alive || !m) return;
    if (match && m.version < match.version) return;
    match = m;
    if (!names[m.p1] || (m.p2 && !names[m.p2])) names = await api.pseudos([m.p1, m.p2]);
    const n = myNum(), rules = RULES[m.game];
    document.getElementById("game-title").textContent = rules.title + " en ligne";
    top.textContent = "";
    top.append(stat(colorWord(1), nameOf(1)).el, stat("Code", m.id).el, stat(colorWord(2), m.p2 ? nameOf(2) : "…").el);
    const canPlay = m.status === "playing" && n === m.turn && !sending;
    boardBox.textContent = "";
    boardBox.append(drawBoard(m.game, m.state, canPlay, move));
    actions.textContent = "";
    if (m.status === "waiting") {
      status.textContent = "Envoie le code " + m.id + " à ton ami. La partie commence dès qu'il la rejoint.";
      const copy = h("button", { class: "btn", type: "button" }, "Copier le code");
      copy.addEventListener("click", () => { navigator.clipboard && navigator.clipboard.writeText(m.id).then(() => { copy.textContent = "Copié !"; }, () => {}); });
      actions.append(copy);
    } else if (m.status === "playing") {
      if (!n) status.textContent = "Tu regardes la partie de " + nameOf(1) + " et " + nameOf(2) + ".";
      else status.textContent = m.turn === n ? "À toi de jouer (" + colorWord(n) + ")." : "Au tour de " + nameOf(m.turn) + "…";
      if (n) actions.append(h("button", { class: "btn ghost", type: "button", onclick: abandon }, "Abandonner"));
    } else {
      status.textContent = m.winner === 0 ? "Match nul !" : (m.winner === n ? "Tu as gagné ! +1 victoire au classement." : nameOf(m.winner) + " gagne la partie.");
      if (n) actions.append(h("button", { class: "btn", type: "button", onclick: rematch }, "Revanche"));
    }
    actions.append(h("a", { class: "btn ghost", href: "#en-ligne" }, "Retour au salon"));
  }
  async function send(patch) {
    sending = true;
    try {
      const res = await api.updateMatch(match.id, match.version, patch);
      sending = false;
      if (res) show(res); else show(await api.getMatch(match.id));
    } catch (e) { sending = false; status.textContent = e.message; show(await api.getMatch(match.id)); }
  }
  function move(mv) {
    const n = myNum();
    if (sending || match.status !== "playing" || match.turn !== n) return;
    const r = RULES[match.game].play(match.state, mv, n);
    if (!r) return;
    const patch = { state: r.state, turn: r.next };
    if (r.winner !== null) { patch.status = "done"; patch.winner = r.winner; }
    send(patch);
  }
  function abandon() { send({ status: "done", winner: 3 - myNum() }); }
  function rematch() {
    const starter = match.winner === 1 ? 2 : (match.winner === 2 ? 1 : (match.turn === 1 ? 2 : 1));
    send({ state: RULES[match.game].init(), status: "playing", winner: null, turn: starter });
  }
  const unwatch = api.watchMatch(code, show);
  (async () => {
    const m = await api.getMatch(code);
    if (!m) { status.textContent = "Cette partie n'existe pas ou a expiré."; actions.append(h("a", { class: "btn", href: "#en-ligne" }, "Retour au salon")); return; }
    show(m);
  })();
  poll = setInterval(async () => { if (match) show(await api.getMatch(code)); }, 5000);
  return () => { alive = false; clearInterval(poll); unwatch(); };
}

window.SDJ_ROUTES = {
  "compte": { title: "Ton compte", help: "Un compte te permet de jouer en ligne et d'apparaître au classement.", mount: mountCompte },
  "en-ligne": { title: "Salon en ligne", help: "Crée une partie et partage son code, ou rejoins quelqu'un qui attend.", mount: mountSalon },
  "partie": { title: "Partie en ligne", help: "", mount: mountPartie }
};
api.onAuth(() => refreshMe());
refreshMe().then(() => SDJ.route());
window.SDJ_ONLINE_RULES = RULES;
})();
