/* Salle des Jeux : comptes et parties en ligne de 2 à 4 joueurs (Supabase). */
(function () {
"use strict";
const SDJ = window.SDJ;
if (!SDJ) return;
const { h, seg, stat, tok, rr } = SDJ;

/* ---------- Accès aux données ---------- */
const PSEUDO_RE = /^[A-Za-z0-9_-]{3,16}$/;
function makeApi(cfg) {
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  const emailOf = (pseudo) => pseudo.toLowerCase() + "@" + cfg.emailDomain;
  const fail = (e, fallback) => new Error((e && e.message) || fallback);
  const uid = async () => { const { data } = await sb.auth.getSession(); return data.session && data.session.user.id; };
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
        throw fail(error, "Inscription impossible.");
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
    async createParty(id, game, max, isPublic, state) {
      const me = await uid();
      const { data, error } = await sb.from("parties").insert({ id, game, host: me, players: [me], max_players: max, public: isPublic, state, turn: 0, status: "waiting", version: 0 }).select().single();
      if (error) throw fail(error, "Impossible de créer la partie.");
      return data;
    },
    async joinParty(p) {
      const me = await uid();
      const { data, error } = await sb.from("parties").update({ players: p.players.concat([me]) })
        .eq("id", p.id).eq("status", "waiting").eq("players", "{" + p.players.join(",") + "}").select().maybeSingle();
      if (error) throw fail(error, "Impossible de rejoindre.");
      return data;
    },
    async getParty(id) {
      const { data } = await sb.from("parties").select("*").eq("id", id).maybeSingle();
      return data;
    },
    async updateParty(id, version, patch) {
      const { data, error } = await sb.from("parties").update(Object.assign({}, patch, { version: version + 1, updated_at: new Date().toISOString() }))
        .eq("id", id).eq("version", version).select().maybeSingle();
      if (error) throw fail(error, "Coup refusé.");
      return data;
    },
    watchParty(id, cb) {
      const ch = sb.channel("partie-" + id)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "parties", filter: "id=eq." + id }, (p) => cb(p.new))
        .subscribe();
      return () => sb.removeChannel(ch);
    },
    async openParties(game) {
      const since = new Date(Date.now() - 20 * 60 * 1000).toISOString();
      let q = sb.from("parties").select("id,game,host,players,max_players,created_at").eq("status", "waiting").eq("public", true).gte("created_at", since).order("created_at", { ascending: true }).limit(20);
      if (game) q = q.eq("game", game);
      const { data } = await q;
      return data || [];
    },
    async leaderboard() {
      const { data } = await sb.from("profiles").select("id,pseudo,wins,losses,draws").order("wins", { ascending: false }).limit(10);
      return data || [];
    },
    async pseudos(ids) {
      const list = [...new Set(ids.filter(Boolean))];
      if (!list.length) return {};
      const { data } = await sb.from("profiles").select("id,pseudo").in("id", list);
      const out = {}; (data || []).forEach(p => { out[p.id] = p.pseudo; }); return out;
    }
  };
}

/* ---------- Règles des jeux en ligne (communes à tous les joueurs) ----------
   Les places sont numérotées 0, 1, 2, 3. winner : numéro de place, -1 pour un nul. */
const PCOL = ["--coral", "--sun", "--teal", "--violet"];
const PNAME = ["Rouge", "Jaune", "Vert", "Violet"];
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const DOTS_N = 4, DOTS_S = 2 * DOTS_N + 1;
const dotsSides = (r, c) => [(r - 1) + "," + c, (r + 1) + "," + c, r + "," + (c - 1), r + "," + (c + 1)];
const dotsBoxesOf = (k) => { const [r, c] = k.split(",").map(Number); return (r % 2 === 0 ? [[r - 1, c], [r + 1, c]] : [[r, c - 1], [r, c + 1]]).filter(([a, b]) => a > 0 && b > 0 && a < DOTS_S && b < DOTS_S); };
const LADDERS = { 3: 22, 8: 30, 20: 41, 28: 76, 36: 57, 51: 67, 71: 92, 80: 99, 17: 4, 32: 10, 48: 26, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
const SYM = ["🐸","🦁","🐼","🐝","🦋","🐳","🍒","🍋","🍩","🎸","🎲","⚽","🌈","⭐","🚲","🎁","🧩","🪁"];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function fleet() {
  const N = 8, cells = new Set(), ships = [];
  for (const len of [4, 3, 3, 2, 2]) for (;;) {
    const hz = Math.random() < .5, x = Math.floor(Math.random() * (hz ? N - len + 1 : N)), y = Math.floor(Math.random() * (hz ? N : N - len + 1));
    const cs = Array.from({ length: len }, (_, k) => (y + (hz ? 0 : k)) * N + x + (hz ? k : 0));
    if (cs.some(c => cells.has(c))) continue;
    cs.forEach(c => cells.add(c)); ships.push(cs); break;
  }
  return ships;
}
const RULES = {
  morpion: { title: "Morpion", min: 2, max: 2, init: () => ({ b: Array(9).fill(0) }),
    play(st, mv, seat) {
      const p = seat + 1;
      if (typeof mv !== "number" || st.b[mv]) return null;
      const b = st.b.slice(); b[mv] = p;
      const won = LINES.find(l => b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]);
      return { state: { b, line: won || null }, next: 1 - seat, winner: won ? seat : (b.every(Boolean) ? -1 : null) };
    } },
  quatre: { title: "Quatre alignés", min: 2, max: 2, init: () => ({ g: Array.from({ length: 7 }, () => Array(6).fill(0)) }),
    play(st, x, seat) {
      const p = seat + 1, g = st.g.map(c => c.slice());
      let y = -1; for (let k = 5; k >= 0; k--) if (!g[x] || !g[x][k]) { y = k; break; }
      if (!g[x] || y < 0) return null;
      g[x][y] = p;
      let line = null;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const l = [[x, y]];
        for (const s of [1, -1]) for (let i = 1; ; i++) { const nx = x + dx * i * s, ny = y + dy * i * s; if (nx < 0 || ny < 0 || nx > 6 || ny > 5 || g[nx][ny] !== p) break; l.push([nx, ny]); }
        if (l.length >= 4) { line = l; break; }
      }
      return { state: { g, line }, next: 1 - seat, winner: line ? seat : (g.every(c => c.every(Boolean)) ? -1 : null) };
    } },
  pipopipette: { title: "Pipopipette", min: 2, max: 4, init: () => ({ lines: {}, boxes: {} }),
    play(st, k, seat, n) {
      if (typeof k !== "string" || st.lines[k]) return null;
      const [r, c] = k.split(",").map(Number);
      if (!(r >= 0 && c >= 0 && r < DOTS_S && c < DOTS_S) || (r + c) % 2 !== 1) return null;
      const p = seat + 1, lines = Object.assign({}, st.lines, { [k]: p }), boxes = Object.assign({}, st.boxes);
      let got = false;
      for (const [a, b] of dotsBoxesOf(k)) if (dotsSides(a, b).every(s => lines[s])) { boxes[a + "," + b] = p; got = true; }
      let winner = null;
      if (Object.keys(boxes).length === DOTS_N * DOTS_N) {
        const sc = Array(n).fill(0); Object.values(boxes).forEach(v => sc[v - 1]++);
        const m = Math.max(...sc); winner = sc.filter(v => v === m).length > 1 ? -1 : sc.indexOf(m);
      }
      return { state: { lines, boxes }, next: got ? seat : (seat + 1) % n, winner };
    } },
  echelles: { title: "Échelles et toboggans", min: 2, max: 4, init: (n) => ({ pos: Array(n).fill(1), die: 0, who: -1, ev: "" }),
    play(st, mv, seat, n) {
      if (mv !== "roll") return null;
      const die = 1 + Math.floor(Math.random() * 6), pos = st.pos.slice();
      let to = pos[seat] + die; if (to > 100) to = pos[seat];
      let ev = "";
      if (LADDERS[to]) { ev = LADDERS[to] > to ? "up" : "down"; to = LADDERS[to]; }
      pos[seat] = to;
      return { state: { pos, die, who: seat, ev }, next: die === 6 ? seat : (seat + 1) % n, winner: to === 100 ? seat : null };
    } },
  famille: { title: "Paires en famille", min: 2, max: 4, init: (n) => { const d = shuffle(SYM.slice()); const deck = shuffle(d.concat(d)); return { deck, done: {}, open: [], scores: Array(n).fill(0) }; },
    play(st, i, seat, n) {
      if (typeof i !== "number" || st.done[i] !== undefined) return null;
      let open = st.open.length === 2 ? [] : st.open.slice();
      if (open.includes(i)) return null;
      open.push(i);
      const done = Object.assign({}, st.done), scores = st.scores.slice();
      let next = seat;
      if (open.length === 2) {
        if (st.deck[open[0]] === st.deck[open[1]]) { done[open[0]] = seat; done[open[1]] = seat; scores[seat]++; open = []; }
        else next = (seat + 1) % n;
      }
      let winner = null;
      if (Object.keys(done).length === st.deck.length) { const m = Math.max(...scores); winner = scores.filter(v => v === m).length > 1 ? -1 : scores.indexOf(m); }
      return { state: { deck: st.deck, done, open, scores }, next, winner };
    } },
  navale: { title: "Bataille navale", min: 2, max: 2, init: () => ({ fleets: [fleet(), fleet()], shots: [[], []] }),
    play(st, cell, seat) {
      const foe = 1 - seat;
      if (typeof cell !== "number" || cell < 0 || cell > 63 || st.shots[seat].includes(cell)) return null;
      const shots = [st.shots[0].slice(), st.shots[1].slice()]; shots[seat].push(cell);
      const hit = st.fleets[foe].some(s => s.includes(cell));
      const allSunk = st.fleets[foe].every(s => s.every(c => shots[seat].includes(c)));
      return { state: { fleets: st.fleets, shots }, next: hit ? seat : foe, winner: allSunk ? seat : null };
    } }
};

/* ---------- Plateaux ---------- */
function board(game, st, me, canPlay, onMove, nameOf) {
  if (game === "morpion") {
    const g = h("div", { class: "ttt" });
    st.b.forEach((v, i) => { const b = h("button", { type: "button", class: (v ? (v === 1 ? "x" : "o") : "") + (st.line && st.line.includes(i) ? " win" : ""), "aria-label": "Case " + (i + 1) }, v ? (v === 1 ? "X" : "O") : ""); b.disabled = !canPlay || !!v; b.addEventListener("click", () => onMove(i)); g.append(b); });
    return g;
  }
  if (game === "quatre") {
    const g = h("div", { class: "c4" }), win = new Set((st.line || []).map(([x, y]) => x + "," + y));
    st.g.forEach((col, x) => { const b = h("button", { type: "button", class: "c4col", "aria-label": "Colonne " + (x + 1) }); col.forEach((v, y) => b.append(h("span", { class: "c4cell" + (v ? " p" + v : "") + (win.has(x + "," + y) ? " win" : "") }))); b.disabled = !canPlay || !!col[0]; b.addEventListener("click", () => onMove(x)); g.append(b); });
    return g;
  }
  if (game === "pipopipette") {
    const g = h("div", { class: "dots" }), tpl = Array.from({ length: DOTS_S }, (_, i) => i % 2 ? "1fr" : "12px").join(" ");
    g.style.gridTemplateColumns = tpl; g.style.gridTemplateRows = tpl;
    for (let r = 0; r < DOTS_S; r++) for (let c = 0; c < DOTS_S; c++) {
      const k = r + "," + c;
      if (r % 2 === 0 && c % 2 === 0) g.append(h("span", { class: "d" }));
      else if (r % 2 === 1 && c % 2 === 1) { const v = st.boxes[k]; g.append(h("span", { class: "bx", style: v ? "background: color-mix(in srgb, var(" + PCOL[v - 1] + ") 55%, transparent)" : "" })); }
      else { const v = st.lines[k]; const b = h("button", { type: "button", class: "ln", "aria-label": "Trait", style: v ? "background: var(" + PCOL[v - 1] + ")" : "" }); b.disabled = !canPlay || !!v; b.addEventListener("click", () => onMove(k)); g.append(b); }
    }
    return g;
  }
  if (game === "echelles") {
    const W = 500, H = 500, CS = 50, c = h("canvas", { class: "play" }), dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = W * dpr; c.height = H * dpr; c.style.maxWidth = W + "px"; c.style.aspectRatio = "1"; const ctx = c.getContext("2d"); ctx.scale(dpr, dpr);
    const cell = (k) => { const r = Math.floor((k - 1) / 10), col = (k - 1) % 10, x = r % 2 ? 9 - col : col; return [x * CS + CS / 2, H - r * CS - CS / 2]; };
    for (let k = 1; k <= 100; k++) { const [x, y] = cell(k); ctx.fillStyle = tok(k % 2 ? "--board-dim" : "--board"); ctx.fillRect(x - CS / 2, y - CS / 2, CS, CS); ctx.fillStyle = tok("--board-ink"); ctx.globalAlpha = .45; ctx.font = "11px sans-serif"; ctx.fillText(String(k), x - CS / 2 + 4, y - CS / 2 + 13); ctx.globalAlpha = 1; }
    for (const [a, b] of Object.entries(LADDERS)) { const [x1, y1] = cell(+a), [x2, y2] = cell(b); ctx.strokeStyle = tok(b > a ? "--teal" : "--pink"); ctx.lineWidth = b > a ? 5 : 7; ctx.lineCap = "round"; ctx.globalAlpha = .85; ctx.beginPath(); ctx.moveTo(x1, y1); if (b > a) ctx.lineTo(x2, y2); else ctx.bezierCurveTo(x1 + 60, (y1 + y2) / 2, x2 - 60, (y1 + y2) / 2, x2, y2); ctx.stroke(); ctx.globalAlpha = 1; }
    st.pos.forEach((k, i) => { const [x, y] = cell(k); ctx.fillStyle = tok(PCOL[i]); ctx.beginPath(); ctx.arc(x + (i % 2 ? 9 : -9), y + (i > 1 ? 9 : -2), 10, 0, 7); ctx.fill(); });
    if (st.die) { ctx.fillStyle = tok("--surface"); rr(ctx, W - 58, 8, 48, 48, 10); ctx.fillStyle = tok("--ink"); ctx.font = "28px sans-serif"; ctx.textAlign = "center"; ctx.fillText(String(st.die), W - 34, 42); }
    const roll = h("button", { class: "btn", type: "button" }, "Lancer le dé"); roll.disabled = !canPlay; roll.addEventListener("click", () => onMove("roll"));
    return h("div", { class: "board-col" }, c, h("div", { class: "status" }, st.who >= 0 ? nameOf(st.who) + " fait " + st.die + "." + (st.ev === "up" ? " Échelle !" : st.ev === "down" ? " Toboggan…" : "") : ""), roll);
  }
  if (game === "famille") {
    const g = h("div", { class: "pairs" }); g.style.gridTemplateColumns = "repeat(6, 1fr)"; g.style.maxWidth = "560px";
    st.deck.forEach((sym, i) => {
      const shown = st.done[i] !== undefined || st.open.includes(i);
      const b = h("button", { type: "button", class: "pcard" + (shown ? " open" : "") + (st.done[i] !== undefined ? " done" : ""), "aria-label": shown ? sym : "Carte cachée" }, h("span", { class: "face backf", "aria-hidden": "true" }), h("span", { class: "face front" }, shown ? sym : ""));
      b.disabled = !canPlay || st.done[i] !== undefined || (st.open.length === 1 && st.open[0] === i); b.addEventListener("click", () => onMove(i)); g.append(b);
    });
    return g;
  }
  if (game === "navale") {
    const mine = me >= 0 ? me : 0, foe = 1 - mine;
    const grid = (owner, target) => {
      const el = h("div", { class: "sea" + (target ? " target" : "") }), shots = st.shots[1 - owner];
      for (let i = 0; i < 64; i++) {
        const ship = st.fleets[owner].find(s => s.includes(i)), shot = shots.includes(i), sunk = ship && ship.every(c => shots.includes(c));
        const cls = shot ? (ship ? (sunk ? "sunk" : "hit") : "miss") : (!target && ship ? "ship" : "");
        const b = h("button", { type: "button", class: cls, "aria-label": "Case " + "ABCDEFGH"[i % 8] + (Math.floor(i / 8) + 1) });
        b.disabled = !target || !canPlay || shot; if (target) b.addEventListener("click", () => onMove(i)); el.append(b);
      }
      return el;
    };
    return h("div", { class: "seas" }, h("div", { class: "sea-box" }, h("small", {}, "Ta flotte"), grid(mine, false)), h("div", { class: "sea-box" }, h("small", {}, "Flotte adverse : tire ici"), grid(foe, true)));
  }
  return h("div", {}, "Jeu inconnu.");
}

/* ---------- Application ---------- */
const cfg = window.SDJ_CONFIG || {};
let api = window.SDJ_MOCK_API || null;
if (!api) {
  if (!cfg.url || !cfg.anonKey || !window.supabase) { console.warn("Salle des Jeux : Supabase n'est pas configuré, le jeu en ligne reste caché."); return; }
  api = makeApi(cfg);
}
let me = null;
const slot = document.getElementById("account-slot");
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
const txt = (s) => String(s == null ? "" : s);
const dot = (i) => h("span", { class: "dot", style: "background:var(" + PCOL[i] + ")" });

window.SDJ_ONLINE_GAMES = Object.keys(RULES);
SDJ.games.forEach(g => { if (RULES[g.id] && !g.players.includes("ligne")) g.players.push("ligne"); });
SDJ.refreshHome && SDJ.refreshHome();

function header() {
  slot.textContent = "";
  slot.append(me ? h("a", { href: "#en-ligne", class: "acct-link" }, "Connecté : " + txt(me.pseudo)) : h("a", { href: "#compte", class: "acct-link" }, "Se connecter ou créer un compte"));
}
function homeShelf() {
  const shelf = document.getElementById("shelf-online");
  shelf.hidden = false; shelf.textContent = "";
  shelf.append(
    h("div", { class: "shelf-head" }, h("h2", {}, "En ligne"), h("span", {}, "joue contre des amis ou des joueurs au hasard")),
    h("div", { class: "online-band" },
      h("div", { class: "online-copy" },
        h("b", {}, me ? "Salut " + txt(me.pseudo) + " !" : "Crée ton compte pour jouer en ligne"),
        h("span", {}, Object.values(RULES).map(r => r.title).join(", ") + " se jouent en ligne, de 2 à 4 joueurs selon le jeu.")),
      h("a", { class: "btn", href: me ? "#en-ligne" : "#compte" }, me ? "Aller au salon" : "Créer un compte")));
  const foot = document.getElementById("foot");
  if (foot) foot.textContent = "Les records solo restent sur cet appareil. Les victoires en ligne comptent dans le classement.";
}
async function refreshMe() { try { me = await api.getUser(); } catch (e) { me = null; } header(); homeShelf(); }

/* Page compte */
function mountCompte(stage) {
  if (me) {
    stage.append(h("div", { class: "status" }, "Tu es connecté en tant que " + txt(me.pseudo) + "."),
      h("div", { class: "bar" }, h("a", { class: "btn", href: "#en-ligne" }, "Aller au salon"),
        h("button", { class: "btn ghost", type: "button", onclick: async () => { await api.signOut(); await refreshMe(); location.hash = "accueil"; } }, "Se déconnecter")));
    return;
  }
  let mode = "signup";
  const pseudo = h("input", { id: "f-pseudo", type: "text", autocomplete: "username", maxlength: "16", required: "", placeholder: "ex. Comete_42" });
  const pw = h("input", { id: "f-pw", type: "password", autocomplete: "new-password", minlength: "6", required: "" });
  const msg = h("div", { class: "status", "aria-live": "polite" });
  const submit = h("button", { class: "btn", type: "submit" }, "Créer mon compte");
  const form = h("form", { class: "acct-form" },
    h("label", { for: "f-pseudo" }, "Pseudo"), pseudo, h("small", {}, "3 à 16 lettres, chiffres, - ou _. Ne mets pas ton vrai nom."),
    h("label", { for: "f-pw" }, "Mot de passe"), pw, h("small", {}, "Au moins 6 caractères. Pas besoin d'e-mail, alors retiens-le bien."),
    submit, msg);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const p = pseudo.value.trim();
    if (!PSEUDO_RE.test(p)) { msg.textContent = "Le pseudo doit faire 3 à 16 caractères : lettres, chiffres, - ou _."; return; }
    if (pw.value.length < 6) { msg.textContent = "Le mot de passe doit faire au moins 6 caractères."; return; }
    submit.disabled = true; msg.textContent = mode === "signup" ? "Création du compte…" : "Connexion…";
    try { if (mode === "signup") await api.signUp(p, pw.value); else await api.signIn(p, pw.value); await refreshMe(); location.hash = "en-ligne"; }
    catch (ex) { msg.textContent = ex.message; submit.disabled = false; }
  });
  stage.append(h("div", { class: "bar" }, seg([["signup", "Créer un compte"], ["signin", "J'ai déjà un compte"]], mode, (v) => {
    mode = v; submit.textContent = v === "signup" ? "Créer mon compte" : "Me connecter"; pw.setAttribute("autocomplete", v === "signup" ? "new-password" : "current-password"); msg.textContent = "";
  })), form);
}

/* Salon */
function mountSalon(stage, preset) {
  if (!me) { location.hash = "compte"; return; }
  let alive = true, timer = null;
  let game = RULES[preset] ? preset : SDJ.store.get("online-game", "quatre");
  if (!RULES[game]) game = "quatre";
  let size = Math.max(RULES[game].min, Math.min(RULES[game].max, SDJ.store.get("online-size", 2)));
  const errBox = h("div", { class: "status", "aria-live": "polite" });
  const sizeBox = h("div", {});
  function sizeSeg() {
    sizeBox.textContent = ""; const r = RULES[game];
    if (r.max > r.min) sizeBox.append(seg(Array.from({ length: r.max - r.min + 1 }, (_, i) => [r.min + i, (r.min + i) + " joueurs"]), size, (v) => { size = v; SDJ.store.set("online-size", v); }));
    else sizeBox.append(h("span", { class: "game-help" }, "2 joueurs"));
  }
  const gameSel = h("select", { id: "f-game", class: "game-select", "aria-label": "Jeu" });
  Object.entries(RULES).forEach(([k, r]) => { const o = h("option", { value: k }, r.title); if (k === game) o.selected = true; gameSel.append(o); });
  gameSel.addEventListener("change", () => { game = gameSel.value; SDJ.store.set("online-game", game); size = Math.max(RULES[game].min, Math.min(RULES[game].max, size)); sizeSeg(); refresh(); });
  sizeSeg();
  async function create(isPublic) {
    errBox.textContent = "";
    try { const p = await api.createParty(newCode(), game, size, isPublic, RULES[game].init(size)); location.hash = "partie-" + p.id; }
    catch (e) { errBox.textContent = e.message; }
  }
  async function quick() {
    errBox.textContent = "Recherche d'une partie…";
    try {
      const open = (await api.openParties(game)).filter(p => !p.players.includes(me.id) && p.players.length < p.max_players);
      for (const p of open) { const j = await api.joinParty(p); if (j) { location.hash = "partie-" + j.id; return; } }
      await create(true);
    } catch (e) { errBox.textContent = e.message; }
  }
  async function join(code) {
    errBox.textContent = "";
    try {
      const p = await api.getParty(code);
      if (!p) { errBox.textContent = "Aucune partie avec le code " + code + "."; return; }
      if (p.players.includes(me.id)) { location.hash = "partie-" + code; return; }
      if (p.status !== "waiting" || p.players.length >= p.max_players) { errBox.textContent = "Cette partie est déjà complète ou commencée."; return; }
      const j = await api.joinParty(p);
      if (!j) { errBox.textContent = "Quelqu'un a pris la dernière place. Réessaie."; return; }
      location.hash = "partie-" + code;
    } catch (e) { errBox.textContent = e.message; }
  }
  const codeIn = h("input", { id: "f-code", type: "text", maxlength: "5", placeholder: "CODE", autocomplete: "off", class: "code-in" });
  const joinForm = h("form", { class: "join" }, codeIn, h("button", { class: "btn ghost", type: "submit" }, "Rejoindre"));
  joinForm.addEventListener("submit", (e) => { e.preventDefault(); const c = codeIn.value.trim().toUpperCase(); if (c.length === 5) join(c); else errBox.textContent = "Un code fait 5 caractères."; });
  const openList = h("div", { class: "list" }), rank = h("ol", { class: "ranking" }), mine = h("div", { class: "stats" });
  async function refresh() {
    clearTimeout(timer);
    if (!alive) return;
    try {
      me = await api.getUser() || me;
      mine.textContent = ""; mine.append(stat("Victoires", me.wins || 0).el, stat("Nuls", me.draws || 0).el, stat("Défaites", me.losses || 0).el);
      const open = (await api.openParties()).filter(p => !p.players.includes(me.id));
      const names = await api.pseudos(open.map(p => p.host));
      openList.textContent = "";
      if (!open.length) openList.append(h("p", { class: "empty" }, "Personne n'attend pour l'instant. Lance une partie rapide : le prochain joueur te rejoindra."));
      open.forEach(p => openList.append(h("div", { class: "row" },
        h("span", {}, h("b", {}, txt(names[p.host] || "Un joueur")), " · " + (RULES[p.game] ? RULES[p.game].title : p.game) + " · " + p.players.length + "/" + p.max_players),
        h("button", { class: "btn ghost", type: "button", onclick: () => join(p.id) }, "Jouer"))));
      const top = await api.leaderboard();
      rank.textContent = "";
      top.forEach(p => rank.append(h("li", { class: p.id === me.id ? "you" : "" }, h("span", {}, txt(p.pseudo)), h("b", {}, (p.wins || 0) + " V"))));
      if (!top.length) rank.append(h("li", {}, "Personne n'a encore gagné."));
    } catch (e) { errBox.textContent = "Connexion au serveur difficile. Nouvel essai dans quelques secondes."; }
    timer = setTimeout(refresh, 6000);
  }
  stage.append(mine,
    h("div", { class: "panel" }, h("h3", {}, "Choisis ton jeu"), h("div", { class: "bar" }, gameSel, sizeBox)),
    h("div", { class: "panel" }, h("h3", {}, "Jouer"), h("div", { class: "bar" },
      h("button", { class: "btn", type: "button", onclick: quick }, "Partie rapide"),
      h("button", { class: "btn ghost", type: "button", onclick: () => create(false) }, "Partie privée (avec un code)")),
      h("small", { class: "game-help" }, "Partie rapide : tu joues avec des joueurs au hasard. Partie privée : seuls ceux qui ont le code peuvent entrer.")),
    h("div", { class: "panel" }, h("h3", {}, "Rejoindre avec un code"), joinForm),
    errBox,
    h("div", { class: "panel" }, h("h3", {}, "Parties qui attendent des joueurs"), openList),
    h("div", { class: "panel" }, h("h3", {}, "Classement"), rank));
  refresh();
  return () => { alive = false; clearTimeout(timer); };
}

/* Partie */
function mountPartie(stage, code) {
  if (!me) { location.hash = "compte"; return; }
  let party = null, names = {}, alive = true, poll = null, sending = false;
  const seats = h("div", { class: "seats" }), boardBox = h("div", { class: "board-box" });
  const status = h("div", { class: "status", "aria-live": "polite" }, "Chargement de la partie…"), actions = h("div", { class: "bar" });
  stage.append(seats, boardBox, status, actions);
  const mySeat = () => party.players.indexOf(me.id);
  const nameOf = (i) => txt(names[party.players[i]] || PNAME[i]);
  async function show(p) {
    if (!alive || !p) return;
    if (party && p.version < party.version && p.players.length <= party.players.length) return;
    party = p;
    if (p.players.some(id => !names[id])) names = await api.pseudos(p.players);
    const r = RULES[p.game], seat = mySeat(), n = p.players.length;
    document.getElementById("game-title").textContent = (r ? r.title : p.game) + " en ligne";
    seats.textContent = "";
    for (let i = 0; i < p.max_players; i++) {
      const taken = i < n, now = p.status === "playing" && p.turn === i;
      seats.append(h("div", { class: "seat" + (now ? " now" : "") + (i === seat ? " you" : "") }, dot(i), h("span", {}, taken ? nameOf(i) + (i === seat ? " (toi)" : "") : "Place libre"),
        p.game === "famille" && p.state.scores && taken ? h("b", {}, String(p.state.scores[i] || 0)) : null));
    }
    if (!r) { status.textContent = "Ce jeu n'est pas encore disponible en ligne."; return; }
    const canPlay = p.status === "playing" && seat === p.turn && !sending;
    boardBox.textContent = ""; boardBox.append(board(p.game, p.state, seat, canPlay, move, nameOf));
    actions.textContent = "";
    if (p.status === "waiting") {
      status.textContent = (p.public ? "Partie rapide : on attend d'autres joueurs (" : "Partie privée : envoie le code " + p.id + " à tes amis (") + n + "/" + p.max_players + ").";
      const copy = h("button", { class: "btn ghost", type: "button" }, "Copier le code " + p.id);
      copy.addEventListener("click", () => { navigator.clipboard && navigator.clipboard.writeText(p.id).then(() => { copy.textContent = "Copié !"; }, () => {}); });
      actions.append(copy);
      if (p.host === me.id && n >= r.min) actions.append(h("button", { class: "btn", type: "button", onclick: start }, "Lancer la partie à " + n));
      if (n >= p.max_players && p.host === me.id) start();
    } else if (p.status === "playing") {
      if (seat < 0) status.textContent = "Tu regardes la partie.";
      else { status.textContent = ""; status.append(dot(p.turn), " " + (p.turn === seat ? "À toi de jouer !" : "Au tour de " + nameOf(p.turn) + "…")); }
      if (seat >= 0) actions.append(h("button", { class: "btn ghost", type: "button", onclick: abandon }, "Abandonner"));
    } else {
      status.textContent = p.winner === -1 ? "Égalité !" : (p.winner === seat ? "Tu as gagné ! +1 victoire au classement." : nameOf(p.winner) + " gagne la partie.");
      if (seat >= 0) actions.append(h("button", { class: "btn", type: "button", onclick: rematch }, "Revanche"));
    }
    actions.append(h("a", { class: "btn ghost", href: "#en-ligne" }, "Retour au salon"));
  }
  async function send(patch) {
    sending = true;
    try { const res = await api.updateParty(party.id, party.version, patch); sending = false; show(res || await api.getParty(party.id)); }
    catch (e) { sending = false; status.textContent = e.message; show(await api.getParty(party.id)); }
  }
  function start() { if (party.status !== "waiting" || sending) return; send({ status: "playing", turn: 0, state: RULES[party.game].init(party.players.length) }); }
  function move(mv) {
    const seat = mySeat();
    if (sending || party.status !== "playing" || party.turn !== seat) return;
    const res = RULES[party.game].play(party.state, mv, seat, party.players.length);
    if (!res) return;
    const patch = { state: res.state, turn: res.next };
    if (res.winner !== null) { patch.status = "done"; patch.winner = res.winner; }
    send(patch);
  }
  function abandon() {
    const seat = mySeat(), n = party.players.length;
    send({ status: "done", winner: n === 2 ? 1 - seat : -1 });
  }
  function rematch() { send({ state: RULES[party.game].init(party.players.length), status: "playing", winner: null, turn: Math.floor(Math.random() * party.players.length) }); }
  const unwatch = api.watchParty(code, show);
  (async () => {
    const p = await api.getParty(code);
    if (!p) { status.textContent = "Cette partie n'existe pas ou a expiré."; actions.append(h("a", { class: "btn", href: "#en-ligne" }, "Retour au salon")); return; }
    show(p);
  })();
  poll = setInterval(async () => { if (party) show(await api.getParty(code)); }, 5000);
  return () => { alive = false; clearInterval(poll); unwatch(); };
}

document.head.append(h("style", {}, `
.seats { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.seat { display: flex; gap: 6px; align-items: center; padding: 5px 12px; border: 2px solid var(--line); border-radius: 999px; background: var(--bg); }
.seat.now { border-color: var(--hard); box-shadow: 3px 3px 0 var(--hard); }
.seat.you span { font-weight: 700; }
.game-select { font: inherit; padding: 8px 12px; border: 2px solid var(--hard); border-radius: 10px; background: var(--surface); color: var(--ink); }
.board-col { display: flex; flex-direction: column; align-items: center; gap: 10px; width: 100%; }
`));

window.SDJ_ROUTES = {
  "compte": { title: "Ton compte", help: "Un compte te permet de jouer en ligne et d'apparaître au classement.", mount: mountCompte },
  "en-ligne": { title: "Salon en ligne", help: "Partie rapide avec des joueurs au hasard, ou partie privée avec un code à partager.", mount: mountSalon },
  "partie": { title: "Partie en ligne", help: "", mount: mountPartie }
};
api.onAuth(() => refreshMe());
refreshMe().then(() => SDJ.route());
})();
