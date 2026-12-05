# Serveur perso de la Salle des Jeux

Ce serveur fait tourner les parties en ligne de **Volte-Face** et **Traîtres des Abysses** :
salles avec code, ordis pour compléter, relais du vocal (WebRTC), historique et classement dans SQLite.
Il peut aussi servir le site entier. Il n'y a **rien à installer** à part Node.js.

## 1. Lancer le serveur sur ta machine

1. Installe Node.js 22.13 ou plus récent (https://nodejs.org, version « LTS »).
2. Récupère le dépôt (bouton « Code > Download ZIP » sur GitHub, ou `git clone`).
3. Dans un terminal, va dans le dossier `serveur` puis lance :

```
node serveur.js
```

Tu dois voir « serveur prêt sur http://localhost:8787 ». Ouvre http://localhost:8787 : c'est le site, servi par ta machine.
Les données sont rangées dans `serveur/donnees.sqlite` (fais-en une copie de temps en temps).

Réglages possibles (variables d'environnement) :
- `PORT` : le port (8787 par défaut).
- `ORIGINES` : les sites autorisés à se connecter, séparés par des virgules (par défaut `https://poloberdino-sys.github.io`).

## 2. L'ouvrir sur Internet avec Cloudflare Tunnel

Il te faut un nom de domaine géré par Cloudflare.

1. Tableau de bord Cloudflare > **Zero Trust** > **Networks** > **Tunnels** > **Create a tunnel** (type Cloudflared).
2. Donne-lui un nom (par exemple `salle-des-jeux`) et suis les instructions pour installer `cloudflared` sur ta machine (Cloudflare donne la commande avec ton jeton, par exemple `cloudflared service install <jeton>`).
3. Ajoute un **Public hostname** : sous-domaine `jeux`, ton domaine, service `HTTP` et URL `localhost:8787`.
4. Vérifie : https://jeux.ton-domaine.fr/sante doit afficher `{"ok":true,...}`.

Les WebSockets passent par le tunnel sans réglage en plus.

## 3. Brancher le site sur ton serveur

Dans `config.js` (à la racine du dépôt), mets l'adresse du serveur :

```
serveur: "wss://jeux.ton-domaine.fr/ws"
```

Puis pousse la modification sur GitHub. Si tu ouvres le site directement depuis ton serveur (https://jeux.ton-domaine.fr), il trouve le serveur tout seul.

## Bon à savoir

- **Comptes** : pour l'instant, les comptes restent ceux du site (Supabase). Le serveur reconnaît un joueur connecté et prend son vrai pseudo. Les autres jouent en « invité ». Seules les parties des joueurs connectés comptent dans le classement (`/classement?jeu=volte-face`).
- **Vocal** : il passe directement entre les navigateurs. Le serveur ne fait que présenter les joueurs entre eux et ne voit pas le son. Sur certains réseaux très fermés (écoles, entreprises), le vocal peut ne pas passer : il faudrait alors un relais TURN (Cloudflare en propose un), à mettre dans `config.js` sous `iceServers`.
- **Triche** : les rôles, les éliminations, les votes et les mains de cartes sont décidés par le serveur, et chaque joueur ne reçoit que ce qu'il a le droit de voir.
- Si ta machine est éteinte, les parties en ligne de ces deux jeux ne marchent plus ; le reste du site continue.
