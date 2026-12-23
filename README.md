# Salle des Jeux

Site de jeux originaux, solo, à plusieurs sur le même écran, et en ligne avec comptes.

## Fichiers
- `src/jeux.html` : le cœur du site et les premiers jeux (source). `index.html` est fabriqué par `build.sh`, ne pas le modifier à la main.
- `games/` : les autres jeux. Les fichiers `*-regles.js` sont partagés entre le site (parties contre les ordis) et le serveur.
- `online.js` : comptes, amis, discussion, parties en ligne au tour par tour (parle au serveur perso).
- `config.js` : adresse du serveur perso.
- `serveur/` : le serveur perso (Node, sans dépendance) : comptes, amis, discussion, parties en ligne, vocal. Voir `serveur/README.md`.
- `supabase/` : ancienne base, gardée seulement pour l'export des comptes (`export-vers-serveur.sql`).
- `build.sh` : refabrique `index.html` après une modification de `src/jeux.html`.

## Mise en ligne
1. Lance le serveur sur ta machine et ouvre-le avec un tunnel Cloudflare (voir `serveur/README.md`).
2. Mets son adresse dans `config.js` (`serveur: "wss://jeux.ton-domaine.fr/ws"`).
3. GitHub > Settings > Pages : source « Deploy from a branch », branche `main`, dossier `/ (root)`. Ou ouvre directement le site depuis ton serveur.

## Limites connues
- Pour les jeux au tour par tour d'avant, les coups sont vérifiés par le navigateur des joueurs : un tricheur motivé pourrait fausser une partie. Les scores, eux, ne sont comptés que par le serveur. Tous les jeux à salon (action, soirée, Volte-Face, Traîtres des Abysses) sont arbitrés par le serveur.
- Pas d'e-mail : un mot de passe oublié ne peut pas être récupéré par le joueur.
