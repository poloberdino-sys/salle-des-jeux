# Salle des Jeux

Site de jeux originaux, solo, à deux sur le même écran, et en ligne avec comptes.

## Fichiers
- `src/jeux.html` : tous les jeux (source). `index.html` est fabriqué par `build.sh`, ne pas le modifier à la main.
- `online.js` : comptes, salon, parties en ligne (Morpion, Quatre alignés, Pipopipette).
- `config.js` : adresse et clé publique du projet Supabase.
- `supabase/schema.sql` : tables, règles d'accès et comptage des victoires.
- `build.sh` : refabrique `index.html` après une modification de `src/jeux.html`.
- `serveur/` : serveur perso (Node, sans dépendance) pour Volte-Face et Traîtres des Abysses en ligne, avec le vocal. Voir `serveur/README.md`.
- `games/*-regles.js` : règles partagées entre le site (parties contre les ordis) et le serveur.

## Mise en ligne
1. Supabase : créer un projet, coller `supabase/schema.sql` dans SQL Editor et lancer.
2. Supabase > Authentication > Sign In / Providers > Email : désactiver « Confirm email ».
3. Remplir `config.js` avec Project URL et la clé anon public (jamais la clé service_role).
4. GitHub > Settings > Pages : source « Deploy from a branch », branche `main`, dossier `/ (root)`.

## Limites connues (v1)
- Les coups sont vérifiés par le navigateur des joueurs, pas par le serveur : un tricheur motivé pourrait fausser une partie. Les scores, eux, ne sont modifiables que par le serveur.
- Pas d'e-mail : un mot de passe oublié ne peut pas être récupéré par le joueur.
