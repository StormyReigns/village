-- My play, slice 2 (Build 78a, docs/blocks/my-play.md): "Use with…" puts two entries together, "Remind me" is one more mark, and
-- marks get the cap they never had.
-- Run after 20270117000000_made_by.sql, BEFORE the site that goes with it is pushed. Safe to run twice. The site that's live now works
-- before and after it. Nothing anyone saved is changed or moved: marks, parties and sheets stay as they are.
--
-- What it changes:
-- 1. player_links: which two entries a player put together, and for which run. Only the owner reads theirs. Nobody writes to it
--    directly. A pair is kept in one order, so "sword with Anna" and "Anna with the sword" are the same row.
-- 2. my_links, my_play: a player's own links with the two entries' names, and those with their marks in one answer (one trip where
--    there would be two). They run with the player's own rights, so the tables' own rules decide.
-- 3. save_links: adds and takes away. Both entries must be in the game, in two Blocks that one Planner of the game uses. 500 links a
--    game, 200 in one save, 300 saves an hour.
-- 4. player_marks: 5,000 marks a game and 1,200 saves an hour. Taking marks away is never stopped. The readout says how many
--    players are over it already (none expected): they keep every mark, and can add again once they're under.
-- 5. Three tidy-ups Supabase suggests: player_maps' read rule asks who you are once, chat_thread_marks gets a primary key (it
--    rewrites that table, a moment's wait for chats), and is_seed names its search_path.
--
-- Rerunning an older file puts its own part back the old way: 20270107000000_my_map.sql (the read rule), 20261226000000_seed_content.sql
-- (is_seed). Run this one again after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.count_write(text, uuid, int, interval)') is null or to_regprocedure('public.created_at_now()') is null
     or to_regprocedure('public.is_seed(uuid)') is null or to_regclass('public.player_marks') is null
     or to_regclass('public.player_maps') is null or to_regclass('public.chat_thread_marks') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'made_by') then
    raise exception 'Run the migrations before this one first (up to 20270117000000).';
  end if;
end $$;

-- 1. The links --------------------------------------------------------------------------------------------------------
create table if not exists public.player_links (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  game_id    text not null references public.games (id) on delete cascade,
  a          uuid not null references public.cards (id) on delete cascade,   -- the lower of the two ids
  b          uuid not null references public.cards (id) on delete cascade,
  run        text not null default '' check (run ~ '^[a-z0-9-]{0,24}$'),     -- the route it's for, as in party_plans; '' is every run
  created_at timestamptz not null default now(),
  primary key (profile_id, game_id, a, b, run),
  constraint player_links_one_order check (a < b)
);
create index if not exists player_links_game_id_fk_idx on public.player_links (game_id);
create index if not exists player_links_a_fk_idx on public.player_links (a);
create index if not exists player_links_b_fk_idx on public.player_links (b);

alter table public.player_links enable row level security;
revoke all on public.player_links from public, anon, authenticated;
grant select on public.player_links to authenticated;
drop policy if exists "read own links" on public.player_links;
create policy "read own links" on public.player_links for select to authenticated using (profile_id = (select auth.uid()));

-- Only save_links writes here, but if that ever changes, the date can't be made up (20261111130000).
drop trigger if exists a0_created_at_now on public.player_links;
create trigger a0_created_at_now before insert or update on public.player_links
  for each row execute function public.created_at_now();

-- 2. Reading your own ------------------------------------------------------------------------------------------------
-- [{ "a", "b": the two entries as the site names them ("units.anna"), "an", "bn": their names now, "run" }], oldest first. An entry
-- that isn't in the app (any more) leaves its link out; it's back if the entry comes back.
create or replace function public.my_links(g text) returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('a', ca.block_key || '.' || ca.slug, 'b', cb.block_key || '.' || cb.slug,
           'an', na.name, 'bn', nb.name, 'run', l.run)
           order by l.created_at, l.a, l.b, l.run), '[]'::jsonb)
  from public.player_links l
  join public.cards ca on ca.id = l.a
  join public.cards cb on cb.id = l.b
  cross join lateral (select r.content ->> 'name' as name from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
                      where p.card_id = l.a order by p.channel = 'stable' desc limit 1) na
  cross join lateral (select r.content ->> 'name' as name from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
                      where p.card_id = l.b order by p.channel = 'stable' desc limit 1) nb
  where l.profile_id = (select auth.uid()) and l.game_id = g
$$;
revoke all on function public.my_links(text) from public, anon;
grant execute on function public.my_links(text) to authenticated;

create or replace function public.my_play(g text) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'marks', (select coalesce(jsonb_agg(m.mark), '[]'::jsonb) from public.player_marks m where m.profile_id = (select auth.uid()) and m.game_id = g),
    'links', public.my_links(g))
$$;
revoke all on function public.my_play(text) from public, anon;
grant execute on function public.my_play(text) to authenticated;

-- 3. Saving ----------------------------------------------------------------------------------------------------------
-- adds, drops: [{ "a": "units.anna", "b": "gear.sword", "run": "" }], the two in either order. Answers with every link the
-- player now has in the game. One that can't be kept (its entry is gone, or no Planner uses its Block any more) is left out
-- without stopping the rest: a phone that was signed out for a month must still be able to send what it has.
create or replace function public.save_links(g text, adds jsonb, drops jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in to save this.' using errcode = 'P0001'; end if;
  adds := coalesce(adds, '[]'::jsonb); drops := coalesce(drops, '[]'::jsonb);
  if jsonb_typeof(adds) <> 'array' or jsonb_typeof(drops) <> 'array' or octet_length(adds::text) + octet_length(drops::text) > 100000 then
    raise exception 'Those aren''t links.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(adds) > 200 or jsonb_array_length(drops) > 200 then
    raise exception 'That''s too many at once: 200 at most.' using errcode = 'P0001';
  end if;
  -- 300 an hour. A save refused further down undoes its own count, so only the ones that went through are counted.
  if not public.count_write('link', me, 300, interval '1 hour') then
    raise exception 'Slow down a little: this will save in a while.' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(adds || drops) x
             where jsonb_typeof(x) is distinct from 'object' or coalesce(x ->> 'a', '') !~ '^[^.]{1,80}\..{1,160}$' or coalesce(x ->> 'b', '') !~ '^[^.]{1,80}\..{1,160}$'
                or coalesce(x ->> 'run', '') !~ '^[a-z0-9-]{0,24}$') then
    raise exception 'Those aren''t links.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.games x where x.id = g and x.status <> 'archived') then
    raise exception 'That game isn''t here.' using errcode = 'P0001';
  end if;

  -- One player's saves wait for each other, so two at once can't both add the last one allowed.
  perform pg_advisory_xact_lock(hashtextextended('links:' || me::text, 0));

  -- An entry's name in the game is its slug (one of each a game); the Block in front of it is checked too.
  delete from public.player_links l
  using jsonb_array_elements(drops) x, public.cards ca, public.cards cb
  where ca.game_id = g and ca.slug = substr(x ->> 'a', strpos(x ->> 'a', '.') + 1) and ca.block_key = split_part(x ->> 'a', '.', 1)
    and cb.game_id = g and cb.slug = substr(x ->> 'b', strpos(x ->> 'b', '.') + 1) and cb.block_key = split_part(x ->> 'b', '.', 1)
    and l.profile_id = me and l.game_id = g and l.run = coalesce(x ->> 'run', '') and l.a = least(ca.id, cb.id) and l.b = greatest(ca.id, cb.id);

  insert into public.player_links (profile_id, game_id, a, b, run)
  select distinct me, g, least(ca.id, cb.id), greatest(ca.id, cb.id), coalesce(x ->> 'run', '')
  from jsonb_array_elements(adds) x
  join public.cards ca on ca.game_id = g and ca.slug = substr(x ->> 'a', strpos(x ->> 'a', '.') + 1) and ca.block_key = split_part(x ->> 'a', '.', 1)
  join public.cards cb on cb.game_id = g and cb.slug = substr(x ->> 'b', strpos(x ->> 'b', '.') + 1) and cb.block_key = split_part(x ->> 'b', '.', 1)
  where ca.block_key <> cb.block_key
    -- Two Blocks of one Planner that's in the app: who the party comes from, the classes, or what a gear slot draws from.
    and exists (
      select 1 from public.game_blocks p
      cross join lateral (
        select array_agg(k) as keys from (
          select p.plan_setup ->> 'roster' as k union all select p.plan_setup ->> 'classes'
          union all select s ->> 'from' from jsonb_array_elements(case when jsonb_typeof(p.plan_setup -> 'slots') = 'array' then p.plan_setup -> 'slots' else '[]'::jsonb end) s
        ) u where k is not null
      ) uses
      where p.game_id = g and p.type = 'planner' and p.page_key is not null and ca.block_key = any (uses.keys) and cb.block_key = any (uses.keys))
  on conflict do nothing;

  if (select count(*) from public.player_links l where l.profile_id = me and l.game_id = g) > 500 then
    raise exception 'You''ve put 500 things together in this game: take some apart first.' using errcode = 'P0001';
  end if;
  return public.my_links(g);
end $$;
revoke all on function public.save_links(text, jsonb, jsonb) from public, anon;
grant execute on function public.save_links(text, jsonb, jsonb) to authenticated;

-- 4. A cap on marks --------------------------------------------------------------------------------------------------
-- Once a save, however many marks it adds, so a first sign-in with a long list of ticks counts as one. The site still writes the
-- table directly, so a page left open from before this keeps working.
create or replace function public.marks_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  -- The SQL Editor and seeds aren't a player; a save of only marks that were there already adds nothing.
  if me is null or not exists (select 1 from fresh) then return null; end if;
  if not public.count_write('mark', me, 1200, interval '1 hour') then
    raise exception 'Slow down a little: this will save in a while.' using errcode = 'P0001';
  end if;
  -- Two saves at once can't both add the last ones allowed.
  perform pg_advisory_xact_lock(hashtextextended('marks:' || me::text, 0));
  if exists (select 1 from (select distinct f.game_id from fresh f) f
             where (select count(*) from public.player_marks m where m.profile_id = me and m.game_id = f.game_id) > 5000) then
    raise exception 'You''ve marked 5,000 things in this game, and that''s all it can keep.' using errcode = 'P0001';
  end if;
  return null;
end $$;
revoke all on function public.marks_slow_down() from public, anon, authenticated;
drop trigger if exists marks_slow_down on public.player_marks;
create trigger marks_slow_down after insert on public.player_marks
  referencing new table as fresh for each statement execute function public.marks_slow_down();

-- 5. Tidy-ups --------------------------------------------------------------------------------------------------------
drop policy if exists "read own map" on public.player_maps;
create policy "read own map" on public.player_maps for select to authenticated using (profile_id = (select auth.uid()));

-- Its unique rule can't be the key: the main chat's thread and a site chat's game are empty. A plain number, as moderators got.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.chat_thread_marks'::regclass and contype = 'p') then
    alter table public.chat_thread_marks add column id bigint generated always as identity primary key;
  end if;
end $$;

alter function public.is_seed(uuid) set search_path = public;

commit;

-- Readout: every one should be true, and the last one 0 -------------------------------------------------------------
select
  (select relrowsecurity from pg_class where oid = 'public.player_links'::regclass)
    and not has_table_privilege('anon', 'public.player_links', 'select')                                          as links_are_private,
  not has_table_privilege('authenticated', 'public.player_links', 'insert')
    and not has_table_privilege('authenticated', 'public.player_links', 'update')
    and not has_table_privilege('authenticated', 'public.player_links', 'delete')                                 as links_write_only_by_function,
  has_function_privilege('authenticated', 'public.save_links(text, jsonb, jsonb)', 'execute')
    and has_function_privilege('authenticated', 'public.my_play(text)', 'execute')
    and not has_function_privilege('anon', 'public.save_links(text, jsonb, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.my_play(text)', 'execute')
    and not has_function_privilege('anon', 'public.my_links(text)', 'execute')                                    as signed_in_only,
  exists (select 1 from pg_trigger where tgname = 'marks_slow_down' and tgrelid = 'public.player_marks'::regclass) as marks_have_a_cap,
  (select qual ~ 'SELECT auth\.uid\(\)' from pg_policies where schemaname = 'public' and tablename = 'player_maps' and policyname = 'read own map') as map_rule_asks_once,
  exists (select 1 from pg_constraint where conrelid = 'public.chat_thread_marks'::regclass and contype = 'p')     as chat_marks_have_a_key,
  (select 'search_path=public' = any (proconfig) from pg_proc where oid = 'public.is_seed(uuid)'::regprocedure)    as is_seed_names_its_path,
  (select count(*) from (select 1 from public.player_marks group by profile_id, game_id having count(*) > 5000) x) as players_over_the_cap;
