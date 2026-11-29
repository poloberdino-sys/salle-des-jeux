-- Salle des Jeux, mise à jour 2 : parties en ligne de 2 à 4 joueurs,
-- parties rapides (publiques) et parties privées (avec un code).
-- À coller une seule fois dans Supabase > SQL Editor > New query, puis "Run".
-- Ne supprime rien : les anciennes parties restent dans la table "matches".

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
