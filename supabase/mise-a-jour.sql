-- Salle des Jeux : mise à jour complète (parties en ligne + amis et discussion).
-- À coller dans Supabase > SQL Editor > New query, puis "Run". On peut la relancer sans risque.
-- Ne supprime rien.


create table if not exists public.parties (
  id text primary key check (id ~ '^[A-Z0-9]{5}$'),
  game text not null check (game ~ '^[a-z0-9-]{2,30}$'),
  host uuid not null references public.profiles(id) on delete cascade,
  players uuid[] not null,
  max_players int not null check (max_players between 2 and 4),
  public boolean not null default false,
  state jsonb not null,
  turn int not null default 0 check (turn between 0 and 3),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'done')),
  winner int check (winner between -1 and 3),
  version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(players) between 1 and max_players)
);
create index if not exists parties_open on public.parties (game, status, public, created_at);

-- Garde-fous : on ne peut que s'ajouter soi-même tant que la partie attend,
-- et personne ne peut changer le jeu, l'hôte ni la taille de la partie.
create or replace function public.guard_partie() returns trigger
language plpgsql as $$
begin
  if new.id <> old.id or new.game <> old.game or new.host <> old.host or new.max_players <> old.max_players or new.public <> old.public then
    raise exception 'Modification interdite';
  end if;
  if new.players <> old.players then
    if not (old.status = 'waiting'
            and cardinality(new.players) = cardinality(old.players) + 1
            and new.players[1:cardinality(old.players)] = old.players
            and new.players[cardinality(new.players)] = auth.uid()
            and not (auth.uid() = any(old.players))
            and new.state = old.state and new.status = old.status and new.turn = old.turn
            and new.version = old.version and new.winner is not distinct from old.winner) then
      raise exception 'Modification des joueurs interdite';
    end if;
  end if;
  if new.version <> old.version + 1 and new.players = old.players then
    raise exception 'Version incorrecte';
  end if;
  return new;
end $$;
drop trigger if exists parties_guard on public.parties;
create trigger parties_guard before update on public.parties
  for each row execute function public.guard_partie();

-- Victoires, défaites et nuls comptés par le serveur
create or replace function public.on_partie_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' and cardinality(new.players) >= 2 then
    if new.winner = -1 then
      update profiles set draws = draws + 1 where id = any(new.players);
    elsif new.winner between 0 and cardinality(new.players) - 1 then
      update profiles set wins = wins + 1 where id = new.players[new.winner + 1];
      update profiles set losses = losses + 1 where id = any(new.players) and id <> new.players[new.winner + 1];
    end if;
  end if;
  return new;
end $$;
drop trigger if exists parties_done on public.parties;
create trigger parties_done after update on public.parties
  for each row execute function public.on_partie_done();

alter table public.parties enable row level security;

drop policy if exists "voir les parties" on public.parties;
create policy "voir les parties" on public.parties for select to authenticated using (true);

drop policy if exists "créer une partie" on public.parties;
create policy "créer une partie" on public.parties for insert to authenticated
  with check (host = auth.uid() and players = array[auth.uid()] and status = 'waiting');

drop policy if exists "rejoindre une partie" on public.parties;
create policy "rejoindre une partie" on public.parties for update to authenticated
  using (status = 'waiting' and cardinality(players) < max_players and not (auth.uid() = any(players)))
  with check (auth.uid() = any(players));

drop policy if exists "jouer sa partie" on public.parties;
create policy "jouer sa partie" on public.parties for update to authenticated
  using (auth.uid() = any(players))
  with check (auth.uid() = any(players));

do $$ begin
  alter publication supabase_realtime add table public.parties;
exception when duplicate_object then null; end $$;


-- Filtre de mots (vérifié par le serveur, en plus du site)
create or replace function public.mot_interdit(t text) returns boolean
language sql immutable as $$
  select lower(translate(t, 'ÀÂÄÉÈÊËÎÏÔÖÙÛÜÇàâäéèêëîïôöùûüç013@$', 'AAAEEEEIIOOUUUCaaaeeeeiioouuucoieas'))
    ~ '(^|[^a-z])(con|conne|connard|connasse|salop|salope|pute|putain|encule|batard|merde|nique|niquer|ntm|fdp|tg|ta gueule|pd|gouine|negre|bouffon|abruti|debile|cretin|chier|bite|couille|couilles|suce|sexe|porn|porno|fuck|shit|bitch|dick|cunt|nigger|nigga|whore|slut|kys|creve)([^a-z]|$)'
$$;

-- Demandes d'ami et amitiés (status 'attente' puis 'ami')
create table if not exists public.amis (
  de uuid not null references public.profiles(id) on delete cascade,
  a uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'attente' check (status in ('attente', 'ami')),
  created_at timestamptz not null default now(),
  primary key (de, a),
  check (de <> a)
);
create index if not exists amis_a on public.amis (a);

-- Blocages
create table if not exists public.blocages (
  qui uuid not null references public.profiles(id) on delete cascade,
  bloque uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (qui, bloque),
  check (qui <> bloque)
);

create or replace function public.est_bloque(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocages where (qui = x and bloque = y) or (qui = y and bloque = x))
$$;
create or replace function public.sont_amis(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from amis where status = 'ami' and ((de = x and a = y) or (de = y and a = x)))
$$;

-- Messages libres, seulement entre amis
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  de uuid not null references public.profiles(id) on delete cascade,
  a uuid not null references public.profiles(id) on delete cascade,
  texte text not null check (char_length(texte) between 1 and 300 and not public.mot_interdit(texte)),
  created_at timestamptz not null default now()
);
create index if not exists messages_paire on public.messages (least(de, a), greatest(de, a), created_at);

-- Messages tout faits pendant une partie (un numéro de 0 à 7, le texte est dans le site)
create table if not exists public.partie_msgs (
  id bigint generated always as identity primary key,
  partie text not null references public.parties(id) on delete cascade,
  de uuid not null references public.profiles(id) on delete cascade,
  code int not null check (code between 0 and 7),
  created_at timestamptz not null default now()
);
create index if not exists partie_msgs_partie on public.partie_msgs (partie, created_at);

-- Signalements (lus seulement par l'admin dans Supabase > Table Editor)
create table if not exists public.signalements (
  id bigint generated always as identity primary key,
  qui uuid not null references public.profiles(id) on delete cascade,
  vise uuid not null references public.profiles(id) on delete cascade,
  raison text not null check (char_length(raison) between 1 and 200),
  message_id bigint,
  extrait text,
  created_at timestamptz not null default now()
);

-- Limite : 20 messages par minute et 30 demandes d'ami par jour
create or replace function public.limite_messages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from messages where de = new.de and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Doucement ! Attends un peu avant d''écrire.';
  end if;
  return new;
end $$;
drop trigger if exists messages_limite on public.messages;
create trigger messages_limite before insert on public.messages for each row execute function public.limite_messages();

create or replace function public.limite_amis() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from amis where de = new.de and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Trop de demandes d''ami aujourd''hui.';
  end if;
  return new;
end $$;
drop trigger if exists amis_limite on public.amis;
create trigger amis_limite before insert on public.amis for each row execute function public.limite_amis();

-- Accepter une demande : seul le destinataire peut passer à 'ami', et rien d'autre ne change
create or replace function public.guard_amis() returns trigger
language plpgsql as $$
begin
  if new.de <> old.de or new.a <> old.a or new.created_at <> old.created_at then
    raise exception 'Modification interdite';
  end if;
  return new;
end $$;
drop trigger if exists amis_guard on public.amis;
create trigger amis_guard before update on public.amis for each row execute function public.guard_amis();

-- Bloquer quelqu'un retire aussi l'amitié
create or replace function public.on_blocage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from amis where (de = new.qui and a = new.bloque) or (de = new.bloque and a = new.qui);
  return new;
end $$;
drop trigger if exists blocages_after on public.blocages;
create trigger blocages_after after insert on public.blocages for each row execute function public.on_blocage();

alter table public.amis enable row level security;
alter table public.blocages enable row level security;
alter table public.messages enable row level security;
alter table public.partie_msgs enable row level security;
alter table public.signalements enable row level security;

drop policy if exists "voir ses amis" on public.amis;
create policy "voir ses amis" on public.amis for select to authenticated using (auth.uid() in (de, a));
drop policy if exists "demander en ami" on public.amis;
create policy "demander en ami" on public.amis for insert to authenticated
  with check (de = auth.uid() and status = 'attente' and not public.est_bloque(de, a)
              and not exists (select 1 from public.amis x where x.de = a and x.a = de));
drop policy if exists "accepter" on public.amis;
create policy "accepter" on public.amis for update to authenticated
  using (a = auth.uid() and status = 'attente') with check (a = auth.uid() and status = 'ami');
drop policy if exists "retirer" on public.amis;
create policy "retirer" on public.amis for delete to authenticated using (auth.uid() in (de, a));

drop policy if exists "voir ses blocages" on public.blocages;
create policy "voir ses blocages" on public.blocages for select to authenticated using (qui = auth.uid());
drop policy if exists "bloquer" on public.blocages;
create policy "bloquer" on public.blocages for insert to authenticated with check (qui = auth.uid());
drop policy if exists "débloquer" on public.blocages;
create policy "débloquer" on public.blocages for delete to authenticated using (qui = auth.uid());

drop policy if exists "lire ses messages" on public.messages;
create policy "lire ses messages" on public.messages for select to authenticated using (auth.uid() in (de, a));
drop policy if exists "écrire à un ami" on public.messages;
create policy "écrire à un ami" on public.messages for insert to authenticated
  with check (de = auth.uid() and public.sont_amis(de, a) and not public.est_bloque(de, a));

drop policy if exists "lire les messages de sa partie" on public.partie_msgs;
create policy "lire les messages de sa partie" on public.partie_msgs for select to authenticated
  using (exists (select 1 from public.parties p where p.id = partie and auth.uid() = any(p.players)));
drop policy if exists "message tout fait" on public.partie_msgs;
create policy "message tout fait" on public.partie_msgs for insert to authenticated
  with check (de = auth.uid() and exists (select 1 from public.parties p where p.id = partie and auth.uid() = any(p.players)));

drop policy if exists "signaler" on public.signalements;
create policy "signaler" on public.signalements for insert to authenticated with check (qui = auth.uid());

do $$ begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.partie_msgs; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.amis; exception when duplicate_object then null; end $$;
