/* Jeux de soirée : règles partagées entre le site (parties contre les ordis) et le serveur perso (en ligne).
   Quiz éclair, Pierre-feuille-ciseaux, Dés menteurs, Dactylo Grand Prix, Gribouille. Aucun accès à l'écran ici.
   Le serveur garde les secrets (bonne réponse, dés, mot à deviner) et n'envoie à chacun que ce qu'il a le droit de voir. */
(function (root) {
"use strict";
const JEUX = {};
const rnd = (a, b) => a + Math.random() * (b - a);
const ent = (n) => Math.floor(Math.random() * n);
const melange = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ent(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const base = (joueurs) => joueurs.map((j, n) => ({ id: j.id, pseudo: j.pseudo, bot: !!j.bot, n, s: 0 }));
const trouver = (st, id) => st.joueurs.find(j => j.id === id);
const enBot = (st, id) => { const j = trouver(st, id); if (!j || j.bot) return null; j.bot = true; j.pseudo += " (ordi)"; st.version++; return j; };
function finir(st, g, txt) {
  st.fin = { gagnantsIds: g.map(j => j.id), g: g.map(j => j.n), txt: txt || (g.length === 1 ? g[0].pseudo + " gagne !" : "Égalité entre " + g.map(j => j.pseudo).join(" et ") + " !") }; st.version++;
}
const auScore = (st, unite) => { const m = Math.max(...st.joueurs.map(j => j.s)), g = st.joueurs.filter(j => j.s === m); finir(st, g, (g.length === 1 ? g[0].pseudo + " gagne" : "Égalité entre " + g.map(j => j.pseudo).join(" et ")) + " avec " + m + " " + unite + " !"); };
const liste = (st, f) => st.joueurs.map(j => Object.assign({ p: j.pseudo, b: j.bot, s: j.s }, f ? f(j) : {}));
const moi = (st, id) => st.joueurs.findIndex(j => j.id === id);

/* ===== Quiz éclair ===== La première réponse est la bonne (elles sont mélangées au moment de jouer). */
const Q = [
["Quelle est la planète la plus proche du Soleil ?","Mercure","Vénus","Mars","La Terre"],["Quelle est la plus grande planète du système solaire ?","Jupiter","Saturne","Neptune","La Terre"],
["Combien de pattes a une araignée ?","8","6","10","12"],["Combien de pattes a un insecte ?","6","8","4","10"],
["Quel est le plus grand animal du monde ?","La baleine bleue","L'éléphant","La girafe","Le requin-baleine"],["Quel animal terrestre court le plus vite ?","Le guépard","Le lion","Le cheval","L'antilope"],
["Quelle est la capitale de l'Espagne ?","Madrid","Barcelone","Séville","Lisbonne"],["Quelle est la capitale de l'Italie ?","Rome","Milan","Venise","Naples"],
["Quelle est la capitale du Japon ?","Tokyo","Kyoto","Osaka","Pékin"],["Quelle est la capitale du Canada ?","Ottawa","Toronto","Montréal","Vancouver"],
["Quelle est la capitale de l'Australie ?","Canberra","Sydney","Melbourne","Perth"],["Quelle est la capitale de la Belgique ?","Bruxelles","Anvers","Liège","Bruges"],
["Quel est le plus grand océan ?","Le Pacifique","L'Atlantique","L'océan Indien","L'Arctique"],["Sur quel continent se trouve l'Égypte ?","Afrique","Asie","Europe","Amérique"],
["Quel fleuve traverse Paris ?","La Seine","La Loire","Le Rhône","La Garonne"],["Quel est le plus haut sommet des Alpes ?","Le mont Blanc","Le Cervin","L'Eiger","Le mont Rose"],
["Quelle est la plus haute montagne du monde ?","L'Everest","Le mont Blanc","Le K2","Le Kilimandjaro"],["Combien y a-t-il de joueurs d'une équipe de foot sur le terrain ?","11","10","12","9"],
["Combien de joueurs par équipe sur un terrain de basket ?","5","6","7","4"],["Combien d'anneaux sur le drapeau olympique ?","5","4","6","7"],
["Combien y a-t-il de secondes dans une heure ?","3 600","6 000","1 800","360"],["Combien font 7 × 8 ?","56","54","64","49"],
["Combien font 12 × 12 ?","144","124","132","148"],["Combien de côtés a un hexagone ?","6","5","7","8"],
["Combien de degrés dans un angle droit ?","90","45","180","100"],["Quel est le plus petit nombre premier ?","2","1","3","0"],
["Combien de jours dans une année bissextile ?","366","365","364","367"],["Quel gaz les plantes absorbent-elles pour la photosynthèse ?","Le dioxyde de carbone","L'oxygène","L'azote","L'hélium"],
["À quelle température l'eau bout-elle au niveau de la mer ?","100 °C","90 °C","120 °C","80 °C"],["Quel organe pompe le sang ?","Le cœur","Le foie","Les poumons","Le cerveau"],
["Combien de dents a un adulte, dents de sagesse comprises ?","32","28","30","36"],["Quel métal est liquide à température ambiante ?","Le mercure","Le fer","Le plomb","L'aluminium"],
["Quel est le symbole chimique de l'or ?","Au","Or","Ag","Go"],["De quoi l'eau est-elle faite ?","Hydrogène et oxygène","Azote et oxygène","Carbone et oxygène","Hélium et hydrogène"],
["Qui a peint la Joconde ?","Léonard de Vinci","Michel-Ange","Picasso","Van Gogh"],["Qui a écrit « Les Misérables » ?","Victor Hugo","Émile Zola","Molière","Jules Verne"],
["Qui a écrit « Le Petit Prince » ?","Antoine de Saint-Exupéry","Jules Verne","Marcel Pagnol","Jacques Prévert"],["Qui a écrit « Vingt mille lieues sous les mers » ?","Jules Verne","Victor Hugo","Alexandre Dumas","Molière"],
["En quelle année a eu lieu la prise de la Bastille ?","1789","1815","1689","1799"],["Qui a marché le premier sur la Lune ?","Neil Armstrong","Buzz Aldrin","Youri Gagarine","Thomas Pesquet"],
["En quelle année l'homme a-t-il marché sur la Lune ?","1969","1959","1979","1972"],["Quel roi était surnommé le Roi-Soleil ?","Louis XIV","Louis XVI","François Ier","Henri IV"],
["Dans quel pays se trouvent les pyramides de Gizeh ?","Égypte","Mexique","Pérou","Grèce"],["Dans quel pays se trouve le Machu Picchu ?","Pérou","Bolivie","Mexique","Chili"],
["Quel pays a la forme d'une botte ?","L'Italie","La Grèce","Le Portugal","La Croatie"],["Quelle couleur obtient-on en mélangeant du bleu et du jaune ?","Vert","Violet","Orange","Marron"],
["Quelle couleur obtient-on en mélangeant du rouge et du bleu en peinture ?","Violet","Vert","Orange","Rose"],["Combien de cordes a une guitare classique ?","6","4","5","8"],
["Combien de touches a un piano classique ?","88","76","92","64"],["Quel instrument a des touches noires et blanches ?","Le piano","Le violon","La flûte","La trompette"],
["Comment s'appelle le petit de la grenouille ?","Le têtard","L'alevin","Le caneton","La chenille"],["Comment s'appelle le petit du cerf ?","Le faon","Le marcassin","Le poulain","Le chevreau"],
["Comment s'appelle le petit du sanglier ?","Le marcassin","Le porcelet","Le faon","Le lionceau"],["Quel oiseau ne vole pas ?","L'autruche","L'aigle","Le pigeon","La mouette"],
["Où vivent les manchots empereurs ?","En Antarctique","Au pôle Nord","Au Groenland","En Alaska"],["Que mange surtout le panda géant ?","Du bambou","Du poisson","Des noix","Du miel"],
["Combien de cœurs a une pieuvre ?","3","1","2","8"],["Quel animal est un mammifère ?","Le dauphin","Le requin","Le thon","La tortue"],
["Quel animal dort la tête en bas ?","La chauve-souris","Le hibou","Le koala","Le paresseux"],["Avec quoi les abeilles font-elles le miel ?","Du nectar","De la cire","De la résine","De la sève de sapin"],
["Quel fruit donne le raisin sec ?","Le raisin","La prune","La figue","L'abricot"],["Quel fruit séché donne le pruneau ?","La prune","Le raisin","La cerise","La datte"],
["Avec quel légume fait-on les frites ?","La pomme de terre","La carotte","Le navet","Le manioc"],["De quel pays viennent les sushis ?","Du Japon","De Chine","De Corée","De Thaïlande"],
["Dans quel pays parle-t-on surtout portugais ?","Le Brésil","L'Argentine","Le Mexique","Le Chili"],["Quelle langue parle-t-on en Autriche ?","L'allemand","L'autrichien","Le hongrois","L'italien"],
["Comment dit-on « merci » en espagnol ?","Gracias","Grazie","Danke","Obrigado"],["Comment dit-on « bonjour » en italien ?","Buongiorno","Buenos días","Guten Tag","Hello"],
["Combien de lettres dans l'alphabet français ?","26","24","25","28"],["Combien de voyelles en comptant le Y ?","6","5","7","8"],
["Quel est le contraire de « ancien » ?","Récent","Vieux","Antique","Lent"],["Quel est le pluriel de « cheval » ?","Chevaux","Chevals","Chevaus","Chevales"],
["Quel est le pluriel de « bijou » ?","Bijoux","Bijous","Bijoues","Bijou"],["Quel est le féminin de « loup » ?","Louve","Loupe","Loute","Loupine"],
["Combien de zéros dans un million ?","6","5","7","9"],["Combien vaut la moitié de 250 ?","125","120","150","115"],
["Quel astre éclaire la Terre le jour ?","Le Soleil","La Lune","Vénus","Sirius"],["Quelle planète est surnommée la planète rouge ?","Mars","Jupiter","Vénus","Mercure"],
["Quelle planète est connue pour ses grands anneaux ?","Saturne","Mars","Vénus","Mercure"],["Combien de temps la Terre met-elle pour faire le tour du Soleil ?","Un an","Un mois","Un jour","Dix ans"],
["Quel sens utilise-t-on avec la langue ?","Le goût","L'odorat","Le toucher","L'ouïe"],["Où se trouve le plus petit os du corps humain ?","Dans l'oreille","Dans le nez","Dans le pied","Dans la main"],
["Quel est le plus long os du corps humain ?","Le fémur","Le tibia","L'humérus","Le radius"],["Quel est le plus petit pays du monde ?","Le Vatican","Monaco","Malte","Andorre"],
["Quel est le plus grand pays du monde ?","La Russie","Le Canada","La Chine","Les États-Unis"],["Dans quelle ville se trouve la tour Eiffel ?","Paris","Lyon","Marseille","Lille"],
["Dans quelle ville se trouve le Colisée ?","Rome","Athènes","Florence","Naples"],["Dans quelle ville se trouve la statue de la Liberté ?","New York","Washington","Boston","Chicago"],
["Combien d'États comptent les États-Unis ?","50","48","51","52"],["Combien y a-t-il d'étoiles sur le drapeau de l'Union européenne ?","12","10","15","27"],
["Quel sport se joue avec un volant ?","Le badminton","Le tennis","Le squash","Le golf"],["Combien de cases a un échiquier ?","64","100","81","49"],
["Quelle pièce se déplace en « L » aux échecs ?","Le cavalier","Le fou","La tour","La dame"],["Combien de cartes dans un jeu classique sans jokers ?","52","54","48","32"],
["Combien d'octets y a-t-il dans un kilo-octet (au sens strict) ?","1 000","100","10 000","8"],["Que veut dire le « www » d'une adresse web ?","World Wide Web","Web World Wide","World Web Wire","Wide Web World"]
];
const NQ = 10, T_Q = 14000, T_R = 4200;
JEUX.quiz = { id: "quiz", MIN: 2, MAX: 8, C: { NQ },
  creer(joueurs, now) { const st = { joueurs: base(joueurs), qs: melange(Q.slice()).slice(0, NQ), k: -1, fin: null, version: 0 }; this.suite(st, now + 1500); return st; },
  suite(st, now) {
    if (++st.k >= NQ) return auScore(st, "points");
    const q = st.qs[st.k]; st.ch = melange([1, 2, 3, 4]); st.phase = "question"; st.debut = now; st.limite = now + T_Q; st.version++;
    st.joueurs.forEach(j => { j.rep = null; j.gain = 0; j.quand = j.bot ? now + rnd(2500, 9500) : 0; });
    st.enonce = q[0];
  },
  repondre(st, j, r, now) { if (j.rep !== null) return false; j.rep = r; if (st.ch[r] === 1) j.gain = 500 + Math.round(500 * Math.max(0, Math.min(1, (st.limite - now) / T_Q))); st.version++; return true; },
  action(st, id, m, now) { const j = trouver(st, id); if (!j || j.bot || st.fin || st.phase !== "question" || !m || m.t !== "rep" || !(m.r >= 0 && m.r < 4) || !Number.isInteger(m.r)) return false; return this.repondre(st, j, m.r, now); },
  tick(st, now) {
    if (st.fin) return false; const v = st.version;
    if (st.phase === "question") {
      st.joueurs.forEach(j => { if (j.bot && j.rep === null && now >= j.quand) this.repondre(st, j, Math.random() < .55 ? st.ch.indexOf(1) : ent(4), now); });
      if (now >= st.limite || st.joueurs.every(j => j.rep !== null)) { st.phase = "reponse"; st.limite = now + T_R; st.joueurs.forEach(j => { j.s += j.gain; }); st.version++; }
    } else if (now >= st.limite) this.suite(st, now);
    st.now = now; return st.version !== v;
  },
  vue(st, id) { const q = st.qs[Math.min(st.k, NQ - 1)], m = moi(st, id), rev = st.phase === "reponse" || !!st.fin; return { jeu: "quiz", moi: m, k: Math.min(st.k, NQ - 1), n: NQ, phase: st.phase, q: q[0], ch: st.ch.map(i => q[i]), bonne: rev ? st.ch.indexOf(1) : null, rep: m >= 0 ? st.joueurs[m].rep : null, reste: Math.max(0, st.limite - (st.now || st.debut)), j: liste(st, j => ({ ok: j.rep !== null, rep: rev ? j.rep : null, gain: rev ? j.gain : 0 })), fin: st.fin, version: st.version }; },
  quitte(st, id, now) { const j = enBot(st, id); if (j) j.quand = (now || Date.now()) + 1500; return !!j; } };

/* ===== Pierre-feuille-ciseaux à plusieurs : un point par adversaire battu ===== */
const bat = (a, b) => a !== null && (b === null || (a + 2) % 3 === b); // 0 pierre, 1 feuille, 2 ciseaux
JEUX.pfc = { id: "pfc", MIN: 2, MAX: 8, C: { MANCHES: 7 },
  creer(joueurs, now) { const st = { joueurs: base(joueurs), k: 0, fin: null, version: 0 }; st.joueurs.forEach(j => { j.hist = [0, 0, 0]; }); this.manche(st, now); return st; },
  manche(st, now) { st.k++; st.phase = "choix"; st.limite = now + 9000; st.joueurs.forEach(j => { j.c = null; j.gain = 0; j.quand = j.bot ? now + rnd(700, 3000) : 0; }); st.version++; },
  action(st, id, m) { const j = trouver(st, id); if (!j || j.bot || st.fin || st.phase !== "choix" || !m || m.t !== "choix" || ![0, 1, 2].includes(m.c) || j.c !== null) return false; j.c = m.c; st.version++; return true; },
  tick(st, now) {
    if (st.fin) return false; const v = st.version; st.now = now;
    if (st.phase === "choix") {
      st.joueurs.forEach(j => { if (j.bot && j.c === null && now >= j.quand) { const h = [0, 1, 2].map(c => st.joueurs.reduce((a, o) => a + (o === j ? 0 : o.hist[c]), 0)); j.c = Math.random() < .4 ? (h.indexOf(Math.max(...h)) + 1) % 3 : ent(3); st.version++; } });
      if (now >= st.limite || st.joueurs.every(j => j.c !== null)) { st.joueurs.forEach(j => { j.gain = st.joueurs.filter(o => o !== j && bat(j.c, o.c)).length; j.s += j.gain; }); st.joueurs.forEach(j => { if (j.c !== null) j.hist[j.c]++; }); st.phase = "resultat"; st.limite = now + 3600; st.version++; }
    } else if (now >= st.limite) { if (st.k >= 7) auScore(st, "points"); else this.manche(st, now); }
    return st.version !== v;
  },
  vue(st, id) { const m = moi(st, id), rev = st.phase !== "choix"; return { jeu: "pfc", moi: m, k: st.k, n: 7, phase: st.phase, reste: Math.max(0, st.limite - (st.now || st.limite - 9000)), c: m >= 0 ? st.joueurs[m].c : null, j: liste(st, j => ({ ok: j.c !== null, c: rev ? j.c : null, gain: j.gain })), fin: st.fin, version: st.version }; },
  quitte(st, id) { return !!enBot(st, id); } };

/* ===== Dés menteurs : on enchérit sur tous les dés cachés, les 1 sont des jokers ===== */
JEUX.menteurs = { id: "menteurs", MIN: 2, MAX: 6, C: { DES: 5 },
  creer(joueurs, now) { const st = { joueurs: base(joueurs), fin: null, version: 0, tour: ent(joueurs.length), journal: [] }; st.joueurs.forEach(j => { j.s = 5; }); this.manche(st, now); return st; },
  manche(st, now) { st.phase = "enchere"; st.mise = null; st.revele = null; st.joueurs.forEach(j => { j.des = Array.from({ length: j.s }, () => 1 + ent(6)).sort(); }); this.auTour(st, now); },
  auTour(st, now) { st.limite = now + 45000; st.quand = now + rnd(1200, 2600); st.version++; },
  note(st, t) { st.journal.push(t); if (st.journal.length > 5) st.journal.shift(); },
  total: (st) => st.joueurs.reduce((a, j) => a + j.s, 0),
  valide(st, q, f) { return Number.isInteger(q) && Number.isInteger(f) && f >= 2 && f <= 6 && q >= 1 && q <= this.total(st) && (!st.mise || q > st.mise.q || (q === st.mise.q && f > st.mise.f)); },
  suivant(st, i) { do { i = (i + 1) % st.joueurs.length; } while (!st.joueurs[i].s); return i; },
  miser(st, i, q, f, now) { if (!this.valide(st, q, f)) return false; st.mise = { q, f, de: i }; this.note(st, st.joueurs[i].pseudo + " annonce " + q + " × " + f + "."); st.tour = this.suivant(st, i); this.auTour(st, now); return true; },
  douter(st, i, now) {
    if (!st.mise) return false;
    const { q, f, de } = st.mise, n = st.joueurs.reduce((a, j) => a + j.des.filter(d => d === f || d === 1).length, 0), perd = n >= q ? i : de, P = st.joueurs[perd];
    st.revele = { q, f, n, de, par: i, perd }; P.s--; st.phase = "revele"; st.limite = now + 7000;
    this.note(st, st.joueurs[i].pseudo + " dit « Menteur ! ». Il y avait " + n + " × " + f + " : " + P.pseudo + " perd un dé" + (P.s ? "." : " et sort du jeu.")); st.tour = P.s ? perd : this.suivant(st, perd); st.version++; return true;
  },
  action(st, id, m, now) { const i = moi(st, id); if (i < 0 || st.joueurs[i].bot || st.fin || !m || st.phase !== "enchere" || st.tour !== i) return false; if (m.t === "mise") return this.miser(st, i, m.q, m.f, now); if (m.t === "menteur") return this.douter(st, i, now); return false; },
  ordi(st, i, now) {
    const j = st.joueurs[i], N = this.total(st), autres = N - j.s, compte = (f) => j.des.filter(d => d === f || d === 1).length, attendu = (f) => compte(f) + autres / 3;
    if (st.mise) { const { q, f } = st.mise, ecart = q - attendu(f); if (ecart > .9 + Math.random() * .9 || q >= N) return this.douter(st, i, now); }
    const L = []; for (let f = 2; f <= 6; f++) for (let q = 1; q <= N; q++) if (this.valide(st, q, f)) { L.push({ q, f, v: -Math.abs(attendu(f) - .5 - q) - (q > attendu(f) + .8 ? 3 : 0) + Math.random() * .8 }); }
    L.sort((a, b) => b.v - a.v);
    if (!L.length || (st.mise && L[0].v < -2.6)) return this.douter(st, i, now) || (L.length && this.miser(st, i, L[0].q, L[0].f, now));
    return this.miser(st, i, L[0].q, L[0].f, now);
  },
  tick(st, now) {
    if (st.fin) return false; const v = st.version; st.now = now;
    if (st.phase === "revele") { if (now >= st.limite) { const V = st.joueurs.filter(j => j.s > 0); if (V.length === 1) finir(st, V); else this.manche(st, now); } }
    else if ((st.joueurs[st.tour].bot && now >= st.quand) || now >= st.limite) this.ordi(st, st.tour, now);
    return st.version !== v;
  },
  vue(st, id) { const m = moi(st, id), rev = st.phase === "revele"; return { jeu: "menteurs", moi: m, tour: st.tour, phase: st.phase, mise: st.mise, revele: st.revele, total: this.total(st), journal: st.journal.slice(), j: liste(st, j => ({ des: rev || j.n === m || st.fin ? j.des : null })), fin: st.fin, version: st.version }; },
  quitte(st, id, now) { const j = enBot(st, id); if (j) st.quand = (now || Date.now()) + 1500; return !!j; } };

/* ===== Dactylo Grand Prix ===== */
const TEXTES = [
"Le renard roux traverse la forêt sans faire de bruit, puis il saute par-dessus le ruisseau et disparaît dans les fougères.",
"Au fond de l'océan, une pieuvre collectionne les cuillères perdues par les bateaux et les range par ordre de taille.",
"Ce matin, le boulanger a inventé un croissant si léger qu'il s'est envolé par la fenêtre avant le petit déjeuner.",
"La fusée décolle dans dix secondes. Tout le monde retient son souffle, sauf le chat du capitaine qui dort déjà.",
"Quand la pluie tombe sur le toit de la cabane, on dirait mille petits tambours qui jouent un concert secret.",
"Mon grand-père raconte qu'un jour il a gagné une course contre un escargot, mais que l'arrivée était très serrée.",
"Dans la salle des jeux, chaque machine a son caractère : certaines clignotent, d'autres boudent quand on perd.",
"Le dragon n'aimait pas la bagarre. Il préférait griller des marshmallows et lire des romans au coin de son propre feu.",
"Une girafe est entrée dans l'ascenseur et a demandé le dernier étage, parce qu'elle avait déjà la tête au troisième.",
"Les pirates cherchaient un trésor, mais ils ont trouvé mieux : une île pleine de mangues et un hamac pour chacun."
];
JEUX.dactylo = { id: "dactylo", MIN: 2, MAX: 6, C: {},
  creer(joueurs, now) { const st = { joueurs: base(joueurs), txt: TEXTES[ent(TEXTES.length)], depart: now + 4000, limite: now + 4000 + 120000, fin: null, version: 0, rang: 0, envoi: 0 }; st.joueurs.forEach(j => { j.av = 0; j.place = 0; j.vit = rnd(2.6, 5.4); }); return st; },
  arrive(st, j, now) { j.av = st.txt.length; j.place = ++st.rang; j.tps = now - st.depart; j.s = Math.round(st.txt.length / 5 / (j.tps / 60000)); st.version++; if (st.rang === 1) st.limite = Math.min(st.limite, now + 30000); },
  action(st, id, m, now) {
    const j = trouver(st, id); if (!j || j.bot || st.fin || !m || m.t !== "av" || j.place || now < st.depart || !Number.isInteger(m.n)) return false;
    const max = Math.ceil((now - st.depart) / 1000 * 18) + 4; j.av = Math.max(j.av, Math.min(m.n, st.txt.length, max));
    if (j.av >= st.txt.length) this.arrive(st, j, now); st.bouge = true; return false;
  },
  tick(st, now) {
    if (st.fin) return false; const v = st.version; st.now = now;
    if (now < st.depart) return now - st.envoi > 500 ? (st.envoi = now, true) : false;
    st.joueurs.forEach(j => { if (j.bot && !j.place) { j.av = Math.min(st.txt.length, (now - st.depart) / 1000 * j.vit + Math.sin(now / 900 + j.n) * 1.5); if (j.av < 0) j.av = 0; if (j.av >= st.txt.length) this.arrive(st, j, now); } });
    if (st.joueurs.every(j => j.place) || now >= st.limite || (st.rang && st.joueurs.every(j => j.place || j.bot))) { const g = st.joueurs.filter(j => j.place === 1); finir(st, g, g.length ? g[0].pseudo + " gagne la course à " + g[0].s + " mots par minute !" : "Personne n'a fini à temps."); }
    if (st.version !== v || now - st.envoi > 200) { st.envoi = now; return true; } return false;
  },
  vue(st, id) { return { jeu: "dactylo", moi: moi(st, id), txt: st.txt, avant: Math.max(0, st.depart - (st.now || st.depart - 4000)), j: liste(st, j => ({ av: Math.floor(j.av), place: j.place })), fin: st.fin, version: st.version + ":" + st.envoi }; },
  quitte(st, id) { return !!enBot(st, id); } };

/* ===== Gribouille : un dessine, les autres devinent (sans ordis) ===== */
const MOTS = "chat,chien,maison,soleil,arbre,voiture,bateau,avion,poisson,oiseau,fleur,pizza,banane,pomme,glace,gâteau,fromage,carotte,éléphant,girafe,lion,serpent,tortue,papillon,araignée,escargot,lapin,cochon,vache,cheval,dragon,fantôme,sorcière,pirate,robot,fusée,lune,étoile,planète,nuage,pluie,éclair,arc-en-ciel,montagne,volcan,île,plage,château,pont,tour,église,école,train,vélo,camion,tracteur,hélicoptère,parapluie,chapeau,lunettes,chaussure,chaussette,pantalon,robe,couronne,clé,cadenas,porte,fenêtre,lit,chaise,table,lampe,bougie,horloge,téléphone,ordinateur,télévision,livre,crayon,ciseaux,marteau,échelle,ballon,raquette,guitare,piano,tambour,trompette,bonhomme de neige,sapin,cadeau,cerf-volant,trésor,carte,épée,bouclier,arc,cible,oeil,nez,bouche,oreille,main,pied,dent,moustache,barbe,bébé,roi,princesse,pompier,cuisinier,cactus,champignon,ananas,cerise,fraise,citron,oeuf,hamburger,sandwich,pieuvre,baleine,requin,crabe,pingouin,hibou,canard,souris,grenouille,abeille,fourmi,dinosaure".split(",");
const simple = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, " ").trim().replace(/^(un|une|le|la|les|des|l) /, "");
const T_CHOIX = 15000, T_DESSIN = 80000, T_FIN = 5500;
JEUX.gribouille = { id: "gribouille", MIN: 2, MAX: 8, SANS_ORDIS: true, PRIVE: true, C: { T_DESSIN }, texteDe: (m) => m && m.t === "essai" ? String(m.txt || "") : "",
  creer(joueurs, now) { const st = { joueurs: base(joueurs), fin: null, version: 0, no: 0, k: -1, tours: joueurs.length * (joueurs.length < 4 ? 2 : 1), essais: [], vus: {} }; st.dispo = melange(MOTS.slice()); this.suite(st, now); return st; },
  presents: (st) => st.joueurs.filter(j => !j.parti),
  suite(st, now) {
    do { st.k++; } while (st.k < st.tours && st.joueurs[st.k % st.joueurs.length].parti);
    if (st.k >= st.tours || this.presents(st).length < 2) return auScore(st, "points");
    st.dess = st.k % st.joueurs.length; st.phase = "choix"; st.limite = now + T_CHOIX; st.choix = st.dispo.splice(0, 3); if (st.dispo.length < 3) st.dispo = melange(MOTS.slice());
    st.mot = null; st.traits = []; st.no++; st.essais = []; st.joueurs.forEach(j => { j.trouve = false; j.gain = 0; }); st.version++;
  },
  prendre(st, k, now) { st.mot = st.choix[k]; st.phase = "dessin"; st.debut = now; st.limite = now + T_DESSIN; st.version++; },
  clore(st, now) { st.phase = "fin"; st.limite = now + T_FIN; st.joueurs.forEach(j => { j.s += j.gain; }); st.version++; },
  action(st, id, m, now) {
    const j = trouver(st, id); if (!j || st.fin || !m) return false; const d = j.n === st.dess;
    if (m.t === "mot" && d && st.phase === "choix" && [0, 1, 2].includes(m.k)) { this.prendre(st, m.k, now); return true; }
    if (st.phase !== "dessin") return false;
    if (d && m.t === "trait" && Array.isArray(m.p) && m.p.length >= 2 && m.p.length <= 400 && st.traits.length < 4000 && m.p.every(v => Number.isFinite(v))) { st.traits.push([(m.c | 0) & 15, Math.max(1, Math.min(40, m.e | 0)), ...m.p.map(v => Math.max(-20, Math.min(720, Math.round(v))))]); return true; }
    if (d && m.t === "effacer") { st.traits = []; st.no++; st.version++; return true; }
    if (!d && m.t === "essai" && !j.trouve) {
      const t = String(m.txt || "").trim().slice(0, 40); if (!t) return false;
      if (simple(t) === simple(st.mot)) {
        j.trouve = true; j.gain = 100 + Math.round(200 * (st.limite - now) / T_DESSIN); st.joueurs[st.dess].gain += 60; st.essais.push([j.n, null]);
        if (this.presents(st).every(o => o.trouve || o.n === st.dess)) this.clore(st, now);
      } else st.essais.push([j.n, t]);
      if (st.essais.length > 30) st.essais.shift(); st.version++; return true;
    }
    return false;
  },
  tick(st, now) {
    st.now = now; if (st.fin) return false; const v = st.version;
    if (st.phase === "choix" && now >= st.limite) this.prendre(st, 0, now); else if (st.phase === "dessin" && now >= st.limite) this.clore(st, now); else if (st.phase === "fin" && now >= st.limite) this.suite(st, now);
    if (st.phase === "dessin") { const p = this.indices(st, now); if (p !== st.ind) { st.ind = p; st.version++; } }
    return st.version !== v;
  },
  indices: (st, now) => { const n = Math.floor((now - st.debut) / T_DESSIN * 4) - 1, L = st.mot.length; return Math.max(0, Math.min(n, Math.floor(L / 3))); },
  masque(st) { const L = [...st.mot], vus = new Set(); for (let k = 0; k < (st.ind || 0); k++) vus.add((k * 2 + 1) % L.length); return L.map((c, i) => c === " " || c === "-" ? c : vus.has(i) ? c : "_").join(""); },
  /* Seuls les traits que ce joueur n'a pas encore reçus sont envoyés : chaque vue est envoyée une fois, dans l'ordre. */
  vue(st, id) {
    const m = moi(st, id), d = m === st.dess, u = st.vus[id] && st.vus[id].no === st.no ? st.vus[id] : { no: st.no, n: 0 }, traits = (st.traits || []).slice(u.n); u.n += traits.length; st.vus[id] = u;
    return { jeu: "gribouille", moi: m, dess: st.dess, phase: st.phase, no: st.no, traits, k: Math.min(st.k + 1, st.tours), n: st.tours, choix: d && st.phase === "choix" ? st.choix : null, reste: Math.max(0, st.limite - (st.now || 0)),
      mot: st.mot ? (d || st.phase === "fin" || st.fin || (m >= 0 && st.joueurs[m].trouve) ? st.mot : this.masque(st)) : null, essais: st.essais.map(([n, t]) => [n, t]), j: liste(st, j => ({ trouve: j.trouve, parti: !!j.parti, gain: j.gain })), fin: st.fin, version: st.version };
  },
  quitte(st, id, now) {
    const j = trouver(st, id); if (!j || j.parti) return false; now = now || Date.now(); j.parti = true; j.pseudo += " (parti)"; st.version++;
    if (st.fin) return true;
    if (this.presents(st).length < 2) auScore(st, "points"); else if (st.dess === j.n && st.phase !== "fin") this.suite(st, now); else if (st.phase === "dessin" && this.presents(st).every(o => o.trouve || o.n === st.dess)) this.clore(st, now);
    return true;
  } };

if (typeof module !== "undefined" && module.exports) module.exports = JEUX;
else { root.SDJ_REGLES = root.SDJ_REGLES || {}; Object.assign(root.SDJ_REGLES, JEUX); }
})(typeof window !== "undefined" ? window : globalThis);
