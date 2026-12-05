/* Réglages du jeu en ligne. Remplis url et anonKey avec les valeurs de ton projet Supabase
   (Project Settings > API). La clé "anon public" est faite pour être publique.
   Ne mets JAMAIS la clé service_role ici. */
window.SDJ_CONFIG = {
  url: "https://jjsiypefztpezouudjuw.supabase.co",
  anonKey: "sb_publishable_a6-fm_a6g4jKWwx3UhubbA_4AOSgLY8",
  // Les comptes n'utilisent pas d'e-mail : le pseudo est transformé en adresse interne sur ce domaine.
  emailDomain: "joueurs.poloberdino-sys.github.io",
  // Adresse du serveur perso (Volte-Face et Traîtres des Abysses en ligne), par exemple "wss://jeux.ton-domaine.fr/ws".
  // Vide = pas de serveur : ces deux jeux se jouent alors seulement contre les ordis.
  serveur: ""
};
