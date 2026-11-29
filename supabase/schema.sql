-- Salle des Jeux : base de données Supabase.
-- À coller une seule fois dans Supabase > SQL Editor > New query, puis "Run".

-- Profils des joueurs (un par compte)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  pseudo text not null unique check (pseudo ~ '^[A-Za-z0-9_-]{3,16}$'),
  wins int not null default 0,
  losses int not null default 0,
  draws int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_pseudo_lower on public.profiles (lower(pseudo));

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, pseudo) values (new.id, new.raw_user_meta_data->>'pseudo');
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Parties en ligne
create table if not exists public.matches (
  id text primary key check (id ~ '^[A-Z0-9]{5}$'),
  game text not null check (game in ('morpion', 'quatre', 'pipopipette')),
  p1 uuid not null references public.profiles(id) on delete cascade,
  p2 uuid references public.profiles(id) on delete cascade,
  state jsonb not null,
  turn int not null default 1 check (turn in (1, 2)),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'done')),
  winner int check (winner in (0, 1, 2)),
  version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists matches_waiting on public.matches (status, created_at desc);

-- Les joueurs ne peuvent pas changer qui joue ni le type de jeu une fois la partie lancée
create or replace function public.guard_match() returns trigger
language plpgsql as $$
begin
  if new.id <> old.id or new.game <> old.game or new.p1 <> old.p1 then
    raise exception 'Modification interdite';
  end if;
  if old.p2 is not null and new.p2 is distinct from old.p2 then
    raise exception 'Modification interdite';
  end if;
  if new.version <> old.version + 1 and not (old.status = 'waiting' and new.status = 'playing' and new.version = old.version) then
    raise exception 'Version incorrecte';
  end if;
  return new;
end $$;
drop trigger if exists matches_guard on public.matches;
create trigger matches_guard before update on public.matches
  for each row execute function public.guard_match();

-- Victoires, défaites et nuls comptés par le serveur à la fin de chaque partie
create or replace function public.on_match_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' and new.p2 is not null then
    if new.winner = 0 then
      update profiles set draws = draws + 1 where id in (new.p1, new.p2);
    elsif new.winner in (1, 2) then
      update profiles set wins = wins + 1 where id = case when new.winner = 1 then new.p1 else new.p2 end;
      update profiles set losses = losses + 1 where id = case when new.winner = 1 then new.p2 else new.p1 end;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists matches_done on public.matches;
create trigger matches_done after update on public.matches
  for each row execute function public.on_match_done();

-- Règles d'accès (Row Level Security)
alter table public.profiles enable row level security;
alter table public.matches enable row level security;

drop policy if exists "profils visibles" on public.profiles;
create policy "profils visibles" on public.profiles for select using (true);
-- Pas de règle d'écriture : personne ne peut modifier ses propres scores.

drop policy if exists "parties visibles" on public.matches;
create policy "parties visibles" on public.matches for select to authenticated using (true);

drop policy if exists "créer sa partie" on public.matches;
create policy "créer sa partie" on public.matches for insert to authenticated
  with check (p1 = auth.uid() and p2 is null and status = 'waiting');

drop policy if exists "rejoindre une partie" on public.matches;
create policy "rejoindre une partie" on public.matches for update to authenticated
  using (status = 'waiting' and p2 is null and p1 <> auth.uid())
  with check (p2 = auth.uid());

drop policy if exists "jouer sa partie" on public.matches;
create policy "jouer sa partie" on public.matches for update to authenticated
  using (auth.uid() in (p1, p2) and p2 is not null)
  with check (auth.uid() in (p1, p2));

-- Temps réel : prévenir les joueurs à chaque coup
do $$ begin
  alter publication supabase_realtime add table public.matches;
exception when duplicate_object then null; end $$;
