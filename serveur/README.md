# Serveur perso de la Salle des Jeux

Ce serveur remplace Supabase : il garde les **comptes**, les **amis**, la **discussion** et les **parties en ligne**
(tous les jeux en ligne : au tour par tour avec un compte, et en salon avec vocal et ordis pour les jeux d'action, de soirée, **Volte-Face** et **Traîtres des Abysses**). Tout est rangé dans un fichier SQLite.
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

## 4. Reprendre les comptes de Supabase (une seule fois)

1. Supabase > **SQL Editor** > New query : colle le contenu de `supabase/export-vers-serveur.sql`, puis **Run**.
2. Télécharge le résultat (**Export** > **Download CSV**) et mets le fichier dans le dossier `serveur`.
3. Arrête le serveur, puis lance : `node importer.js nom-du-fichier.csv`
4. Relance le serveur. Chacun se reconnecte avec **son pseudo et son mot de passe habituels** (ils sont vérifiés puis rangés autrement à la première connexion). Les amis, blocages, messages, victoires et défaites sont repris.

On peut relancer l'import sans risque. Une fois que tout marche, tu peux supprimer le projet Supabase.

## Bon à savoir

- **Sauvegarde** : tout est dans `serveur/donnees.sqlite`. Copie ce fichier de temps en temps (serveur arrêté, ou avec ses fichiers `-wal` et `-shm`).
- **Connexions** : un joueur reste connecté 60 jours sur son appareil. Les mots de passe sont rangés chiffrés (scrypt), jamais en clair.
- **Signalements** : table `signalements_comptes` (joueurs et messages) et `signalements` dans `donnees.sqlite`. Tu peux l'ouvrir avec « DB Browser for SQLite ».
- **Vocal** : il passe directement entre les navigateurs. Le serveur ne fait que présenter les joueurs entre eux et ne voit pas le son. Sur certains réseaux très fermés (écoles, entreprises), le vocal peut ne pas passer : il faudrait alors un relais TURN (Cloudflare en propose un), à mettre dans `config.js` sous `iceServers`.
- **Triche** : pour Volte-Face et Traîtres des Abysses, les rôles, les éliminations, les votes et les mains de cartes sont décidés par le serveur, et chaque joueur ne reçoit que ce qu'il a le droit de voir.
- **Si ta machine est éteinte**, les comptes et le jeu en ligne ne marchent plus. Les jeux solo et à plusieurs sur le même écran continuent sur GitHub Pages.
