-- Salle des Jeux : exporter les comptes (et les amis, messages...) pour ton serveur perso.
-- 1. Supabase > SQL Editor > New query : colle cette requête, puis "Run".
-- 2. Le résultat est une seule case "export". Clique sur "Export" > "Download CSV"
--    (ou copie la case dans un fichier texte nommé export.json).
-- 3. Sur ta machine, dans le dossier serveur : node importer.js chemin/vers/le/fichier
-- Les mots de passe restent chiffrés : personne ne peut les lire, mais chacun pourra se reconnecter avec le sien.
-- Cette requête ne modifie rien dans Supabase.

select json_build_object(
  'comptes', (select coalesce(json_agg(json_build_object(
      'id', p.id, 'pseudo', p.pseudo, 'mdp', u.encrypted_password,
      'wins', p.wins, 'losses', p.losses, 'draws', p.draws, 'created_at', p.created_at)), '[]'::json)
    from public.profiles p join auth.users u on u.id = p.id),
  'amis', (select coalesce(json_agg(a), '[]'::json) from public.amis a),
  'blocages', (select coalesce(json_agg(b), '[]'::json) from public.blocages b),
  'messages', (select coalesce(json_agg(m order by m.id), '[]'::json) from public.messages m),
  'signalements', (select coalesce(json_agg(s), '[]'::json) from public.signalements s)
) as export;

-- Si Supabase répond « relation "public.amis" does not exist » (tu n'avais pas lancé la mise à jour des amis),
-- lance plutôt celle-ci, qui n'exporte que les comptes :
--
-- select json_build_object('comptes', (select coalesce(json_agg(json_build_object(
--     'id', p.id, 'pseudo', p.pseudo, 'mdp', u.encrypted_password,
--     'wins', p.wins, 'losses', p.losses, 'draws', p.draws, 'created_at', p.created_at)), '[]'::json)
--   from public.profiles p join auth.users u on u.id = p.id)) as export;
