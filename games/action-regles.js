/* Jeux d'action en temps réel : règles partagées entre le site (parties contre les ordis) et le serveur perso
   (parties en ligne). Aucun accès à l'écran ici.
   Un petit moteur commun fait avancer le temps, demande leurs décisions aux ordis et vérifie ce qu'envoient les joueurs.
   Chaque jeu fournit : init(st), pas(st, dt), ordi(st, j) (toutes les ~0,1 s), vue(st), vueJ(j), geste(st, j, msg). */
(function (root) {
"use strict";
const JEUX = {};
const rnd = (a, b) => a + Math.random() * (b - a);
const ent = (n) => Math.floor(Math.random() * n);
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const R1 = (v) => Math.round(v * 10) / 10;
const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const melange = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ent(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function finir(st, gagnants, txt) {
  if (st.fin) return;
  st.fin = { gagnantsIds: gagnants.map(j => j.id), g: gagnants.map(j => j.n), txt: txt || (gagnants.length === 1 ? gagnants[0].pseudo + " gagne la partie !" : gagnants.length ? "Égalité entre " + gagnants.map(j => j.pseudo).join(" et ") + " !" : "Match nul !") };
}
function meilleurs(st) { const m = Math.max(...st.joueurs.map(j => j.s)); return st.joueurs.filter(j => j.s === m); }

function moteur(def) {
  const LONG = 1 / 60;
  function creer(joueurs, now) {
    const st = { joueurs: joueurs.map((j, n) => ({ id: j.id, pseudo: j.pseudo, bot: !!j.bot, n, s: 0, i: {}, reflechir: rnd(0, .1) })), t: 0, der: now, att: 3, fin: null, msg: "" };
    def.init(st);
    return st;
  }
  function unPas(st, dt) {
    if (st.att > 0) { st.att -= dt; return; }
    st.t += dt;
    for (const j of st.joueurs) if (j.bot && def.ordi) {
      j.reflechir -= dt;
      if (j.reflechir <= 0) { j.reflechir = def.delaiOrdi || .1; def.ordi(st, j); }
    }
    def.pas(st, dt);
  }
  return {
    id: def.id, MIN: def.MIN, MAX: def.MAX, C: def.C || {}, continu: true, periode: 50, figeFin: true, creer,
    /* msg : {t:"i", u, d, l, r, f, x, y} (touches et visée) ou un geste propre au jeu. */
    action(st, id, m) {
      const j = st.joueurs.find(p => p.id === id);
      if (!j || j.bot || st.fin || !m) return false;
      if (m.t === "i") {
        j.i = { u: !!m.u, d: !!m.d, l: !!m.l, r: !!m.r, f: !!m.f };
        if (Number.isFinite(m.x) && Number.isFinite(m.y)) { j.i.x = m.x; j.i.y = m.y; }
        if (def.touche) def.touche(st, j);
        return true;
      }
      return def.geste && st.att <= 0 ? !!def.geste(st, j, m) : false;
    },
    tick(st, now) {
      const dt = borne((now - st.der) / 1000, 0, .25); st.der = now;
      if (st.fin || dt <= 0) return false;
      const k = Math.ceil(dt / LONG);
      for (let i = 0; i < k && !st.fin; i++) unPas(st, dt / k);
      return true;
    },
    vue(st, id) {
      return Object.assign({ jeu: def.id, moi: st.joueurs.findIndex(j => j.id === id), att: Math.max(0, R1(st.att)), t: R1(st.t), fin: st.fin, msg: st.msg,
        j: st.joueurs.map(j => Object.assign({ p: j.pseudo, b: j.bot, s: j.s }, def.vueJ ? def.vueJ(j, st) : {})) }, def.vue ? def.vue(st) : {});
    },
    quitte(st, id) {
      const j = st.joueurs.find(p => p.id === id);
      if (!j || j.bot) return false;
      j.bot = true; j.i = {}; j.pseudo += " (ordi)"; return true;
    }
  };
}
const jeu = (def) => { JEUX[def.id] = moteur(def); };
const versDir = (j, dx, dy, zone) => { const z = zone === undefined ? .35 : zone, m = Math.hypot(dx, dy) || 1; j.i = { l: dx / m < -z, r: dx / m > z, u: dy / m < -z, d: dy / m > z, f: false }; };
const axe = (i) => { const x = (i.r ? 1 : 0) - (i.l ? 1 : 0), y = (i.d ? 1 : 0) - (i.u ? 1 : 0), m = Math.hypot(x, y) || 1; return [x / m, y / m]; };
const xy = (o) => ({ x: R1(o.x), y: R1(o.y) });

/* Balle coincée au même endroit trop longtemps : vrai une fois au bout de 5 s. */
function coincee(st, dt) {
  const b = st.b, r = st.repere;
  if (!r || Math.hypot(b.x - r.x, b.y - r.y) > 45) { st.repere = { x: b.x, y: b.y, t: 0 }; return false; }
  r.t += dt; if (r.t < 5) return false;
  st.repere = null; return true;
}

/* ===== Duel de raquettes ===== */
(() => {
  const W = 640, H = 400, PH = 72, PW = 10, BUT = 7;
  const servir = (st, sens) => { const a = rnd(-.35, .35); st.b = { x: W / 2, y: H / 2, vx: Math.cos(a) * 330 * sens, vy: Math.sin(a) * 330 }; st.pause = .9; };
  jeu({ id: "duel", MIN: 2, MAX: 2, C: { W, H, PH, PW, BUT },
    init(st) { st.joueurs.forEach((j, i) => { j.x = i ? W - 32 : 22; j.y = H / 2 - PH / 2; }); servir(st, Math.random() < .5 ? -1 : 1); },
    ordi(st, j) { const vient = j.n ? st.b.vx > 0 : st.b.vx < 0, vise = (vient ? st.b.y : H / 2) + rnd(-14, 14), d = vise - (j.y + PH / 2); j.i = { u: d < -14, d: d > 14 }; },
    pas(st, dt) {
      st.joueurs.forEach(j => {
        if (j.i.y !== undefined) j.y += borne(j.i.y - PH / 2 - j.y, -600 * dt, 600 * dt);
        j.y += ((j.i.d ? 1 : 0) - (j.i.u ? 1 : 0)) * (j.bot ? 270 : 420) * dt;
        j.y = borne(j.y, 0, H - PH);
      });
      if (st.pause > 0) { st.pause -= dt; return; }
      const b = st.b, r = 7;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy); }
      if (b.y > H - r) { b.y = H - r; b.vy = -Math.abs(b.vy); }
      st.joueurs.forEach((p, i) => {
        if (!(i ? b.vx > 0 : b.vx < 0)) return;
        if (b.x + r > p.x && b.x - r < p.x + PW && b.y + r > p.y && b.y - r < p.y + PH) {
          const a = ((b.y - p.y) / PH - .5) * 1.8, v = Math.min(820, Math.hypot(b.vx, b.vy) * 1.06);
          b.vx = Math.cos(a) * v * (i ? -1 : 1); b.vy = Math.sin(a) * v; b.x = i ? p.x - r : p.x + PW + r;
        }
      });
      if (b.x < -20 || b.x > W + 20) {
        const g = st.joueurs[b.x > W ? 0 : 1]; g.s++;
        if (g.s >= BUT) finir(st, [g]); else servir(st, b.x > W ? 1 : -1);
      }
    },
    vueJ: xy, vue: (st) => ({ b: { x: R1(st.b.x), y: R1(st.b.y) }, pause: st.pause > 0 }) });
})();

/* ===== Palet glissant ===== */
(() => {
  const W = 640, H = 360, BUT = 7, MR = 24, PR = 14, CAGE = 120;
  const servir = (st, sens) => { st.b = { x: W / 2 + sens * 60, y: H / 2, vx: 0, vy: 0 }; };
  jeu({ id: "palet", MIN: 2, MAX: 2, C: { W, H, MR, PR, CAGE, BUT },
    init(st) { st.joueurs.forEach((j, i) => { j.x = j.px = i ? W - 80 : 80; j.y = j.py = H / 2; }); servir(st, 0); },
    ordi(st, j) {
      const b = st.b, moi = j.n ? b.x > W / 2 - 10 : b.x < W / 2 + 10, s = j.n ? 1 : -1;
      const derriere = j.n ? b.x < j.x : b.x > j.x;
      if (!moi) j.i = { x: j.n ? W - 70 : 70, y: H / 2 + (b.y - H / 2) * .5 };
      else j.i = derriere ? { x: b.x - s * 6, y: b.y + rnd(-9, 9) } : { x: b.x + s * 60, y: b.y + (b.y > H / 2 ? -40 : 40) };
    },
    pas(st, dt) {
      const b = st.b;
      st.joueurs.forEach((m, i) => {
        m.px = m.x; m.py = m.y;
        const v = (m.bot ? 270 : 900) * dt;
        if (m.i.x !== undefined) { const dx = m.i.x - m.x, dy = m.i.y - m.y, d = Math.hypot(dx, dy) || 1, k = Math.min(d, v) / d; m.x += dx * k; m.y += dy * k; }
        const [ax, ay] = axe(m.i); m.x += ax * 380 * dt; m.y += ay * 380 * dt;
        m.x = borne(m.x, (i ? W / 2 : 0) + MR, (i ? W : W / 2) - MR); m.y = borne(m.y, MR, H - MR);
      });
      for (let k = 0; k < 3; k++) {
        b.x += b.vx * dt / 3; b.y += b.vy * dt / 3;
        if (b.y < PR) { b.y = PR; b.vy = Math.abs(b.vy); } if (b.y > H - PR) { b.y = H - PR; b.vy = -Math.abs(b.vy); }
        const cage = Math.abs(b.y - H / 2) < CAGE / 2;
        if (b.x < PR && !cage) { b.x = PR; b.vx = Math.abs(b.vx); } if (b.x > W - PR && !cage) { b.x = W - PR; b.vx = -Math.abs(b.vx); }
        st.joueurs.forEach(m => {
          const dx = b.x - m.x, dy = b.y - m.y, d = Math.hypot(dx, dy);
          if (d >= MR + PR || !d) return;
          const nx = dx / d, ny = dy / d; b.x = m.x + nx * (MR + PR); b.y = m.y + ny * (MR + PR);
          const rel = (b.vx - (m.x - m.px) / dt) * nx + (b.vy - (m.y - m.py) / dt) * ny;
          if (rel < 0) { b.vx -= 1.9 * rel * nx; b.vy -= 1.9 * rel * ny; }
          const v = Math.hypot(b.vx, b.vy); if (v > 850) { b.vx *= 850 / v; b.vy *= 850 / v; }
        });
      }
      const f = Math.pow(.6, dt); b.vx *= f; b.vy *= f;
      if (coincee(st, dt)) { st.msg = "Palet coincé : on le remet au centre."; servir(st, 0); st.b.vx = rnd(-90, 90); st.b.vy = rnd(-90, 90); return; }
      if (b.x < -PR || b.x > W + PR) {
        const g = st.joueurs[b.x > W ? 0 : 1]; g.s++;
        if (g.s >= BUT) finir(st, [g]); else { st.msg = g.pseudo + " marque !"; servir(st, b.x > W ? 1 : -1); }
      }
    },
    vueJ: xy, vue: (st) => ({ b: xy(st.b) }) });
})();

/* ===== Réflexes (2 à 6) : chacun mesure son temps chez lui, donc une connexion lente ne pénalise pas ===== */
(() => {
  const BUT = 5;
  const manche = (st) => { st.phase = "attente"; st.quand = st.t + rnd(1.8, 4.5); st.joueurs.forEach(j => { j.ms = null; j.faux = false; j.prevu = j.bot ? rnd(.24, .52) : 0; }); };
  function juger(st) {
    const ok = st.joueurs.filter(j => j.ms !== null).sort((a, b) => a.ms - b.ms);
    if (ok.length) { ok[0].s++; st.msg = ok[0].pseudo + " est le plus rapide : " + ok[0].ms + " ms !"; } else st.msg = "Personne n'a tapé à temps.";
    st.phase = "resultat"; st.quand = st.t + 2.6;
    if (ok.length && ok[0].s >= BUT) finir(st, [ok[0]]);
  }
  jeu({ id: "reflexes", MIN: 2, MAX: 6, C: { BUT }, init: manche,
    geste(st, j, m) {
      if (m.t !== "tap" || j.faux || j.ms !== null) return false;
      if (st.phase === "attente") { j.faux = true; st.msg = j.pseudo + " a tapé trop tôt !"; return true; }
      if (st.phase !== "vert") return false;
      const max = (st.t - st.quand) * 1000 + 40;
      j.ms = Math.round(borne(Number(m.ms) || max, 90, Math.max(90, max))); return true;
    },
    pas(st) {
      if (st.phase === "attente") {
        if (st.joueurs.every(j => j.faux)) { st.msg = "Tout le monde a tapé trop tôt !"; st.phase = "resultat"; st.quand = st.t + 2.2; }
        else if (st.t >= st.quand) { st.phase = "vert"; st.quand = st.t; st.msg = ""; }
      } else if (st.phase === "vert") {
        const e = st.t - st.quand;
        st.joueurs.forEach(j => { if (j.bot && j.ms === null && !j.faux && e >= (j.prevu || .4)) j.ms = Math.round((j.prevu || .4) * 1000); });
        const premier = Math.min(...st.joueurs.filter(j => j.ms !== null).map(j => j.ms));
        if (st.joueurs.every(j => j.faux || j.ms !== null) || e > 3 || (premier < 1e9 && e * 1000 > premier + 500)) juger(st);
      } else if (st.t >= st.quand) { st.msg = ""; manche(st); }
    },
    vueJ: (j) => ({ ms: j.ms, faux: j.faux }), vue: (st) => ({ phase: st.phase }) });
})();

/* ===== Chars (2 à 4) ===== */
(() => {
  const W = 640, H = 400, BUT = 5;
  const MURS = [[150, 80, 20, 120], [470, 200, 20, 120], [290, 0, 60, 70], [290, 330, 60, 70], [240, 180, 160, 20], [80, 300, 100, 18], [460, 82, 100, 18]];
  const COINS = [[60, 60, 0], [W - 60, H - 60, Math.PI], [W - 60, 55, Math.PI], [60, H - 45, 0]];
  const mur = (x, y, r) => x < r || y < r || x > W - r || y > H - r || MURS.some(([a, b, c, d]) => x + r > a && x - r < a + c && y + r > b && y - r < b + d);
  const ligne = (a, b) => { const n = Math.ceil(dist(a, b) / 8); for (let i = 1; i < n; i++) if (mur(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, 3)) return false; return true; };
  function placer(st, j, k) {
    if (k === undefined) k = [0, 1, 2, 3].map(c => [c, Math.min(...st.joueurs.filter(o => o !== j).map(o => Math.hypot(o.x - COINS[c][0], o.y - COINS[c][1])))]).sort((a, b) => b[1] - a[1])[0][0];
    [j.x, j.y, j.a] = COINS[k]; j.cd = .5; j.inv = 1.5; j.coince = 0; j.esquive = 0;
  }
  jeu({ id: "chars", MIN: 2, MAX: 4, C: { W, H, MURS, BUT },
    init(st) { st.obus = []; st.joueurs.forEach((j, i) => placer(st, j, i)); },
    ordi(st, j) {
      const c = st.joueurs.filter(o => o !== j).sort((a, b) => dist(a, j) - dist(b, j))[0];
      let d = Math.atan2(c.y - j.y, c.x - j.x) - j.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const D = dist(c, j), voit = ligne(j, c);
      if (j.avant && Math.hypot(j.avant[0] - j.x, j.avant[1] - j.y) < 2 && j.i.u) j.coince++; else j.coince = 0;
      j.avant = [j.x, j.y];
      if (j.coince > 3) { j.esquive = 9; j.sens = Math.random() < .5; j.coince = 0; }
      if (j.esquive > 0) { j.esquive--; j.i = { d: j.esquive > 5, u: j.esquive <= 4, l: j.sens && j.esquive > 2, r: !j.sens && j.esquive > 2, f: false }; return; }
      j.i = { l: d < -.1, r: d > .1, u: !voit || D > 150, d: voit && D < 80, f: voit && Math.abs(d) < .18 && c.inv <= 0 && Math.random() < .45 };
    },
    pas(st, dt) {
      st.joueurs.forEach(j => {
        j.a += ((j.i.r ? 1 : 0) - (j.i.l ? 1 : 0)) * 3.2 * dt;
        const v = ((j.i.u ? 1 : 0) - (j.i.d ? 1 : 0)) * 140 * dt, nx = j.x + Math.cos(j.a) * v, ny = j.y + Math.sin(j.a) * v;
        if (!mur(nx, j.y, 15)) j.x = nx; if (!mur(j.x, ny, 15)) j.y = ny;
        j.cd -= dt; j.inv -= dt;
        if (j.i.f && j.cd <= 0 && st.obus.filter(o => o.de === j).length < 3) {
          const x = j.x + Math.cos(j.a) * 22, y = j.y + Math.sin(j.a) * 22;
          j.cd = .4; if (!mur(x, y, 4)) st.obus.push({ x, y, vx: Math.cos(j.a) * 320, vy: Math.sin(j.a) * 320, vie: 3, reb: 2, de: j });
        }
      });
      for (const o of st.obus) {
        o.vie -= dt;
        const nx = o.x + o.vx * dt; if (mur(nx, o.y, 4)) { o.vx *= -1; o.reb--; } else o.x = nx;
        const ny = o.y + o.vy * dt; if (mur(o.x, ny, 4)) { o.vy *= -1; o.reb--; } else o.y = ny;
        for (const j of st.joueurs) if (o.vie > 0 && j.inv <= 0 && dist(o, j) < 17 && (o.de !== j || o.vie < 2.8)) {
          o.vie = 0;
          if (o.de === j) { j.s = Math.max(0, j.s - 1); st.msg = j.pseudo + " se touche tout seul !"; }
          else { o.de.s++; st.msg = o.de.pseudo + " touche " + j.pseudo + " !"; if (o.de.s >= BUT) return finir(st, [o.de]); }
          placer(st, j);
        }
      }
      st.obus = st.obus.filter(o => o.vie > 0 && o.reb >= 0);
    },
    vueJ: (j) => ({ x: R1(j.x), y: R1(j.y), a: Math.round(j.a * 100) / 100, inv: j.inv > 0 }), vue: (st) => ({ obus: st.obus.map(o => [R1(o.x), R1(o.y), Math.round(o.vx), Math.round(o.vy)]) }) });
})();

/* ===== Traînées (2 à 4) ===== */
(() => {
  const LG = 80, HG = 50, BUT = 3;
  const DEP = [[10, 25, 1, 0], [LG - 11, 25, -1, 0], [40, 6, 0, 1], [40, HG - 7, 0, -1]];
  const libre = (st, x, y) => x >= 0 && y >= 0 && x < LG && y < HG && !st.g[y * LG + x];
  function manche(st) {
    st.g = new Uint8Array(LG * HG); st.acc = -1; st.repos = 0; st.no = (st.no || 0) + 1;
    st.joueurs.forEach((j, i) => { const [x, y, dx, dy] = DEP[i]; j.x = x; j.y = y; j.d = [dx, dy]; j.nd = j.d; j.vif = true; j.traj = [x, y, x, y]; st.g[y * LG + x] = i + 1; });
  }
  function place(st, x, y, max) {
    if (!libre(st, x, y)) return -1;
    const vus = new Set([y * LG + x]), q = [[x, y]];
    for (let k = 0; k < q.length && k < max; k++) for (const [dx, dy] of VOISINS) { const a = q[k][0] + dx, b = q[k][1] + dy, c = b * LG + a; if (libre(st, a, b) && !vus.has(c)) { vus.add(c); q.push([a, b]); } }
    return Math.min(max, q.length);
  }
  const tourner = (j, d) => { if (d[0] !== -j.d[0] || d[1] !== -j.d[1]) j.nd = d; };
  jeu({ id: "trainees", MIN: 2, MAX: 4, C: { LG, HG, BUT }, init: manche,
    touche(st, j) { const i = j.i; if (i.u) tourner(j, [0, -1]); else if (i.d) tourner(j, [0, 1]); else if (i.l) tourner(j, [-1, 0]); else if (i.r) tourner(j, [1, 0]); },
    pas(st, dt) {
      if (st.repos > 0) { st.repos -= dt; if (st.repos <= 0) manche(st); return; }
      st.acc += dt;
      while (st.acc > .06) {
        st.acc -= .06;
        const vifs = st.joueurs.filter(j => j.vif);
        vifs.forEach(j => {
          if (j.bot) { let m = -9; const [dx, dy] = j.d; [[dx, dy], [dy, -dx], [-dy, dx]].forEach((d, k) => { const v = place(st, j.x + d[0], j.y + d[1], 110) + (k ? 0 : 4) + Math.random() * 4; if (v > m) { m = v; j.nd = d; } }); }
          if (j.nd !== j.d && (j.nd[0] !== j.d[0] || j.nd[1] !== j.d[1])) j.traj.push(j.x, j.y);
          j.d = j.nd; j.x += j.d[0]; j.y += j.d[1]; j.traj[j.traj.length - 2] = j.x; j.traj[j.traj.length - 1] = j.y;
        });
        const morts = vifs.filter(j => !libre(st, j.x, j.y) || vifs.some(o => o !== j && o.x === j.x && o.y === j.y));
        vifs.forEach(j => { if (morts.includes(j)) j.vif = false; else st.g[j.y * LG + j.x] = j.n + 1; });
        const reste = st.joueurs.filter(j => j.vif);
        if (reste.length <= 1) {
          if (reste.length) { reste[0].s++; st.msg = reste[0].pseudo + " remporte la manche."; if (reste[0].s >= BUT) return finir(st, [reste[0]]); } else st.msg = "Collision ! Manche nulle.";
          st.repos = 1.6; return;
        }
      }
    },
    vueJ: (j) => ({ tr: j.traj, v: j.vif }), vue: (st) => ({ no: st.no }) });
})();

/* ===== Sprint (2 à 4) ===== */
jeu({ id: "sprint", MIN: 2, MAX: 4, C: { BUT: 60 },
  init(st) { st.joueurs.forEach(j => { j.av = 0; j.der = -1; j.proch = rnd(.1, .2); }); },
  geste(st, j, m) { if (m.t !== "tap" || st.t - j.der < .05) return false; j.der = st.t; this.avance(st, j); return true; },
  avance(st, j) { j.av++; if (j.av >= 60) { j.s = 1; finir(st, [j], j.pseudo + " gagne la course en " + st.t.toFixed(2).replace(".", ",") + " s !"); } },
  pas(st) { for (const j of st.joueurs) if (j.bot && !st.fin && st.t >= j.proch) { j.proch = st.t + rnd(.105, .19); this.avance(st, j); } },
  vueJ: (j) => ({ av: j.av }) });

/* ===== Sumo glacé (2 à 6) ===== */
(() => {
  const W = 560, H = 560, CX = 280, CY = 280, RAY = 240, PR = 22, BUT = 3;
  function manche(st) { st.glace = RAY; st.repos = 0; const n = st.joueurs.length; st.joueurs.forEach((j, i) => { const a = i * Math.PI * 2 / n - Math.PI / 2; j.x = CX + Math.cos(a) * 150; j.y = CY + Math.sin(a) * 150; j.vx = j.vy = 0; j.vif = true; }); }
  jeu({ id: "sumo", MIN: 2, MAX: 6, C: { W, H, PR, BUT }, init: manche,
    ordi(st, j) {
      if (!j.vif) return;
      const c = st.joueurs.filter(o => o.vif && o !== j).sort((a, b) => dist(a, j) - dist(b, j))[0];
      if (Math.hypot(j.x + j.vx * .35 - CX, j.y + j.vy * .35 - CY) > st.glace - 50) versDir(j, CX - j.x, CY - j.y);
      else if (c) versDir(j, c.x - j.x + rnd(-20, 20), c.y - j.y + rnd(-20, 20));
    },
    pas(st, dt) {
      if (st.repos > 0) { st.repos -= dt; if (st.repos <= 0) manche(st); return; }
      st.glace = Math.max(100, st.glace - dt * 6);
      const V = st.joueurs.filter(j => j.vif);
      V.forEach(j => { const [ax, ay] = axe(j.i), f = Math.pow(.55, dt), p = j.bot ? 420 : 520; j.vx = (j.vx + ax * p * dt) * f; j.vy = (j.vy + ay * p * dt) * f; j.x += j.vx * dt; j.y += j.vy * dt; });
      chocs(V, PR, 1.15);
      V.forEach(j => { if (Math.hypot(j.x - CX, j.y - CY) > st.glace + PR * .3) j.vif = false; });
      const r = V.filter(j => j.vif);
      if (r.length <= 1) { if (r.length) { r[0].s++; st.msg = r[0].pseudo + " gagne la manche."; if (r[0].s >= BUT) return finir(st, [r[0]]); } else st.msg = "Tout le monde est tombé ! Manche nulle."; st.repos = 1.6; }
    },
    vueJ: (j) => ({ x: R1(j.x), y: R1(j.y), v: j.vif }), vue: (st) => ({ glace: Math.round(st.glace) }) });
})();
function chocs(V, r, force) {
  for (let a = 0; a < V.length; a++) for (let b = a + 1; b < V.length; b++) {
    const A = V[a], B = V[b], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    if (d >= r * 2 || !d) continue;
    const nx = dx / d, ny = dy / d, o = (r * 2 - d) / 2; A.x -= nx * o; A.y -= ny * o; B.x += nx * o; B.y += ny * o;
    const v = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny; if (v > 0) { const k = v * force; A.vx -= k * nx; A.vy -= k * ny; B.vx += k * nx; B.vy += k * ny; }
  }
}

/* ===== Taupes en folie (2 à 4) ===== */
(() => {
  const DUREE = 40, N = 12;
  function taper(st, j, k) {
    const o = st.trous[k]; if (!o || o.qui < 0 || o.haut < .3) return false;
    if (o.qui === j.n) j.s += o.or ? 3 : 1;
    o.qui = -1; o.haut = 0; return true;
  }
  jeu({ id: "taupes", MIN: 2, MAX: 4, C: { DUREE }, delaiOrdi: .5,
    init(st) { st.trous = Array.from({ length: N }, () => ({ qui: -1, haut: 0, vie: 0, or: false })); st.proch = 0; },
    geste: (st, j, m) => m.t === "tape" && taper(st, j, m.k | 0),
    ordi(st, j) { const k = st.trous.findIndex(o => o.qui === j.n && o.haut >= .5); if (k >= 0 && Math.random() < .7) taper(st, j, k); },
    pas(st, dt) {
      st.proch -= dt;
      if (st.proch <= 0) { st.proch = (.5 - st.t / DUREE * .22) * 1.6 / st.joueurs.length + .1; const L = st.trous.filter(o => o.qui < 0); if (L.length) Object.assign(L[ent(L.length)], { qui: ent(st.joueurs.length), haut: 0, vie: rnd(1, 1.6) - st.t / DUREE * .4, or: Math.random() < .12 }); }
      st.trous.forEach(o => { if (o.qui >= 0) { o.haut = Math.min(1, o.haut + dt * 6); o.vie -= dt; if (o.vie <= 0) { o.qui = -1; o.haut = 0; } } });
      if (st.t >= DUREE) finir(st, meilleurs(st));
    },
    vue: (st) => ({ trous: st.trous.map(o => [o.qui, R1(o.haut), o.or ? 1 : 0]), reste: Math.max(0, Math.ceil(DUREE - st.t)) }) });
})();

/* ===== Boum ! : bombes dans un labyrinthe (2 à 4) ===== */
(() => {
  const LG = 13, HG = 11, BUT = 3, MECHE = 2.3;
  const DEP = [[0, 0], [LG - 1, HG - 1], [LG - 1, 0], [0, HG - 1]];
  const K = (x, y) => y * LG + x, dans = (x, y) => x >= 0 && y >= 0 && x < LG && y < HG;
  /* cases : 0 libre, 1 mur, 2 caisse, 3 bonus bombe, 4 bonus flamme, 5 bonus vitesse */
  function manche(st) {
    st.g = Array(LG * HG).fill(0); st.bombes = []; st.feux = []; st.repos = 0; st.debut = st.t; st.pluie = 0;
    for (let y = 0; y < HG; y++) for (let x = 0; x < LG; x++) {
      if (x % 2 && y % 2) st.g[K(x, y)] = 1;
      else if (Math.random() < .68 && !DEP.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 3)) st.g[K(x, y)] = 2;
    }
    st.joueurs.forEach((j, i) => { [j.x, j.y] = DEP[i]; j.tx = j.x; j.ty = j.y; j.vif = true; j.nb = 1; j.portee = 2; j.vit = 4; });
  }
  const bombeEn = (st, x, y) => st.bombes.find(b => b.x === x && b.y === y);
  const passe = (st, x, y) => dans(x, y) && st.g[K(x, y)] !== 1 && st.g[K(x, y)] !== 2 && !bombeEn(st, x, y);
  function souffle(st, x, y, p) {
    const out = [[x, y]];
    for (const [dx, dy] of VOISINS) for (let k = 1; k <= p; k++) { const a = x + dx * k, b = y + dy * k; if (!dans(a, b) || st.g[K(a, b)] === 1) break; out.push([a, b]); if (st.g[K(a, b)] === 2) break; }
    return out;
  }
  function poser(st, j) {
    const x = Math.round(j.x), y = Math.round(j.y);
    if (st.g[K(x, y)] === 1 || bombeEn(st, x, y) || st.bombes.filter(b => b.de === j).length >= j.nb) return;
    st.bombes.push({ x, y, t: MECHE, p: j.portee, de: j });
  }
  function exploser(st, b) {
    if (b.fini) return; b.fini = true;
    for (const [x, y] of souffle(st, b.x, b.y, b.p)) {
      const c = st.g[K(x, y)];
      if (c === 2) { const r = Math.random(); st.g[K(x, y)] = r < .14 ? 3 : r < .28 ? 4 : r < .36 ? 5 : 0; } else if (c > 2) st.g[K(x, y)] = 0;
      st.feux.push({ x, y, t: .45 });
      const o = bombeEn(st, x, y); if (o && !o.fini) exploser(st, o);
    }
  }
  function danger(st, plus) { const D = new Set(st.feux.map(f => K(f.x, f.y))); st.bombes.concat(plus || []).forEach(b => souffle(st, b.x, b.y, b.p).forEach(([x, y]) => D.add(K(x, y)))); return D; }
  function chemin(st, x, y, but, evite) {
    const vus = new Map([[K(x, y), null]]), q = [[x, y, 0]];
    for (let i = 0; i < q.length; i++) {
      const [a, b, n] = q[i];
      if (but(a, b)) { let k = K(a, b), pr = null; while (vus.get(k) !== null) { pr = k; k = vus.get(k); } return { n, pas: pr === null ? [x, y] : [pr % LG, Math.floor(pr / LG)] }; }
      for (const [dx, dy] of VOISINS) { const c = a + dx, d = b + dy; if (passe(st, c, d) && !vus.has(K(c, d)) && !(evite && evite.has(K(c, d)))) { vus.set(K(c, d), K(a, b)); q.push([c, d, n + 1]); } }
    }
    return null;
  }
  jeu({ id: "boum", MIN: 2, MAX: 4, C: { LG, HG, BUT, MECHE }, init: manche,
    ordi(st, j) {
      if (!j.vif || st.repos > 0) return;
      const x = j.tx, y = j.ty, D = danger(st), feu = new Set(st.feux.map(f => K(f.x, f.y))); j.i = {};
      const vers = (c) => { if (!c) return; const dx = c.pas[0] - x, dy = c.pas[1] - y; j.i = { l: dx < 0, r: dx > 0, u: dy < 0, d: dy > 0 }; };
      if (D.has(K(x, y))) return vers(chemin(st, x, y, (a, b) => !D.has(K(a, b)), feu));
      const utile = (a, b) => VOISINS.some(([dx, dy]) => dans(a + dx, b + dy) && st.g[K(a + dx, b + dy)] === 2) || st.joueurs.some(o => o !== j && o.vif && ((Math.round(o.x) === a && Math.abs(o.y - b) <= 2) || (Math.round(o.y) === b && Math.abs(o.x - a) <= 2)));
      if (utile(x, y) && st.bombes.filter(b => b.de === j).length < j.nb && Math.abs(j.x - x) + Math.abs(j.y - y) < .3) {
        const D2 = danger(st, [{ x, y, p: j.portee }]), f = chemin(st, x, y, (a, b) => !D2.has(K(a, b)), feu);
        if (f && f.n <= 6 && Math.random() < .6) { poser(st, j); return vers(f); }
      }
      vers(chemin(st, x, y, (a, b) => !D.has(K(a, b)) && (st.g[K(a, b)] > 2 || ((a !== x || b !== y) && utile(a, b))), D));
    },
    touche(st, j) { if (j.i.f && !j.appui && j.vif && st.att <= 0 && !(st.repos > 0)) poser(st, j); j.appui = j.i.f; },
    pas(st, dt) {
      if (st.repos > 0) { st.repos -= dt; if (st.repos <= 0) manche(st); return; }
      for (const j of st.joueurs) {
        if (!j.vif) continue;
        let reste = j.vit * dt;
        for (let k = 0; k < 2 && reste > 0; k++) {
          const dx = j.tx - j.x, dy = j.ty - j.y, d = Math.abs(dx) + Math.abs(dy);
          if (d > reste) { j.x += Math.sign(dx) * Math.min(reste, Math.abs(dx)); j.y += Math.sign(dy) * Math.min(reste, Math.abs(dy)); reste = 0; }
          else {
            j.x = j.tx; j.y = j.ty; reste -= d;
            const i = j.i, essais = []; if (i.l) essais.push([-1, 0]); if (i.r) essais.push([1, 0]); if (i.u) essais.push([0, -1]); if (i.d) essais.push([0, 1]);
            const e = essais.find(([a, b]) => passe(st, j.tx + a, j.ty + b)); if (e) { j.tx += e[0]; j.ty += e[1]; } else reste = 0;
          }
        }
        const k = K(Math.round(j.x), Math.round(j.y)), c = st.g[k];
        if (c > 2) { st.g[k] = 0; if (c === 3) j.nb = Math.min(5, j.nb + 1); else if (c === 4) j.portee = Math.min(7, j.portee + 1); else j.vit = Math.min(6.5, j.vit + .6); }
      }
      if (st.t - st.debut > 75) { st.msg = "Mort subite : les bombes tombent du ciel !"; st.pluie -= dt; if (st.pluie <= 0) { st.pluie = .5; const x = ent(LG), y = ent(HG); if (passe(st, x, y)) st.bombes.push({ x, y, t: MECHE, p: 2, de: null }); } }
      st.bombes.forEach(b => { b.t -= dt; }); st.bombes.filter(b => b.t <= 0).forEach(b => exploser(st, b)); st.bombes = st.bombes.filter(b => !b.fini);
      st.feux.forEach(f => { f.t -= dt; }); st.feux = st.feux.filter(f => f.t > 0);
      st.joueurs.forEach(j => { if (j.vif && st.feux.some(f => f.x === Math.round(j.x) && f.y === Math.round(j.y))) j.vif = false; });
      const r = st.joueurs.filter(j => j.vif);
      if (r.length <= 1 && !(st.feux.length && r.length)) {
        if (r.length) { r[0].s++; st.msg = r[0].pseudo + " gagne la manche !"; if (r[0].s >= BUT) return finir(st, [r[0]]); } else st.msg = "Tout a sauté ! Manche nulle.";
        st.repos = 2;
      }
    },
    vueJ: (j) => ({ x: Math.round(j.x * 100) / 100, y: Math.round(j.y * 100) / 100, v: j.vif }),
    vue: (st) => ({ g: st.g.join(""), bo: st.bombes.map(b => [b.x, b.y, R1(b.t)]), fe: st.feux.map(f => [f.x, f.y]) }) });
})();

/* ===== Festin de serpents (2 à 6) ===== */
(() => {
  const LG = 40, HG = 25, DUREE = 90;
  const occ = (st) => { const s = new Set(); st.joueurs.forEach(j => { if (j.vif) j.c.forEach(([x, y]) => s.add(y * LG + x)); }); return s; };
  function naitre(st, j) {
    const o = occ(st); let x, y, k = 0;
    do { x = 5 + ent(LG - 10); y = 3 + ent(HG - 6); } while (k++ < 60 && [...Array(9).keys()].some(i => o.has(y * LG + x - 4 + i)));
    const s = x < LG / 2 ? 1 : -1; j.c = [[x, y], [x - s, y], [x - 2 * s, y]]; j.d = [s, 0]; j.nd = j.d; j.pousse = 0; j.vif = true;
  }
  function pomme(st) { const o = occ(st); st.pommes.forEach(p => o.add(p[1] * LG + p[0])); for (let k = 0; k < 50; k++) { const x = ent(LG), y = ent(HG); if (!o.has(y * LG + x)) { st.pommes.push([x, y, Math.random() < .08 ? 1 : 0]); return; } } }
  jeu({ id: "festin", MIN: 2, MAX: 6, C: { LG, HG, DUREE },
    init(st) { st.pommes = []; st.acc = 0; st.joueurs.forEach(j => { j.vif = false; }); st.joueurs.forEach(j => naitre(st, j)); for (let i = 0; i < 6 + st.joueurs.length; i++) pomme(st); },
    touche(st, j) { if (!j.d) return; const i = j.i, d = i.u ? [0, -1] : i.d ? [0, 1] : i.l ? [-1, 0] : i.r ? [1, 0] : null; if (d && (d[0] !== -j.d[0] || d[1] !== -j.d[1])) j.nd = d; },
    pas(st, dt) {
      if (st.t >= DUREE) return finir(st, meilleurs(st));
      st.joueurs.forEach(j => { if (!j.vif) { j.retour -= dt; if (j.retour <= 0) naitre(st, j); } });
      st.acc += dt; if (st.acc < .105) return; st.acc -= .105;
      const o = occ(st), V = st.joueurs.filter(j => j.vif);
      V.forEach(j => {
        const [hx, hy] = j.c[0];
        if (j.bot) {
          const p = st.pommes.slice().sort((a, b) => Math.abs(a[0] - hx) + Math.abs(a[1] - hy) - Math.abs(b[0] - hx) - Math.abs(b[1] - hy))[0] || [LG / 2, HG / 2];
          let m = -1e9; const [dx, dy] = j.d;
          [[dx, dy], [dy, -dx], [-dy, dx]].forEach(d => {
            const x = hx + d[0], y = hy + d[1]; let v = -(Math.abs(p[0] - x) + Math.abs(p[1] - y)) + Math.random();
            if (x < 0 || y < 0 || x >= LG || y >= HG || o.has(y * LG + x)) v -= 1000; else v -= 6 * VOISINS.filter(([a, b]) => x + a < 0 || y + b < 0 || x + a >= LG || y + b >= HG || (o.has((y + b) * LG + x + a) && (x + a !== hx || y + b !== hy))).length ** 2 / 2;
            if (v > m) { m = v; j.nd = d; }
          });
        }
        j.d = j.nd; j.c.unshift([hx + j.d[0], hy + j.d[1]]);
        const [x, y] = j.c[0], k = st.pommes.findIndex(p => p[0] === x && p[1] === y);
        if (k >= 0) { const v = st.pommes[k][2] ? 5 : 1; j.s += v; j.pousse += v; st.pommes.splice(k, 1); }
        if (j.pousse > 0) j.pousse--; else j.c.pop();
      });
      const corps = new Map(); V.forEach(j => j.c.forEach(([x, y], i) => { const k = y * LG + x; if (i) corps.set(k, j); }));
      const morts = V.filter(j => { const [x, y] = j.c[0]; return x < 0 || y < 0 || x >= LG || y >= HG || corps.has(y * LG + x) || V.some(q => q !== j && q.c[0][0] === x && q.c[0][1] === y); });
      morts.forEach(j => { const t = corps.get(j.c[0][1] * LG + j.c[0][0]); if (t && t !== j) { t.s += 3; st.msg = t.pseudo + " a piégé " + j.pseudo + " (+3)."; } j.vif = false; j.retour = 2; j.c.forEach(([x, y], i) => { if (i % 2 && st.pommes.length < 60 && x >= 0 && y >= 0 && x < LG && y < HG) st.pommes.push([x, y, 0]); }); });
      while (st.pommes.length < 6 + st.joueurs.length) { const n = st.pommes.length; pomme(st); if (st.pommes.length === n) break; }
    },
    vueJ: (j) => { const p = []; j.c.forEach(([x, y], i) => { const a = j.c[i - 1], b = j.c[i + 1]; if (!a || !b || (a[0] - x) !== (x - b[0]) || (a[1] - y) !== (y - b[1])) p.push(x, y); }); return { c: j.vif ? p : [], v: j.vif, l: j.c.length }; },
    vue: (st) => ({ po: st.pommes, reste: Math.max(0, Math.ceil(DUREE - st.t)) }) });
})();

/* ===== Foot glissant (2 à 6, en deux équipes) ===== */
(() => {
  const W = 680, H = 400, PR = 17, BR = 10, CAGE = 130, BUT = 5, DUREE = 150;
  function placer(st) { const e = [0, 0]; st.b = { x: W / 2, y: H / 2, vx: 0, vy: 0 }; st.joueurs.forEach(j => { const k = e[j.eq]++, c = st.joueurs.filter(o => o.eq === j.eq).length; j.x = j.eq ? W * .78 : W * .22; j.y = H * (k + 1) / (c + 1); j.vx = j.vy = 0; j.cd = 0; }); st.pause = .8; }
  const equipe = (st, e) => st.joueurs.filter(j => j.eq === e);
  jeu({ id: "foot", MIN: 2, MAX: 6, C: { W, H, PR, BR, CAGE, BUT, DUREE },
    init(st) { st.buts = [0, 0]; st.joueurs.forEach((j, i) => { j.eq = i % 2; }); placer(st); },
    ordi(st, j) {
      const s = j.eq ? -1 : 1, b = st.b, bx = b.x + b.vx * .25, by = b.y + b.vy * .25, but = { x: j.eq ? 0 : W, y: H / 2 };
      const chasse = equipe(st, j.eq).sort((a, c) => dist(a, b) - dist(c, b))[0] === j;
      if (!chasse) return versDir(j, (j.eq ? W * .82 : W * .18) - j.x, H / 2 + (b.y - H / 2) * .6 - j.y, .3);
      const a = Math.atan2(but.y - by, but.x - bx), cx = bx - Math.cos(a) * 24, cy = by - Math.sin(a) * 24;
      if ((j.x - bx) * s > -4) versDir(j, bx - s * 60 - j.x, by + (j.y > by ? 38 : -38) - j.y);
      else { versDir(j, cx - j.x, cy - j.y); j.i.f = dist(j, b) < 36 && Math.random() < .5; }
    },
    pas(st, dt) {
      const b = st.b;
      if (st.pause > 0) { st.pause -= dt; return; }
      st.joueurs.forEach(j => {
        const [ax, ay] = axe(j.i), f = Math.pow(.12, dt), p = j.bot ? 420 : 520;
        j.vx = (j.vx + ax * p * dt) * f; j.vy = (j.vy + ay * p * dt) * f; j.x = borne(j.x + j.vx * dt, PR, W - PR); j.y = borne(j.y + j.vy * dt, PR, H - PR); j.cd -= dt;
        const dx = b.x - j.x, dy = b.y - j.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
        if (j.i.f && j.cd <= 0 && d < PR + BR + 9) { j.cd = .45; b.vx = nx * 470 + j.vx * .4; b.vy = ny * 470 + j.vy * .4; }
        if (d < PR + BR) { b.x = j.x + nx * (PR + BR); b.y = j.y + ny * (PR + BR); const v = (b.vx - j.vx) * nx + (b.vy - j.vy) * ny; if (v < 0) { b.vx -= 1.6 * v * nx; b.vy -= 1.6 * v * ny; } }
      });
      chocs(st.joueurs, PR, .9);
      const f = Math.pow(.42, dt); b.vx *= f; b.vy *= f; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < BR) { b.y = BR; b.vy = Math.abs(b.vy) * .85; } if (b.y > H - BR) { b.y = H - BR; b.vy = -Math.abs(b.vy) * .85; }
      if (coincee(st, dt)) { st.msg = "Ballon coincé : on repart du centre."; st.b = { x: W / 2, y: H / 2, vx: 0, vy: rnd(-200, 200) }; return; }
      const cage = Math.abs(b.y - H / 2) < CAGE / 2;
      if (!cage && b.x < BR) { b.x = BR; b.vx = Math.abs(b.vx) * .85; } if (!cage && b.x > W - BR) { b.x = W - BR; b.vx = -Math.abs(b.vx) * .85; }
      if (b.x < -4 || b.x > W + 4) {
        const e = b.x < 0 ? 1 : 0; st.buts[e]++; equipe(st, e).forEach(j => { j.s = st.buts[e]; }); st.msg = "But pour les " + (e ? "Bleus" : "Rouges") + " !";
        if (st.buts[e] >= BUT) return finir(st, equipe(st, e), "Les " + (e ? "Bleus" : "Rouges") + " gagnent " + st.buts[e] + " à " + st.buts[1 - e] + " !");
        placer(st);
      }
      if (st.t >= DUREE) { const [a, c] = st.buts; if (a !== c) finir(st, equipe(st, a > c ? 0 : 1), "Temps écoulé : les " + (a > c ? "Rouges" : "Bleus") + " gagnent " + Math.max(a, c) + " à " + Math.min(a, c) + " !"); else st.msg = "But en or : le prochain but gagne !"; if (a === c && st.t > DUREE + 60) finir(st, [], "Match nul !"); }
    },
    vueJ: (j) => ({ x: R1(j.x), y: R1(j.y), eq: j.eq }), vue: (st) => ({ b: xy(st.b), buts: st.buts, reste: Math.max(0, Math.ceil(DUREE - st.t)) }) });
})();

/* ===== Patate chaude (3 à 8) ===== */
(() => {
  const W = 640, H = 420, PR = 15;
  const ROCS = [[170, 130, 34], [470, 130, 34], [170, 290, 34], [470, 290, 34], [320, 210, 44]];
  function donner(st, j) { st.porteur = j.n; st.passe = .7; }
  function allumer(st) { const V = st.joueurs.filter(j => j.vif); donner(st, V[ent(V.length)]); st.meche = rnd(9, 17); st.pause = 1; st.msg = st.joueurs[st.porteur].pseudo + " a la patate !"; }
  jeu({ id: "patate", MIN: 3, MAX: 8, C: { W, H, PR, ROCS },
    init(st) { const n = st.joueurs.length; st.joueurs.forEach((j, i) => { const a = i / n * Math.PI * 2; j.x = W / 2 + Math.cos(a) * 250; j.y = H / 2 + Math.sin(a) * 160; j.vif = true; j.dx = 0; }); allumer(st); },
    ordi(st, j) {
      if (!j.vif) return;
      const p = st.joueurs[st.porteur];
      const contourne = (dx, dy) => { for (const [x, y, r] of ROCS) { const ex = x - j.x, ey = y - j.y, d = Math.hypot(ex, ey); if (d < r + PR + 16 && ex * dx + ey * dy > 0) { const s = ex * dy - ey * dx > 0 ? 1 : -1; return [-ey * s, ex * s]; } } return [dx, dy]; };
      if (p === j) { const c = st.joueurs.filter(o => o.vif && o !== j).sort((a, b) => dist(a, j) - dist(b, j))[0]; if (c) versDir(j, ...contourne(c.x - j.x, c.y - j.y)); return; }
      const d = dist(p, j); if (d > 230) { j.i = {}; return; }
      let bx = 0, by = 0, m = -1e9;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, x = j.x + Math.cos(a) * 60, y = j.y + Math.sin(a) * 60; if (x < PR || y < PR || x > W - PR || y > H - PR || ROCS.some(([u, v, r]) => Math.hypot(u - x, v - y) < r + PR)) continue; const v = Math.hypot(x - p.x, y - p.y) - Math.hypot(x - W / 2, y - H / 2) * .25 + rnd(0, 12); if (v > m) { m = v; bx = Math.cos(a); by = Math.sin(a); } }
      versDir(j, bx, by);
    },
    pas(st, dt) {
      const V = st.joueurs.filter(j => j.vif);
      V.forEach(j => {
        const [ax, ay] = axe(j.i), v = (st.porteur === j.n ? 205 : 180) * (j.bot ? .9 : 1) * (st.pause > 0 && st.porteur === j.n ? 0 : 1);
        j.x = borne(j.x + ax * v * dt, PR, W - PR); j.y = borne(j.y + ay * v * dt, PR, H - PR);
        ROCS.forEach(([x, y, r]) => { const dx = j.x - x, dy = j.y - y, d = Math.hypot(dx, dy) || 1; if (d < r + PR) { j.x = x + dx / d * (r + PR); j.y = y + dy / d * (r + PR); } });
      });
      if (st.pause > 0) { st.pause -= dt; return; }
      st.passe -= dt; st.meche -= dt;
      const p = st.joueurs[st.porteur];
      if (st.passe <= 0) { const c = V.find(j => j !== p && dist(j, p) < PR * 2 + 3); if (c) { p.s++; donner(st, c); st.msg = p.pseudo + " passe la patate à " + c.pseudo + " !"; } }
      if (st.meche <= 0) {
        const q = st.joueurs[st.porteur]; q.vif = false; st.boum = { x: R1(q.x), y: R1(q.y), t: R1(st.t) };
        const r = V.filter(j => j.vif);
        if (r.length === 1) return finir(st, r, "BOUM ! " + r[0].pseudo + " est le dernier debout et gagne !");
        allumer(st); st.msg = "BOUM ! " + q.pseudo + " est éliminé. " + st.msg;
      }
    },
    vueJ: (j) => ({ x: R1(j.x), y: R1(j.y), v: j.vif }), vue: (st) => ({ po: st.porteur, chaud: st.meche < 4 ? 2 : st.meche < 8 ? 1 : 0, boum: st.boum || null }) });
})();

/* ===== Peinture fraîche (2 à 6) ===== */
(() => {
  const CS = 20, LG = 32, HG = 20, W = LG * CS, H = HG * CS, PR = 13, DUREE = 60;
  const peindre = (st, x, y, r, n) => { for (let b = Math.floor((y - r) / CS); b <= (y + r) / CS; b++) for (let a = Math.floor((x - r) / CS); a <= (x + r) / CS; a++) if (a >= 0 && b >= 0 && a < LG && b < HG && Math.hypot((a + .5) * CS - x, (b + .5) * CS - y) <= r) st.g[b * LG + a] = n + 1; };
  jeu({ id: "peinture", MIN: 2, MAX: 6, C: { CS, LG, HG, W, H, PR, DUREE },
    init(st) { st.g = Array(LG * HG).fill(0); st.pots = []; st.proch = 3; const n = st.joueurs.length; st.joueurs.forEach((j, i) => { const a = i / n * Math.PI * 2; j.x = W / 2 + Math.cos(a) * 240; j.y = H / 2 + Math.sin(a) * 140; j.vx = j.vy = 0; j.but = null; }); },
    ordi(st, j) {
      const pot = st.pots.find(p => dist(p, j) < 170);
      if (pot) j.but = { x: pot.x, y: pot.y };
      if (!j.but || dist(j.but, j) < 18 || Math.random() < .02) {
        let m = -1; for (let k = 0; k < 10; k++) { const x = rnd(20, W - 20), y = rnd(20, H - 20), c = st.g[Math.floor(y / CS) * LG + Math.floor(x / CS)], v = (c === j.n + 1 ? 0 : 60) - Math.hypot(x - j.x, y - j.y) * .15 + rnd(0, 20); if (v > m) { m = v; j.but = { x, y }; } }
      }
      if (j.but) versDir(j, j.but.x - j.x, j.but.y - j.y); else j.i = {};
    },
    pas(st, dt) {
      st.joueurs.forEach(j => { const [ax, ay] = axe(j.i), f = Math.pow(.02, dt), p = j.bot ? 660 : 780; j.vx = (j.vx + ax * p * dt) * f; j.vy = (j.vy + ay * p * dt) * f; j.x = borne(j.x + j.vx * dt, PR, W - PR); j.y = borne(j.y + j.vy * dt, PR, H - PR); });
      chocs(st.joueurs, PR, 1.4);
      st.joueurs.forEach(j => { peindre(st, j.x, j.y, 18, j.n); const k = st.pots.findIndex(p => dist(p, j) < 26); if (k >= 0) { const p = st.pots.splice(k, 1)[0]; peindre(st, p.x, p.y, 82, j.n); st.msg = j.pseudo + " renverse un pot !"; } });
      st.proch -= dt; if (st.proch <= 0 && st.pots.length < 3) { st.proch = rnd(3, 6); st.pots.push({ x: Math.round(rnd(30, W - 30)), y: Math.round(rnd(30, H - 30)) }); }
      st.joueurs.forEach(j => { j.s = 0; }); st.g.forEach(c => { if (c) st.joueurs[c - 1].s++; });
      if (st.t >= DUREE) finir(st, meilleurs(st));
    },
    vueJ: xy, vue: (st) => ({ g: st.g.join(""), pots: st.pots, reste: Math.max(0, Math.ceil(DUREE - st.t)) }) });
})();

/* ===== Banquise (2 à 8) : la glace casse sous tes pieds ===== */
(() => {
  const CS = 40, LG = 15, HG = 10, W = LG * CS, H = HG * CS, PR = 13, BUT = 3, TENUE = .75;
  function manche(st) { st.g = Array(LG * HG).fill(0); st.repos = 0; st.debut = st.t; st.proch = 0; const n = st.joueurs.length; st.joueurs.forEach((j, i) => { const a = i / n * Math.PI * 2; j.x = W / 2 + Math.cos(a) * 230; j.y = H / 2 + Math.sin(a) * 140; j.vif = true; j.sur = -1; j.vx = j.vy = 0; }); }
  const cas = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : Math.floor(y / CS) * LG + Math.floor(x / CS);
  jeu({ id: "banquise", MIN: 2, MAX: 8, C: { CS, LG, HG, W, H, PR, BUT, TENUE }, init: manche,
    ordi(st, j) {
      if (!j.vif) return;
      const cx = Math.floor(j.x / CS), cy = Math.floor(j.y / CS); let m = -1e9, b = null;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (dx && dy) continue; const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= LG || y >= HG) continue;
        const c = st.g[y * LG + x]; if (c > TENUE * .55) continue;
        let v = -c * 8 + rnd(0, 2.5); for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const a = x + p, e = y + q; if (a >= 0 && e >= 0 && a < LG && e < HG && !st.g[e * LG + a]) v += 1 / (1 + Math.abs(p) + Math.abs(q)); }
        if (!dx && !dy) v -= 3; if (v > m) { m = v; b = [x, y]; }
      }
      if (b) { const dx = (b[0] + .5) * CS - j.x, dy = (b[1] + .5) * CS - j.y; if (Math.hypot(dx, dy) < 5) j.i = {}; else versDir(j, dx, dy); }
    },
    pas(st, dt) {
      if (st.repos > 0) { st.repos -= dt; if (st.repos <= 0) manche(st); return; }
      const V = st.joueurs.filter(j => j.vif);
      V.forEach(j => { const [ax, ay] = axe(j.i), f = Math.pow(.01, dt); j.vx = (j.vx + ax * 760 * dt) * f; j.vy = (j.vy + ay * 760 * dt) * f; j.x += j.vx * dt; j.y += j.vy * dt; });
      chocs(V, PR, 1.3);
      /* une case touchée se fissure et finit par casser, même si on en repart */
      V.forEach(j => { const c = cas(j.x, j.y); if (c >= 0 && !st.g[c]) st.g[c] = .01; });
      if (st.t - st.debut > 20) { st.proch -= dt; if (st.proch <= 0) { st.proch = .35; const c = ent(LG * HG); if (!st.g[c]) st.g[c] = .01; } }
      st.g.forEach((c, i) => { if (c > 0 && c < TENUE) st.g[i] = Math.min(TENUE, c + dt); });
      V.forEach(j => { const c = cas(j.x, j.y); if (c < 0 || st.g[c] >= TENUE) j.vif = false; });
      const r = V.filter(j => j.vif);
      if (r.length <= 1) { if (r.length) { r[0].s++; st.msg = r[0].pseudo + " reste au sec !"; if (r[0].s >= BUT) return finir(st, [r[0]]); } else st.msg = "Tout le monde à l'eau ! Manche nulle."; st.repos = 1.8; }
    },
    vueJ: (j) => ({ x: R1(j.x), y: R1(j.y), v: j.vif }), vue: (st) => ({ g: st.g.map(c => c >= TENUE ? 9 : Math.min(8, Math.ceil(c / TENUE * 8))).join("") }) });
})();

/* ===== Bataille d'étoiles (2 à 6) ===== */
(() => {
  const W = 680, H = 440, BUT = 7, PR = 13;
  const boucle = (o) => { o.x = (o.x + W) % W; o.y = (o.y + H) % H; };
  const ecart = (a, b, m) => { let d = b - a; if (d > m / 2) d -= m; if (d < -m / 2) d += m; return d; };
  const loin = (a, b) => Math.hypot(ecart(a.x, b.x, W), ecart(a.y, b.y, H));
  function naitre(st, j) { let k = 0; do { j.x = rnd(40, W - 40); j.y = rnd(40, H - 40); } while (k++ < 30 && (st.joueurs.some(o => o !== j && o.x !== undefined && loin(o, j) < 130) || st.rocs.some(r => loin(r, j) < r.r + 60))); j.vx = j.vy = 0; j.a = rnd(0, 6.28); j.cd = .4; j.inv = 1.6; j.mort = 0; }
  const roc = () => { const a = rnd(0, 6.28), v = rnd(20, 50); return { x: Math.random() < .5 ? 0 : rnd(0, W), y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.round(rnd(18, 32)) }; };
  jeu({ id: "etoiles", MIN: 2, MAX: 6, C: { W, H, BUT, PR },
    init(st) { st.tirs = []; st.rocs = Array.from({ length: 4 }, roc); st.joueurs.forEach(j => naitre(st, j)); },
    ordi(st, j) {
      if (j.mort > 0) return;
      const c = st.joueurs.filter(o => o !== j && o.mort <= 0).sort((a, b) => loin(a, j) - loin(b, j))[0], r = st.rocs.find(q => loin(q, j) < q.r + 55);
      if (r) { const a = Math.atan2(-ecart(j.y, r.y, H), -ecart(j.x, r.x, W)); return tourne(j, a, true, false); }
      if (!c) { j.i = {}; return; }
      const D = loin(j, c), t = D / 380, a = Math.atan2(ecart(j.y, c.y, H) + (c.vy - j.vy) * t, ecart(j.x, c.x, W) + (c.vx - j.vx) * t);
      tourne(j, a + rnd(-.12, .12), D > 150 && Math.hypot(j.vx, j.vy) < 150, D < 300 && c.inv <= 0 && Math.random() < .5);
    },
    pas(st, dt) {
      const tue = (j, par) => { j.mort = 1.3; if (par && par !== j) { par.s++; st.msg = par.pseudo + " a eu " + j.pseudo + " !"; if (par.s >= BUT) finir(st, [par]); } else st.msg = j.pseudo + " s'est écrasé."; };
      st.rocs.forEach(r => { r.x += r.vx * dt; r.y += r.vy * dt; boucle(r); });
      for (const j of st.joueurs) {
        if (j.mort > 0) { j.mort -= dt; if (j.mort <= 0) naitre(st, j); continue; }
        j.a += ((j.i.r ? 1 : 0) - (j.i.l ? 1 : 0)) * 3.8 * dt; j.gaz = !!j.i.u;
        if (j.i.u) { j.vx += Math.cos(j.a) * 260 * dt; j.vy += Math.sin(j.a) * 260 * dt; }
        const f = Math.pow(j.i.d ? .15 : .62, dt); j.vx *= f; j.vy *= f; j.x += j.vx * dt; j.y += j.vy * dt; boucle(j); j.cd -= dt; j.inv -= dt;
        if (j.i.f && j.cd <= 0) { j.cd = .28; j.inv = 0; st.tirs.push({ x: j.x + Math.cos(j.a) * 16, y: j.y + Math.sin(j.a) * 16, vx: Math.cos(j.a) * 380 + j.vx * .5, vy: Math.sin(j.a) * 380 + j.vy * .5, vie: .95, de: j }); }
        if (j.inv <= 0 && st.rocs.some(r => loin(r, j) < r.r + PR - 4)) tue(j, null);
      }
      for (const o of st.tirs) {
        o.vie -= dt; o.x += o.vx * dt; o.y += o.vy * dt; boucle(o);
        if (st.rocs.some(r => loin(r, o) < r.r)) o.vie = 0;
        for (const j of st.joueurs) if (o.vie > 0 && j !== o.de && j.mort <= 0 && j.inv <= 0 && loin(j, o) < PR + 2) { o.vie = 0; tue(j, o.de); }
      }
      st.tirs = st.tirs.filter(o => o.vie > 0);
    },
    vueJ: (j) => ({ x: R1(j.x), y: R1(j.y), a: Math.round(j.a * 100) / 100, v: j.mort <= 0, inv: j.inv > 0, gaz: j.gaz && j.mort <= 0 }),
    vue: (st) => ({ tirs: st.tirs.map(o => [R1(o.x), R1(o.y), Math.round(o.vx), Math.round(o.vy)]), rocs: st.rocs.map(r => [R1(r.x), R1(r.y), r.r]) }) });
  function tourne(j, a, u, f) { let d = a - j.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; j.i = { l: d < -.1, r: d > .1, u: u && Math.abs(d) < .7, f: f && Math.abs(d) < .25 }; }
})();

/* ===== Bowling et Tir à l'arc : chacun joue sur sa piste 3D, le tableau des scores est commun ===== */
function chacunSaPiste(id, TOURS, PAR_TOUR, hasard) {
  const max = 240;
  JEUX[id] = {
    id, MIN: 2, MAX: 6, C: { TOURS }, continu: false,
    creer: (joueurs, now) => ({ joueurs: joueurs.map((j, n) => ({ id: j.id, pseudo: j.pseudo, bot: !!j.bot, n, sc: [], proch: now + rnd(6000, 12000) })), fin: null, version: 0, debut: now }),
    action(st, id2, m, now) {
      const j = st.joueurs.find(p => p.id === id2);
      if (!j || j.bot || st.fin || !m || m.t !== "score" || j.sc.length >= TOURS || !Number.isInteger(m.v) || m.v < 0 || m.v > PAR_TOUR || now - (j.dernier || st.debut) < 1200) return false;
      j.dernier = now; j.sc.push(m.v); st.version++; this.verifie(st); return true;
    },
    verifie(st) {
      if (st.fin || st.joueurs.some(j => j.sc.length < TOURS)) return;
      const tot = (j) => j.sc.reduce((a, b) => a + b, 0), m = Math.max(...st.joueurs.map(tot)), g = st.joueurs.filter(j => tot(j) === m);
      st.fin = { gagnantsIds: g.map(j => j.id), g: g.map(j => j.n), txt: (g.length > 1 ? "Égalité entre " + g.map(j => j.pseudo).join(" et ") : g[0].pseudo + " gagne") + " avec " + m + " points !" }; st.version++;
    },
    tick(st, now) {
      if (st.fin) return false; const v = st.version;
      st.joueurs.forEach(j => { if (j.bot && j.sc.length < TOURS && now >= j.proch) { j.sc.push(hasard()); j.proch = now + rnd(6000, 12000); st.version++; } });
      if (now - st.debut > max * 1000) st.joueurs.forEach(j => { while (j.sc.length < TOURS) { j.sc.push(0); st.version++; } });
      this.verifie(st); return st.version !== v;
    },
    vue: (st, id2) => ({ jeu: id, moi: st.joueurs.findIndex(j => j.id === id2), j: st.joueurs.map(j => ({ p: j.pseudo, b: j.bot, sc: j.sc })), fin: st.fin, version: st.version }),
    quitte(st, id2, now) { const j = st.joueurs.find(p => p.id === id2); if (!j || j.bot) return false; j.bot = true; j.pseudo += " (ordi)"; j.proch = (now || Date.now()) + 5000; return true; }
  };
}
chacunSaPiste("bowling", 5, 15, () => Math.min(15, 4 + ent(7) + (Math.random() < .15 ? 5 : 0)));
chacunSaPiste("tir-arc", 5, 10, () => 3 + ent(8));

if (typeof module !== "undefined" && module.exports) module.exports = JEUX;
else { root.SDJ_REGLES = root.SDJ_REGLES || {}; Object.assign(root.SDJ_REGLES, JEUX); }
})(typeof window !== "undefined" ? window : globalThis);
