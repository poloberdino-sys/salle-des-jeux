/* Salle des Jeux, lot 4 : jeux de plateau contre l'ordi, à plusieurs et en ligne.
   Échecs, Dames, Morpion géant, Grand pont, Dernière case, Allumettes, Petits chevaux. */
(function () {
"use strict";
const S = window.SDJ;
if (!S || !S.lib || !S.lib.turnGame) return;
const { h, tok, rr } = S;
const { irand, shuffle, turnGame } = S.lib;
const PCOL = ["--coral", "--sun", "--teal", "--violet"];
const dans = (n, x, y) => x >= 0 && y >= 0 && x < n && y < n;

/* ===== Échecs ===== */
/* État : b = 64 lettres (majuscules : joueur 0, blancs), roq = droits de roque, ep = case de prise en passant, h = coups sans prise ni pion, vu = positions déjà vues. */
const blanc = (p) => p !== "." && p < "a";
const aMoi = (p, s) => p !== "." && blanc(p) === (s === 0);
const SAUTS = { n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], k: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] };
const RAYONS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] }; RAYONS.q = RAYONS.b.concat(RAYONS.r);
function attaquee(b, c, par) {
  const x = c % 8, y = c >> 3, est = (a, d, t) => dans(8, a, d) && aMoi(b[d * 8 + a], par) && t.includes(b[d * 8 + a].toLowerCase());
  const dy = par === 0 ? 1 : -1; if (est(x - 1, y + dy, "p") || est(x + 1, y + dy, "p")) return true;
  if (SAUTS.n.some(([a, d]) => est(x + a, y + d, "n")) || SAUTS.k.some(([a, d]) => est(x + a, y + d, "k"))) return true;
  for (const [t, L] of [["bq", RAYONS.b], ["rq", RAYONS.r]]) for (const [a, d] of L) for (let i = 1; i < 8; i++) { const u = x + a * i, v = y + d * i; if (!dans(8, u, v)) break; if (b[v * 8 + u] !== ".") { if (est(u, v, t)) return true; break; } }
  return false;
}
function bouge(p, [de, a]) {
  const b = p.b.slice(), pc = b[de], t = pc.toLowerCase(), s = blanc(pc) ? 0 : 1; let ep = -1, roq = p.roq;
  if (t === "p") { if (a === p.ep) b[a + (s ? -8 : 8)] = "."; if (Math.abs(a - de) === 16) ep = (a + de) / 2; }
  if (t === "k") { if (a - de === 2) { b[a - 1] = b[a + 1]; b[a + 1] = "."; } if (de - a === 2) { b[a + 1] = b[a - 2]; b[a - 2] = "."; } roq = roq.replace(s ? /[kq]/g : /[KQ]/g, ""); }
  [[0, "q"], [7, "k"], [56, "Q"], [63, "K"]].forEach(([c, l]) => { if (de === c || a === c) roq = roq.replace(l, ""); });
  b[a] = t === "p" && (a < 8 || a > 55) ? (s ? "q" : "Q") : pc; b[de] = ".";
  return { b, roq, ep };
}
function pseudo(p, s, prises) {
  const b = p.b, L = [];
  for (let c = 0; c < 64; c++) {
    const pc = b[c]; if (!aMoi(pc, s)) continue; const t = pc.toLowerCase(), x = c % 8, y = c >> 3;
    if (t === "p") {
      const d = s ? 1 : -1, n = c + d * 8;
      if (!prises && b[n] === ".") { L.push([c, n]); if (y === (s ? 1 : 6) && b[n + d * 8] === ".") L.push([c, n + d * 8]); } else if (prises && b[n] === "." && (n < 8 || n > 55)) L.push([c, n]);
      for (const a of [-1, 1]) if (dans(8, x + a, y + d)) { const q = n + a; if (aMoi(b[q], 1 - s) || q === p.ep) L.push([c, q]); }
    } else if (SAUTS[t]) {
      for (const [a, d] of SAUTS[t]) if (dans(8, x + a, y + d)) { const q = (y + d) * 8 + x + a; if (!aMoi(b[q], s) && (!prises || b[q] !== ".")) L.push([c, q]); }
      if (t === "k" && !prises && c === (s ? 4 : 60) && !attaquee(b, c, 1 - s)) {
        if (p.roq.includes(s ? "k" : "K") && b[c + 1] === "." && b[c + 2] === "." && !attaquee(b, c + 1, 1 - s)) L.push([c, c + 2]);
        if (p.roq.includes(s ? "q" : "Q") && b[c - 1] === "." && b[c - 2] === "." && b[c - 3] === "." && !attaquee(b, c - 1, 1 - s)) L.push([c, c - 2]);
      }
    } else for (const [a, d] of RAYONS[t]) for (let i = 1; i < 8; i++) { const u = x + a * i, v = y + d * i; if (!dans(8, u, v)) break; const q = v * 8 + u; if (aMoi(b[q], s)) break; if (!prises || b[q] !== ".") L.push([c, q]); if (b[q] !== ".") break; }
  }
  return L;
}
const enEchec = (b, s) => attaquee(b, b.indexOf(s ? "k" : "K"), 1 - s);
const legaux = (p, s) => pseudo(p, s).filter(m => !enEchec(bouge(p, m).b, s));
const VAL = { p: 100, n: 310, b: 325, r: 500, q: 920, k: 0 };
function evalue(b) {
  let v = 0, lourdes = 0; for (const p of b) if ("rqRQ".includes(p) && p !== ".") lourdes++;
  for (let c = 0; c < 64; c++) {
    const p = b[c]; if (p === ".") continue; const t = p.toLowerCase(), s = blanc(p), x = c % 8, y = s ? 7 - (c >> 3) : c >> 3, ce = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5));
    let w = VAL[t]; if (t === "p") w += y * 6 + (y > 1 ? ce * 5 : 0); else if (t === "n") w += ce * 14; else if (t === "b") w += ce * 7 + (y ? 8 : 0); else if (t === "k") w += lourdes > 3 ? (y ? -25 * y : (x > 5 || x < 3 ? 18 : 0)) : ce * 12; else if (t === "q") w += ce * 3; else if (y === 6) w += 15;
    v += s ? w : -w;
  }
  return v;
}
const ordre = (b, L) => { const n = (m) => b[m[1]] === "." ? 0 : VAL[b[m[1]].toLowerCase()] * 10 - VAL[b[m[0]].toLowerCase()] + 1; return L.map(m => [n(m), m]).sort((a, c) => c[0] - a[0]).map(e => e[1]); };
function cherche(p, s, prof, al, be, cpt) {
  cpt.n++;
  if (prof <= 0) { const e = evalue(p.b) * (s ? -1 : 1); if (e >= be || prof < -4) return e; if (e > al) al = e; }
  let vu = false;
  for (const m of ordre(p.b, pseudo(p, s, prof <= 0))) {
    const q = bouge(p, m); if (enEchec(q.b, s)) continue; vu = true;
    const v = -cherche(q, 1 - s, prof - 1, -be, -al, cpt); if (v > al) { al = v; if (al >= be) return al; }
  }
  if (!vu && prof > 0) return enEchec(p.b, s) ? -90000 - prof : 0;
  return al;
}
function ordiEchecs(st, s) {
  const p = { b: [...st.b], roq: st.roq, ep: st.ep }; let L = shuffle(legaux(p, s)), m = L[0]; const cpt = { n: 0 }, t0 = Date.now();
  for (let prof = 1; prof <= 4; prof++) {
    let al = -1e9; const R = [];
    for (const c of L) { const q = bouge(p, c); let v = -cherche(q, 1 - s, prof - 1, -1e9, -al + 1, cpt); if ((st.vu || []).filter(x => x === q.b.join("") + (1 - s)).length) v -= 60; R.push([v, c]); if (v > al) al = v; if (Date.now() - t0 > 700) break; }
    if (R.length < L.length) break; R.sort((a, b) => b[0] - a[0]); L = R.map(r => r[1]); m = L[0]; if (Date.now() - t0 > 220) break;
  }
  return m;
}
const PIECE = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
S.rules.echecs = { title: "Échecs", min: 2, max: 2, init: () => ({ b: "rnbqkbnrpppppppp" + ".".repeat(32) + "PPPPPPPPRNBQKBNR", roq: "KQkq", ep: -1, h: 0, vu: [], last: null, ech: false }),
  play(st, mv, seat) {
    if (!Array.isArray(mv)) return null; const p = { b: [...st.b], roq: st.roq, ep: st.ep }; if (!legaux(p, seat).some(m => m[0] === mv[0] && m[1] === mv[1])) return null;
    const q = bouge(p, mv), foe = 1 - seat, net = p.b[mv[0]].toLowerCase() === "p" || p.b[mv[1]] !== ".", hh = net ? 0 : st.h + 1, cle = q.b.join("") + foe, vu = (net ? [] : st.vu).concat(cle), ech = enEchec(q.b, foe);
    let winner = null; if (!legaux(q, foe).length) winner = ech ? seat : -1; else if (hh >= 100 || vu.filter(x => x === cle).length >= 3 || !/[pqr]/i.test(q.b.join("")) && q.b.filter(x => x !== ".").length <= 3) winner = -1;
    return { state: { b: q.b.join(""), roq: q.roq, ep: q.ep, h: hh, vu, last: [mv[0], mv[1]], ech }, next: foe, winner };
  },
  info: (st, nameOf) => nameOf(0) + " a les blancs, " + nameOf(1) + " les noirs." + (st.ech ? " Échec !" : ""),
  board(st, seat, canPlay, onMove, nameOf, enLigne) {
    const g = h("div", { class: "ech" }), p = { b: [...st.b], roq: st.roq, ep: st.ep }, L = canPlay && seat >= 0 ? legaux(p, seat) : [], tourne = enLigne && seat === 1, cases = []; let sel = -1;
    const maj = () => cases.forEach((el, c) => { el.classList.toggle("sel", c === sel); el.classList.toggle("but", L.some(m => m[0] === sel && m[1] === c)); });
    for (let i = 0; i < 64; i++) {
      const c = tourne ? 63 - i : i, pc = st.b[c], x = c % 8, y = c >> 3;
      const el = h("button", { type: "button", class: ((x + y) % 2 ? "n" : "b") + (st.last && st.last.includes(c) ? " last" : "") + (st.ech && pc.toLowerCase() === "k" && attaquee(p.b, c, blanc(pc) ? 1 : 0) ? " ech-roi" : ""), "aria-label": "abcdefgh"[x] + (8 - y) + (pc === "." ? "" : " " + pc) }, pc === "." ? "" : h("span", { class: blanc(pc) ? "pb" : "pn" }, PIECE[pc.toLowerCase()] + "\ufe0e"));
      el.disabled = !canPlay; el.addEventListener("click", () => { if (L.some(m => m[0] === sel && m[1] === c)) return onMove([sel, c]); sel = L.some(m => m[0] === c) && sel !== c ? c : -1; maj(); });
      cases[c] = el; g.append(el);
    }
    return g;
  } };

/* ===== Dames (10 x 10, prise maximale obligatoire) ===== */
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const camp = (p) => p === "." ? -1 : p === "b" || p === "B" ? 0 : 1;
function rafles(b, c, s) {
  const dame = b[c] === "B" || b[c] === "N", out = [], pc = b[c]; b[c] = ".";
  const va = (x, y, chemin, pris) => {
    let suite = false;
    for (const [dx, dy] of DIAG) {
      let u = x + dx, v = y + dy; if (dame) while (dans(10, u, v) && b[v * 10 + u] === ".") { u += dx; v += dy; }
      if (!dans(10, u, v)) continue; const q = v * 10 + u; if (camp(b[q]) !== 1 - s || pris.includes(q)) continue;
      let a = u + dx, d = v + dy;
      while (dans(10, a, d) && b[d * 10 + a] === ".") { suite = true; va(a, d, chemin.concat(d * 10 + a), pris.concat(q)); if (!dame) break; a += dx; d += dy; }
    }
    if (!suite && pris.length) out.push({ ch: chemin, pris });
  };
  va(c % 10, Math.floor(c / 10), [c], []); b[c] = pc; return out;
}
function coupsDames(b, s) {
  let L = []; for (let c = 0; c < 100; c++) if (camp(b[c]) === s) L.push(...rafles(b, c, s));
  if (L.length) { const m = Math.max(...L.map(x => x.pris.length)); return L.filter(x => x.pris.length === m); }
  for (let c = 0; c < 100; c++) if (camp(b[c]) === s) {
    const x = c % 10, y = Math.floor(c / 10), dame = b[c] === "B" || b[c] === "N";
    for (const [dx, dy] of DIAG) { if (!dame && dy !== (s ? 1 : -1)) continue; for (let k = 1; k < (dame ? 10 : 2); k++) { const u = x + dx * k, v = y + dy * k; if (!dans(10, u, v) || b[v * 10 + u] !== ".") break; L.push({ ch: [c, v * 10 + u], pris: [] }); } }
  }
  return L;
}
function joueDames(b, m, s) { const n = b.slice(), f = m.ch[m.ch.length - 1]; let p = n[m.ch[0]]; n[m.ch[0]] = "."; m.pris.forEach(q => { n[q] = "."; }); if (s === 0 && f < 10) p = "B"; if (s === 1 && f >= 90) p = "N"; n[f] = p; return n; }
function noteDames(b, s) { let v = 0; for (let c = 0; c < 100; c++) { const p = b[c]; if (p === ".") continue; const k = camp(p), y = Math.floor(c / 10), x = c % 10, w = p === "B" || p === "N" ? 330 : 100 + (k ? y : 9 - y) * 3 + (x > 1 && x < 8 ? 3 : 0) + ((k ? y === 0 : y === 9) ? 8 : 0); v += k === s ? w : -w; } return v; }
function chDames(b, s, prof, al, be) {
  const L = coupsDames(b, s); if (!L.length) return -50000 - prof; if (prof <= 0 && (!L[0].pris.length || prof < -6)) return noteDames(b, s);
  for (const m of L) { const v = -chDames(joueDames(b, m, s), 1 - s, prof - 1, -be, -al); if (v > al) { al = v; if (al >= be) break; } } return al;
}
S.rules.dames = { title: "Dames", min: 2, max: 2,
  init: () => ({ b: Array.from({ length: 100 }, (_, c) => { const y = Math.floor(c / 10); return (c + y) % 2 && y < 4 ? "n" : (c + y) % 2 && y > 5 ? "b" : "."; }).join(""), h: 0, last: [] }),
  play(st, mv, seat) {
    if (!Array.isArray(mv)) return null; const b = [...st.b], m = coupsDames(b, seat).find(x => x.ch.join() === mv.join()); if (!m) return null;
    const n = joueDames(b, m, seat), pion = /[bn]/.test(b[m.ch[0]]), hh = m.pris.length || pion ? 0 : st.h + 1, foe = 1 - seat;
    return { state: { b: n.join(""), h: hh, last: m.ch }, next: foe, winner: !coupsDames(n, foe).length ? seat : hh >= 50 ? -1 : null };
  },
  info: (st, nameOf) => nameOf(0) + " : " + [...st.b].filter(p => camp(p) === 0).length + " pions · " + nameOf(1) + " : " + [...st.b].filter(p => camp(p) === 1).length + " pions",
  board(st, seat, canPlay, onMove, nameOf, enLigne) {
    const g = h("div", { class: "dam" }), L = canPlay && seat >= 0 ? coupsDames([...st.b], seat) : [], tourne = enLigne && seat === 1, cases = []; let ch = [];
    const suite = () => ch.length ? L.filter(m => ch.every((c, i) => m.ch[i] === c)) : L;
    const maj = () => { const T = suite(), but = new Set(ch.length ? T.map(m => m.ch[ch.length]) : []); cases.forEach((el, c) => { el.classList.toggle("sel", ch.includes(c)); el.classList.toggle("but", but.has(c)); el.classList.toggle("ok", !ch.length && L.some(m => m.ch[0] === c)); }); };
    for (let i = 0; i < 100; i++) {
      const c = tourne ? 99 - i : i, p = st.b[c], k = camp(p), el = h("button", { type: "button", class: ((c + Math.floor(c / 10)) % 2 ? "n" : "b") + (st.last.includes(c) ? " last" : ""), "aria-label": "Case " + (c + 1) }, k < 0 ? "" : h("i", { class: "p" + (k + 1) }, p === "B" || p === "N" ? "♛\ufe0e" : ""));
      el.disabled = !canPlay;
      el.addEventListener("click", () => { let T = suite().filter(m => m.ch[ch.length] === c); if (ch.length && !T.length) { ch = []; T = L.filter(m => m.ch[0] === c); } if (!T.length) return maj(); ch.push(c); const fini = suite().find(m => m.ch.length === ch.length); if (fini) return onMove(fini.ch); maj(); });
      cases[c] = el; g.append(el);
    }
    maj(); return g;
  } };
function ordiDames(st, s) { const b = [...st.b], L = shuffle(coupsDames(b, s)); let m = L[0], al = -1e9; const nb = b.filter(p => p !== ".").length, prof = nb < 12 ? 5 : 3; if (L.length > 1) for (const c of L) { const v = -chDames(joueDames(b, c, s), 1 - s, prof, -1e9, -al); if (v > al) { al = v; m = c; } } return m.ch; }

/* ===== Morpion géant ===== */
const LG3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const gagne3 = (b, o, p) => LG3.some(([x, y, z]) => b[o + x] === p && b[o + y] === p && b[o + z] === p);
function poseG(b, g, i, p) { b[i] = p; const k = Math.floor(i / 9); if (gagne3(b, k * 9, p)) g[k] = p; else { let plein = true; for (let j = 0; j < 9; j++) if (!b[k * 9 + j]) plein = false; if (plein) g[k] = 3; } if (gagne3(g, 0, p)) return p; if (g.every(Boolean)) { const a = g.filter(x => x === 1).length, c = g.filter(x => x === 2).length; return a === c ? 3 : a > c ? 1 : 2; } return 0; }
const coupsG = (b, g, z) => { const L = []; for (let i = 0; i < 81; i++) { const k = Math.floor(i / 9); if (!b[i] && !g[k] && (z < 0 || z === k)) L.push(i); } return L; };
S.rules["morpion-geant"] = { title: "Morpion géant", min: 2, max: 2, init: () => ({ b: Array(81).fill(0), g: Array(9).fill(0), z: -1, last: -1 }),
  play(st, i, seat) { if (!coupsG(st.b, st.g, st.z).includes(i)) return null; const b = st.b.slice(), g = st.g.slice(), w = poseG(b, g, i, seat + 1), z = g[i % 9] ? -1 : i % 9; return { state: { b, g, z, last: i }, next: 1 - seat, winner: w === 0 ? null : w === 3 ? -1 : w - 1 }; },
  info: (st) => st.z < 0 ? "Joue dans la grille que tu veux." : "Il faut jouer dans la grille éclairée.",
  board(st, seat, canPlay, onMove) {
    const G = h("div", { class: "mg" });
    for (let k = 0; k < 9; k++) {
      const q = h("div", { class: "mgq" + (st.g[k] ? " g" + st.g[k] : (st.z < 0 || st.z === k) ? " ici" : "") });
      for (let j = 0; j < 9; j++) { const i = k * 9 + j, v = st.b[i], b = h("button", { type: "button", class: (v ? "p" + v : "") + (st.last === i ? " last" : ""), "aria-label": "Grille " + (k + 1) + " case " + (j + 1) }, v ? (v === 1 ? "X" : "O") : ""); b.disabled = !canPlay || !!v || !!st.g[k] || (st.z >= 0 && st.z !== k); b.addEventListener("click", () => onMove(i)); q.append(b); }
      if (st.g[k] && st.g[k] < 3) q.append(h("span", { class: "grand p" + st.g[k] }, st.g[k] === 1 ? "X" : "O")); G.append(q);
    }
    return G;
  } };
function ordiMG(st, s) {
  const L = coupsG(st.b, st.g, st.z), fin = Date.now() + 350, N = L.map(() => [0, 0]);
  for (let n = 0; Date.now() < fin && n < 20000; n++) {
    const k = n % L.length, b = st.b.slice(), g = st.g.slice(); let p = s + 1, i = L[k], w = 0;
    for (;;) { w = poseG(b, g, i, p); if (w) break; const M = coupsG(b, g, g[i % 9] ? -1 : i % 9); p = 3 - p; const v = M.find(m => { const z = Math.floor(m / 9) * 9; b[m] = p; const r = gagne3(b, z, p); b[m] = 0; return r; }); i = v !== undefined ? v : M[irand(M.length)]; }
    N[k][0] += w === s + 1 ? 1 : w === 3 ? .5 : 0; N[k][1]++;
  }
  let m = 0; N.forEach((x, k) => { if (x[0] / (x[1] || 1) > N[m][0] / (N[m][1] || 1)) m = k; }); return L[m];
}

/* ===== Grand pont : relier ses deux bords (cases hexagonales, 9 x 9) ===== */
const PN = 9, HEXV = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
/* distance (nombre de pions qui manquent) pour relier ses bords : rouge gauche-droite, jaune haut-bas */
function manque(b, s) {
  const D = Array(PN * PN).fill(99), q = [], cout = (c) => b[c] === s + 1 ? 0 : b[c] ? 99 : 1;
  for (let k = 0; k < PN; k++) { const c = s ? k : k * PN; D[c] = cout(c); if (D[c] < 99) q.push(c); }
  while (q.length) { let m = 0; for (let i = 1; i < q.length; i++) if (D[q[i]] < D[q[m]]) m = i; const c = q.splice(m, 1)[0], x = c % PN, y = Math.floor(c / PN); if ((s ? y : x) === PN - 1) return D[c]; for (const [a, d] of HEXV) if (dans(PN, x + a, y + d)) { const n = (y + d) * PN + x + a, v = D[c] + cout(n); if (v < D[n]) { D[n] = v; q.push(n); } } }
  return 99;
}
S.rules.pont = { title: "Grand pont", min: 2, max: 2, init: () => ({ b: Array(PN * PN).fill(0), last: -1 }),
  play(st, i, seat) { if (!Number.isInteger(i) || i < 0 || i >= PN * PN || st.b[i]) return null; const b = st.b.slice(); b[i] = seat + 1; return { state: { b, last: i }, next: 1 - seat, winner: manque(b, seat) === 0 ? seat : null }; },
  info: (st, nameOf) => nameOf(0) + " relie la gauche à la droite, " + nameOf(1) + " relie le haut au bas.",
  board(st, seat, canPlay, onMove) {
    const NS = "http://www.w3.org/2000/svg", el = (t, a) => { const e = document.createElementNS(NS, t); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); return e; }, R = 20, w = R * Math.sqrt(3), svg = el("svg", { viewBox: "-26 -26 " + (w * (PN + PN / 2) + 34) + " " + (R * 1.5 * PN + 36), class: "hex", role: "group" });
    const pos = (x, y) => [x * w + y * w / 2, y * R * 1.5], pts = (cx, cy, r) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 3 * k + Math.PI / 6; return (cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1); }).join(" ");
    for (let y = 0; y < PN; y++) for (let x = 0; x < PN; x++) { const [cx, cy] = pos(x, y); if (x === 0 || x === PN - 1) svg.append(el("polygon", { points: pts(cx + (x ? 6 : -6), cy, R), class: "bord1" })); }
    for (let y = 0; y < PN; y += PN - 1) for (let x = 0; x < PN; x++) { const [cx, cy] = pos(x, y); svg.append(el("polygon", { points: pts(cx, cy + (y ? 6 : -6), R), class: "bord2" })); }
    st.b.forEach((v, i) => { const [cx, cy] = pos(i % PN, Math.floor(i / PN)), p = el("polygon", { points: pts(cx, cy, R - 1), class: "c" + v + (st.last === i ? " last" : "") + (canPlay && !v ? " ok" : "") }); if (canPlay && !v) { p.setAttribute("tabindex", "0"); p.setAttribute("role", "button"); p.setAttribute("aria-label", "Case " + (i % PN + 1) + "," + (Math.floor(i / PN) + 1)); p.addEventListener("click", () => onMove(i)); p.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onMove(i); } }); } svg.append(p); });
    return svg;
  } };
/* Distance de chaque case à un bord, en comptant les « ponts » (deux cases libres côte à côte : on passera forcément par l'une) comme déjà reliés. */
const PONTS = [[1, 1, 1, 0, 0, 1], [-1, -1, -1, 0, 0, -1], [2, -1, 1, 0, 1, -1], [-2, 1, -1, 0, -1, 1], [-1, 2, 0, 1, -1, 1], [1, -2, 0, -1, 1, -1]];
function distances(b, s, bord) {
  const D = Array(PN * PN).fill(99), seaux = [[]], cout = (c) => b[c] === s + 1 ? 0 : b[c] ? 99 : 1, mets = (c, v) => { if (v < D[c]) { D[c] = v; (seaux[v] = seaux[v] || []).push(c); } };
  for (let c = 0; c < PN * PN; c++) {
    const p = s ? Math.floor(c / PN) : c % PN, r = bord ? PN - 1 - p : p; if (r === 0) mets(c, cout(c));
    if (r === 1) { const x = c % PN, y = Math.floor(c / PN), d = bord ? 1 : -1, V = s ? [[x, y + d], [x - d, y + d]] : [[x + d, y], [x + d, y - d]]; if (V.every(([a, e]) => dans(PN, a, e) && !b[e * PN + a])) mets(c, cout(c)); }
  }
  for (let v = 0; v < seaux.length; v++) for (const c of seaux[v] || []) {
    if (D[c] !== v) continue; const x = c % PN, y = Math.floor(c / PN);
    for (const [a, d] of HEXV) if (dans(PN, x + a, y + d)) { const n = c + a + d * PN; mets(n, v + cout(n)); }
    for (const [a, d, e, f, g, k] of PONTS) if (dans(PN, x + a, y + d) && !b[c + e + f * PN] && !b[c + g + k * PN]) { const n = c + a + d * PN; mets(n, v + cout(n)); }
  }
  return D;
}
function ordiPont(st, s) {
  const b = st.b.slice(), libres = shuffle(b.map((v, i) => v ? -1 : i).filter(i => i >= 0));
  if (libres.length === PN * PN) return 4 * PN + 4;
  for (const p of [s, 1 - s]) for (const i of libres) { b[i] = p + 1; const g = manque(b, p) === 0; b[i] = 0; if (g) return i; }
  /* note d'une position : longueur du chemin qui reste à chacun, et nombre de cases utiles sur ce chemin */
  const etat = (p) => { const A = distances(b, p, 0), B = distances(b, p, 1); let m = 99, n = 0; for (let c = 0; c < PN * PN; c++) { const v = A[c] + B[c] - (b[c] === p + 1 ? 0 : 1); if (v < m) { m = v; n = 1; } else if (v === m) n++; } return Math.min(m, 30) - Math.min(n, 25) * .02; };
  let m = libres[0], best = -1e9; const note = () => etat(1 - s) * 1.05 - etat(s), L = [];
  for (const i of libres) { b[i] = s + 1; const x = i % PN - 4, y = Math.floor(i / PN) - 4; L.push([note() - Math.hypot(x, y) * .01, i]); b[i] = 0; }
  L.sort((p, q) => q[0] - p[0]);
  for (const [v0, i] of L.slice(0, 9)) { b[i] = s + 1; let pire = v0; for (const k of libres) if (!b[k]) { b[k] = 2 - s; pire = Math.min(pire, note()); b[k] = 0; } b[i] = 0; const v = pire + v0 * .1; if (v > best) { best = v; m = i; } }
  return m;
}

/* ===== Dernière case : avance d'un pas, puis retire une case ===== */
const DN = 7, autour = (i) => { const L = []; for (let a = -1; a < 2; a++) for (let d = -1; d < 2; d++) if ((a || d) && dans(DN, i % DN + a, Math.floor(i / DN) + d)) L.push((Math.floor(i / DN) + d) * DN + i % DN + a); return L; };
const pasD = (st, s) => autour(st.p[s]).filter(c => !st.t[c] && !st.p.includes(c));
S.rules.derniere = { title: "Dernière case", min: 2, max: 2, init: () => ({ t: Array(DN * DN).fill(0), p: [3, 45], ph: 0, last: -1 }),
  play(st, i, seat) {
    if (st.ph === 0) { if (!pasD(st, seat).includes(i)) return null; const p = st.p.slice(); p[seat] = i; return { state: { t: st.t, p, ph: 1, last: i }, next: seat, winner: null }; }
    if (!Number.isInteger(i) || i < 0 || i >= DN * DN || st.t[i] || st.p.includes(i)) return null; const t = st.t.slice(); t[i] = 1; const n = { t, p: st.p, ph: 0, last: i }, foe = 1 - seat;
    return { state: n, next: foe, winner: !pasD(n, foe).length ? seat : null };
  },
  info: (st) => st.ph ? "Maintenant, retire une case du plateau." : "Avance ton pion d'une case.",
  board(st, seat, canPlay, onMove) {
    const g = h("div", { class: "der" }), ok = !canPlay || seat < 0 ? [] : st.ph ? st.t.map((t, i) => t || st.p.includes(i) ? -1 : i) : pasD(st, seat);
    st.t.forEach((t, i) => { const k = st.p.indexOf(i), b = h("button", { type: "button", class: (t ? "vide" : "") + (ok.includes(i) ? (st.ph ? " ret" : " ok") : ""), "aria-label": "Case " + (i % DN + 1) + "," + (Math.floor(i / DN) + 1) }, k >= 0 ? h("i", { class: "p" + (k + 1) }) : ""); b.disabled = !ok.includes(i); b.addEventListener("click", () => onMove(i)); g.append(b); });
    return g;
  } };
function ordiDer(st, s) {
  const place = (t, p, k) => { const V = new Set([p[k]]), q = [p[k]]; let v = 0; for (let n = 0, d = 1; n < 3; n++, d /= 2) { const N = []; q.splice(0).forEach(c => autour(c).forEach(x => { if (!t[x] && !p.includes(x) && !V.has(x)) { V.add(x); N.push(x); } })); v += N.length * d; q.push(...N); } return v; };
  let m = -1, best = -1e9;
  if (st.ph === 0) pasD(st, s).forEach(c => { const p = st.p.slice(); p[s] = c; const v = place(st.t, p, s) + Math.random(); if (v > best) { best = v; m = c; } });
  else st.t.forEach((t, c) => { if (t || st.p.includes(c)) return; const T = st.t.slice(); T[c] = 1; const v = place(T, st.p, s) - place(T, st.p, 1 - s) * 1.3 + (autour(st.p[1 - s]).includes(c) ? 1.5 : 0) + Math.random() * .7; if (v > best) { best = v; m = c; } });
  return m;
}

/* ===== Allumettes ===== */
S.rules.allumettes = { title: "Allumettes", min: 2, max: 2, init: () => ({ r: [1, 3, 5, 7], last: null }),
  play(st, mv, seat) { if (!Array.isArray(mv)) return null; const [k, n] = mv; if (!Number.isInteger(n) || !st.r[k] || n < 1 || n > st.r[k]) return null; const r = st.r.slice(); r[k] -= n; const f = r.every(x => !x); return { state: { r, last: [k, n] }, next: 1 - seat, winner: f ? 1 - seat : null }; },
  info: () => "Prends autant d'allumettes que tu veux, dans une seule rangée. Celui qui prend la dernière a perdu.",
  board(st, seat, canPlay, onMove) {
    const g = h("div", { class: "alu" });
    st.r.forEach((n, k) => { const L = h("div", {}), bs = []; for (let i = 0; i < n; i++) { const b = h("button", { type: "button", "aria-label": "Prendre " + (n - i) + " dans la rangée " + (k + 1) }); b.disabled = !canPlay; const vise = (on) => bs.forEach((x, j) => x.classList.toggle("vise", on && j >= i)); b.addEventListener("pointerenter", () => canPlay && vise(true)); b.addEventListener("pointerleave", () => vise(false)); b.addEventListener("click", () => onMove([k, n - i])); bs.push(b); L.append(b); } g.append(L); });
    return g;
  } };
function ordiAlu(st) {
  const C = []; st.r.forEach((n, k) => { for (let i = 1; i <= n; i++) C.push([k, i]); });
  const bon = C.filter(([k, i]) => { const r = st.r.slice(); r[k] -= i; const gros = r.filter(x => x > 1).length; return gros ? r.reduce((a, b) => a ^ b, 0) === 0 : r.filter(x => x === 1).length % 2 === 1; });
  return bon.length && Math.random() < .85 ? bon[irand(bon.length)] : C[irand(C.length)];
}

/* ===== Petits chevaux (2 à 4, deux chevaux chacun) ===== */
const QUART = [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7]];
const tourne90 = ([r, c], n) => { for (let k = 0; k < n; k++) [r, c] = [c, 14 - r]; return [r, c]; };
const PISTE = [0, 1, 2, 3].flatMap(q => QUART.map(p => tourne90(p, q)));
const coin = (seat, n) => n === 2 ? seat * 2 : seat;
const caseDe = (q, p, k) => p < 0 ? tourne90([[2, 2], [3, 3]][k], q) : p < 56 ? PISTE[(p + 14 * q) % 56] : tourne90([7, p - 55], q);
function peut(st, s, k, n) { const p = st.p[s][k], d = st.de, o = st.p[s][1 - k]; if (p === 61) return -1; const a = p < 0 ? (d === 6 || d === 1 ? 0 : -1) : p + d <= 61 ? p + d : -1; return a < 0 || (a === o && a !== 61) ? -1 : a; }
S.rules.chevaux = { title: "Petits chevaux", min: 2, max: 4, botDelay: 750, init: (n) => ({ p: Array.from({ length: n }, () => [-1, -1]), de: 0, vu: 0, qui: -1, ev: "" }),
  play(st, mv, seat, n) {
    const suite = (s, d) => ({ state: s, next: d === 6 ? seat : (seat + 1) % n, winner: s.p[seat].every(x => x === 61) ? seat : null });
    const avance = (s, k) => { const a = peut(s, seat, k, n), p = s.p.map(x => x.slice()), d = s.de; let ev = p[seat][k] < 0 ? "sort un cheval." : a === 61 ? "rentre un cheval !" : "avance."; p[seat][k] = a; if (a < 56) { const abs = (a + 14 * coin(seat, n)) % 56; p.forEach((L, o) => { if (o !== seat) L.forEach((x, j) => { if (x >= 0 && x < 56 && (x + 14 * coin(o, n)) % 56 === abs) { L[j] = -1; ev = "renvoie un cheval à l'écurie !"; } }); }); } return suite({ p, de: 0, vu: d, qui: seat, ev }, d); };
    if (mv === "de") { if (st.de) return null; const s = Object.assign({}, st, { de: 1 + irand(6) }), L = [0, 1].filter(k => peut(s, seat, k, n) >= 0); if (!L.length) return suite({ p: st.p, de: 0, vu: s.de, qui: seat, ev: "ne peut pas bouger." }, s.de); if (L.length === 1 || st.p[seat][0] === st.p[seat][1]) return avance(s, L[0]); return { state: Object.assign(s, { vu: s.de, qui: seat, ev: "choisit un cheval." }), next: seat, winner: null }; }
    if (!st.de || (mv !== 0 && mv !== 1) || peut(st, seat, mv, n) < 0) return null; return avance(st, mv);
  },
  info: (st, nameOf) => st.qui >= 0 ? nameOf(st.qui) + " fait " + st.vu + " et " + st.ev : "Il faut un 6 ou un 1 pour sortir de l'écurie.",
  board(st, seat, canPlay, onMove) {
    const n = st.p.length, g = h("div", { class: "chv" }), mettre = ([r, c], cls, kid) => { const e = h("div", { class: cls, style: "grid-area:" + (r + 1) + "/" + (c + 1) }, kid || ""); g.append(e); return e; };
    for (let q = 0; q < 4; q++) { const s = n === 2 ? (q % 2 ? -1 : q / 2) : q < n ? q : -1, col = s < 0 ? "--line" : PCOL[s], [r, c] = tourne90([1, 1], q); g.append(h("div", { class: "ecu", style: "--pc:var(" + col + ");grid-area:" + (Math.min(r, r > 7 ? 11 : 1) + 1) + "/" + ((c > 7 ? 10 : 1) + 1) + "/span 4/span 4" })); for (let k = 1; k <= 6; k++) mettre(tourne90([7, k], q), "esc", k === 6 ? "★" : String(k)).style.setProperty("--pc", "var(" + col + ")"); PISTE.slice(q * 14, q * 14 + 14).forEach((p, i) => { const e = mettre(p, "cs" + (i ? "" : " dep")); e.style.setProperty("--pc", "var(" + col + ")"); }); }
    st.p.forEach((L, s) => L.forEach((p, k) => { const ok = canPlay && seat === s && st.de && peut(st, s, k, n) >= 0, b = h("button", { type: "button", class: "chl" + (ok ? " ok" : "") + (p === 61 && k ? " bis" : ""), style: "--pc:var(" + PCOL[s] + ")", "aria-label": "Cheval " + (k + 1) }, "♞\ufe0e"); b.disabled = !ok; b.addEventListener("click", () => onMove(k)); const [r, c] = caseDe(coin(s, n), p, k); b.style.gridArea = (r + 1) + "/" + (c + 1); g.append(b); }));
    const de = h("button", { class: "btn", type: "button" }, st.de ? "Tu as fait " + st.de + " : choisis un cheval" : "🎲 Lancer le dé"); de.disabled = !canPlay || !!st.de; de.addEventListener("click", () => onMove("de"));
    return h("div", { class: "board-col", style: "display:flex;flex-direction:column;align-items:center;gap:10px;width:100%" }, g, de);
  } };
function ordiChv(st, s, n) { if (!st.de) return "de"; const v = (k) => { const a = peut(st, s, k, n); if (a < 0) return -1e9; const abs = (a + 14 * coin(s, n)) % 56, prise = a < 56 && st.p.some((L, o) => o !== s && L.some(x => x >= 0 && x < 56 && (x + 14 * coin(o, n)) % 56 === abs)); return (a === 61 ? 200 : 0) + (prise ? 150 : 0) + (st.p[s][k] < 0 ? 100 : 0) + (a >= 56 ? 50 : 0) + a; }; return v(0) >= v(1) ? 0 : 1; }

document.head.append(h("style", {}, `
.ech, .dam { display: grid; width: min(100%, 520px); border: 4px solid var(--hard); border-radius: 10px; overflow: hidden; } .ech { grid-template-columns: repeat(8, 1fr); } .dam { grid-template-columns: repeat(10, 1fr); }
.ech button, .dam button { aspect-ratio: 1; min-width: 0; border: 0; padding: 0; position: relative; display: grid; place-items: center; line-height: 1; } .ech .b, .dam .b { background: #EBDDC3; } .ech .n { background: #A9744F; } .dam .n { background: #7a5236; }
.ech button:disabled, .dam button:disabled { cursor: default; } .ech span { font-size: clamp(1.7rem, 9.4vw, 3.1rem); font-family: "Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", "Apple Symbols", sans-serif; } .ech .pb { color: #fff; -webkit-text-stroke: 1.4px #1A2240; paint-order: stroke fill; } .ech .pn { color: #1A2240; }
.ech .last, .dam .last { box-shadow: inset 0 0 0 4px color-mix(in srgb, var(--sun) 75%, transparent); } .ech .sel, .dam .sel { background: var(--sun); } .ech .ech-roi { background: var(--coral); } .ech .but::after, .dam .but::after { content: ""; position: absolute; width: 32%; height: 32%; border-radius: 50%; background: var(--teal); border: 2px solid #fff; }
.dam i { width: 78%; height: 78%; border-radius: 50%; border: 2px solid var(--hard); display: grid; place-items: center; font-style: normal; font-size: clamp(.8rem, 4vw, 1.4rem); color: #1A2240; box-shadow: inset 0 -4px 0 rgba(0,0,0,.25); } .dam .p1 { background: #F5F1E6; } .dam .p2 { background: #3b4670; color: #fff; } .dam .ok i { outline: 3px solid var(--sun); }
.mg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; width: min(100%, 520px); background: var(--board); padding: 8px; border-radius: 14px; } .mgq { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; padding: 4px; border-radius: 8px; background: var(--board-dim); } .mgq.ici { background: var(--sun); } .mgq.g1 { background: var(--coral); } .mgq.g2 { background: var(--teal); }
.mgq button { aspect-ratio: 1; min-width: 0; border: 0; border-radius: 5px; background: var(--board); color: #fff; font-family: var(--f-display); font-size: clamp(.8rem, 4vw, 1.4rem); padding: 0; line-height: 1; } .mgq .p1 { color: var(--coral); } .mgq .p2 { color: var(--teal); } .mgq button.last { outline: 2px solid #fff; } .mgq.g1 button, .mgq.g2 button { opacity: .25; } .mgq .grand { position: absolute; inset: 0; display: grid; place-items: center; font-family: var(--f-display); font-size: clamp(3.4rem, 19vw, 7rem); color: #fff; }
.hex { width: min(100%, 640px); height: auto; } .hex polygon { stroke: var(--hard); stroke-width: 1.5; } .hex .bord1 { fill: var(--coral); } .hex .bord2 { fill: var(--sun); } .hex .c0 { fill: var(--surface); } .hex .c1 { fill: var(--coral); } .hex .c2 { fill: var(--sun); } .hex .ok { cursor: pointer; } .hex .ok:hover, .hex .ok:focus-visible { fill: var(--line); } .hex .last { stroke-width: 4; }
.der { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; width: min(100%, 440px); background: #0d3a5c; padding: 10px; border-radius: 14px; } .der button { aspect-ratio: 1; min-width: 0; border: 0; border-radius: 9px; background: #eaf8ff; display: grid; place-items: center; padding: 0; } .der .vide { background: transparent; } .der .ok { box-shadow: inset 0 0 0 4px var(--teal); } .der .ret:hover, .der .ret:focus-visible { background: var(--pink); } .der i { width: 70%; height: 70%; border-radius: 50%; border: 3px solid var(--hard); } .der .p1 { background: var(--coral); } .der .p2 { background: var(--sun); }
.alu { display: flex; flex-direction: column; gap: 14px; align-items: center; background: var(--board); border-radius: 14px; padding: 20px 26px; } .alu > div { display: flex; min-height: 72px; } .alu button { width: 34px; height: 72px; border: 0; background: none; padding: 0; position: relative; } .alu button::before { content: ""; position: absolute; left: 13px; top: 12px; width: 8px; height: 60px; background: #E8C48A; border-radius: 2px; } .alu button::after { content: ""; position: absolute; left: 10px; top: 0; width: 14px; height: 18px; background: var(--coral); border-radius: 50%; } .alu .vise { transform: translateY(-7px); filter: brightness(1.35); }
.chv { display: grid; grid-template: repeat(15, 1fr) / repeat(15, 1fr); gap: 2px; width: min(100%, 540px); aspect-ratio: 1; background: #F3ECDB; border: 4px solid var(--hard); border-radius: 14px; padding: 6px; } .chv .cs { border: 1.5px solid #1A2240; border-radius: 50%; background: #fff; } .chv .dep { background: var(--pc); } .chv .esc { background: var(--pc); border: 1.5px solid #1A2240; border-radius: 4px; display: grid; place-items: center; font-size: clamp(.5rem, 2.2vw, .85rem); font-weight: 700; color: #1A2240; } .chv .ecu { background: var(--pc); border: 2px solid #1A2240; border-radius: 14px; opacity: .75; }
.chv .chl { z-index: 1; border: 2px solid #1A2240; border-radius: 50%; background: var(--pc); color: #1A2240; padding: 0; min-width: 0; min-height: 0; display: grid; place-items: center; line-height: 1; font-size: clamp(.7rem, 3.6vw, 1.35rem); } .chv .chl.ok { box-shadow: 0 0 0 4px #fff, 0 0 0 7px var(--hard); cursor: pointer; } .chv .chl.bis { transform: translate(5px, 5px); }
`));

/* ===== Vignettes et fiches ===== */
const rond = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const damier = (g, W, H, a, b, s) => { for (let x = 0; x * s < W; x++) for (let y = 0; y * s < H; y++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * s, y * s, s, s); } };
[
  { id: "echecs", title: "Échecs", players: ["solo", "deux"], color: "--violet", tags: ["Stratégie", "Ordi ou à deux"], drawArt: (g, W, H) => { damier(g, W, H, "#A9744F", "#EBDDC3", 40); g.font = "56px 'DejaVu Sans', 'Segoe UI Symbol', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; [["♚", 70, "#1A2240"], ["♛", 150, "#fff"], ["♞", 230, "#1A2240"]].forEach(([c, x, k]) => { g.lineWidth = 4; g.strokeStyle = k === "#fff" ? "#1A2240" : "#fff"; g.strokeText(c + "\ufe0e", x, 62); g.fillStyle = k; g.fillText(c + "\ufe0e", x, 62); }); },
    desc: "Le jeu des rois : coince le roi adverse. Contre un ordi qui réfléchit, à deux ou en ligne.", help: "Clique une pièce, puis une case marquée d'un point. Le roque, la prise en passant et la promotion en dame sont automatiques. Un joueur en échec doit se défendre.", bot: ordiEchecs },
  { id: "dames", title: "Dames", players: ["solo", "deux"], color: "--sun", tags: ["10 x 10", "Ordi ou à deux"], drawArt: (g, W, H) => { damier(g, W, H, "#7a5236", "#EBDDC3", 40); [[60, 20, "#3b4670"], [140, 20, "#3b4670"], [180, 60, "#3b4670"], [100, 60, "#F5F1E6"], [220, 100, "#F5F1E6"], [140, 100, "#F5F1E6"]].forEach(([x, y, c]) => { g.fillStyle = "#1A2240"; rond(g, x, y + 2, 17); g.fillStyle = c; rond(g, x, y, 15); }); },
    desc: "Les vraies dames françaises sur 100 cases, avec les rafles et les dames volantes.", help: "Prendre est obligatoire, et il faut prendre le plus de pions possible. Les pions entourés peuvent jouer. Pour une rafle, clique chaque case d'arrivée. Une dame se déplace aussi loin qu'elle veut.", bot: ordiDames },
  { id: "morpion-geant", title: "Morpion géant", players: ["solo", "deux"], color: "--coral", tags: ["9 grilles", "Ordi ou à deux"], drawArt: (g, W, H) => { for (let k = 0; k < 9; k++) { const X = 96 + (k % 3) * 37, Y = 6 + Math.floor(k / 3) * 37; g.fillStyle = tok(k === 4 ? "--sun" : k === 0 ? "--coral" : k === 5 ? "--teal" : "--board-dim"); rr(g, X, Y, 34, 34, 4); for (let j = 0; j < 9; j++) { g.fillStyle = tok("--board"); g.globalAlpha = k === 0 || k === 5 ? .2 : 1; g.fillRect(X + 3 + (j % 3) * 10, Y + 3 + Math.floor(j / 3) * 10, 8, 8); g.globalAlpha = 1; } } },
    desc: "Neuf morpions dans un morpion. Ta case décide de la grille où l'autre doit jouer.", help: "Gagne une petite grille pour poser ta marque dans la grande. La case que tu joues envoie l'adversaire dans la grille située au même endroit. Aligne trois grilles pour gagner.", bot: ordiMG },
  { id: "pont", title: "Grand pont", players: ["solo", "deux"], color: "--teal", tags: ["Hexagones", "Ordi ou à deux"], drawArt: (g) => { for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) { const cx = 40 + x * 29 + (y % 2) * 14.5, cy = 12 + y * 25; g.fillStyle = tok(["--board-dim", "--coral", "--sun"][[[0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 2, 1, 1, 0, 0, 0], [1, 1, 1, 0, 2, 1, 1, 1], [0, 0, 0, 2, 2, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0]][y][x]]); g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(cx + 15 * Math.cos(Math.PI / 3 * k + Math.PI / 6), cy + 15 * Math.sin(Math.PI / 3 * k + Math.PI / 6)); g.fill(); } },
    desc: "Construis un chemin d'un bord à l'autre avant que l'adversaire ne te coupe la route.", help: "Pose un pion par tour sur une case vide. Rouge relie la gauche et la droite, Jaune relie le haut et le bas. Il y a toujours un gagnant.", bot: ordiPont },
  { id: "derniere", title: "Dernière case", players: ["solo", "deux"], color: "--sky", tags: ["Bloque l'autre", "Ordi ou à deux"], drawArt: (g, W, H) => { g.fillStyle = "#0d3a5c"; g.fillRect(0, 0, W, H); for (let x = 0; x < 7; x++) for (let y = 0; y < 3; y++) if (![3, 8, 12, 16, 17].includes(y * 7 + x)) { g.fillStyle = "#eaf8ff"; rr(g, 14 + x * 39, 3 + y * 39, 35, 35, 6); } [["--coral", 70, 60], ["--sun", 226, 60]].forEach(([c, x, y]) => { g.fillStyle = "#1A2240"; rond(g, x, y, 14); g.fillStyle = tok(c); rond(g, x, y, 11); }); },
    desc: "Bouge d'un pas, puis fais disparaître une case. Celui qui ne peut plus bouger a perdu.", help: "À chaque tour : avance ton pion d'une case dans n'importe quel sens, puis clique une case vide pour la retirer. Enferme l'autre.", bot: ordiDer },
  { id: "allumettes", title: "Allumettes", players: ["solo", "deux"], color: "--coral", tags: ["Parties rapides", "Ordi ou à deux"], drawArt: (g) => { [3, 5, 7].forEach((n, r) => { for (let i = 0; i < n; i++) { const x = 150 + (i - (n - 1) / 2) * 26, y = 8 + r * 37; g.fillStyle = "#E8C48A"; g.fillRect(x - 2.5, y + 5, 5, 26); g.fillStyle = tok("--coral"); rond(g, x, y + 5, 5); } }); },
    desc: "Quatre rangées d'allumettes. Celui qui prend la dernière a perdu !", help: "À ton tour, clique une allumette : elle part avec toutes celles qui sont à sa droite. Tu ne peux toucher qu'à une seule rangée par tour.", bot: ordiAlu },
  { id: "chevaux", title: "Petits chevaux", players: ["solo", "deux", "groupe"], color: "--pink", tags: ["2 à 4 joueurs", "Dé"], drawArt: (g, W, H) => { g.fillStyle = "#F3ECDB"; g.fillRect(0, 0, W, H); for (let i = 0; i < 10; i++) { g.fillStyle = "#1A2240"; rond(g, 24 + i * 28, 92, 12); g.fillStyle = "#fff"; rond(g, 24 + i * 28, 92, 10); } g.font = "60px 'DejaVu Sans', 'Segoe UI Symbol', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; ["--coral", "--sun", "--teal", "--violet"].forEach((c, i) => { g.lineWidth = 5; g.strokeStyle = "#1A2240"; g.strokeText("♞\ufe0e", 54 + i * 64, 46); g.fillStyle = tok(c); g.fillText("♞\ufe0e", 54 + i * 64, 46); }); },
    desc: "Fais le tour du plateau avec tes deux chevaux, et renvoie ceux des autres à l'écurie.", help: "Un 6 ou un 1 fait sortir un cheval, et un 6 fait rejouer. Tomber sur un cheval adverse le renvoie à l'écurie. Il faut le nombre exact pour arriver sur l'étoile.", bot: ordiChv }
].forEach(g => { const bot = g.bot; delete g.bot; g.genre = "Réflexion"; g.mount = turnGame(g.id, bot); S.register(g); });
S.lib.botsLot4 = { echecs: ordiEchecs, dames: ordiDames, "morpion-geant": ordiMG, pont: ordiPont, derniere: ordiDer, allumettes: ordiAlu, chevaux: ordiChv };
S.lib.echecsLegaux = (st, s) => legaux({ b: [...st.b], roq: st.roq, ep: st.ep }, s);
})();
