-- Muting (review 2026-12-24, finding 3.1; docs/staff.md, "Muting"). Safe to run twice.
-- Run after 20261230000000_moderator_limits.sql, in the SQL Editor as usual. The site works before and after it.
--
-- A muted player can still read everything, and still report, but can't post, vote, draft or upload.
--   Where:  one game (its moderators, a Village-wide moderator or the Founder), or everywhere (the last two only).
--   How long: 1, 7 or 30 days, or until someone lifts it. "Everywhere, until lifted" is the ban.
--   mute_villager, unmute_villager, villager_mutes   the only ways in; the table itself can't be read or written.
-- It's checked on the tables themselves, so it holds however the write arrives. Every mute is kept, lifted or not.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.runs_village(uuid)') is null then
    raise exception 'Run 20261230000000_moderator_limits.sql and everything before it first.';
  end if;
end $$;

-- 1. The mutes ----------------------------------------------------------------------------------------------------------
create table if not exists public.mutes (
  id         bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  game_id    text references public.games (id) on delete cascade,  -- null: everywhere
  until      timestamptz,                                          -- null: until someone lifts it
  reason     text not null check (char_length(reason) between 3 and 300),
  muted_by   uuid references public.profiles (id) on delete set null,
  by_village boolean not null default false,                       -- set by a Village-wide moderator or the Founder
  created_at timestamptz not null default now(),
  lifted_at  timestamptz,
  lifted_by  uuid references public.profiles (id) on delete set null
);
create index if not exists mutes_open_idx on public.mutes (profile_id) where lifted_at is null;
create index if not exists mutes_profile_id_fk_idx on public.mutes (profile_id);
create index if not exists mutes_game_id_fk_idx    on public.mutes (game_id);
create index if not exists mutes_muted_by_fk_idx   on public.mutes (muted_by);
create index if not exists mutes_lifted_by_fk_idx  on public.mutes (lifted_by);
alter table public.mutes enable row level security;
revoke all on public.mutes from public, anon, authenticated;

-- 2. Muting, lifting, and seeing them --------------------------------------------------------------------------------------
create or replace function public.mute_villager(who uuid, g text, days int, why text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  me      uuid := auth.uid();
  words   text := btrim(coalesce(why, ''));
  village boolean;
  made    bigint;
begin
  if me is null or not public.can_handle_report(g) then
    raise exception 'Only a moderator can mute someone here.' using errcode = 'P0001';
  end if;
  if g is not null and not exists (select 1 from public.games where id = g) then
    raise exception 'That game isn''t here.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = who) then
    raise exception 'That villager isn''t here.' using errcode = 'P0001';
  end if;
  if who = me then raise exception 'You can''t mute yourself.' using errcode = 'P0001'; end if;
  village := public.runs_village(me);
  if public.runs_village(who) or (not village and exists (select 1 from public.moderators m where m.profile_id = who and m.game_id = g)) then
    raise exception 'You can''t mute another moderator.' using errcode = 'P0001';
  end if;
  if days is not null and days not in (1, 7, 30) then
    raise exception 'Pick 1, 7 or 30 days, or until it''s lifted.' using errcode = 'P0001';
  end if;
  if char_length(words) not between 3 and 300 then
    raise exception 'Say why, in 3 to 300 characters. They''ll see it.' using errcode = 'P0001';
  end if;
  -- One at a time: two moderators muting the same person at once wait for each other.
  perform 1 from public.profiles where id = who for update;
  if not village and exists (select 1 from public.mutes x where x.profile_id = who and x.game_id = g and x.by_village
                             and x.lifted_at is null and (x.until is null or x.until > now())) then
    raise exception 'A Village moderator already muted them here.' using errcode = 'P0001';
  end if;
  if not public.count_write('mute', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 mutes an hour at most.' using errcode = 'P0001';
  end if;
  -- A new one takes the place of the one before it.
  update public.mutes x set lifted_at = now(), lifted_by = me
  where x.profile_id = who and x.game_id is not distinct from g and x.lifted_at is null;
  insert into public.mutes (profile_id, game_id, until, reason, muted_by, by_village)
  values (who, g, case when days is null then null else now() + make_interval(days => days) end, words, me, village)
  returning id into made;
  return made;
end $$;

create or replace function public.unmute_villager(p_mute bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.mutes%rowtype;
begin
  select * into x from public.mutes where id = p_mute for update;
  if me is null or x.id is null or x.profile_id = me or not public.can_handle_report(x.game_id) then
    raise exception 'That mute isn''t yours to lift.' using errcode = 'P0001';
  end if;
  if x.by_village and not public.runs_village(me) then
    raise exception 'A Village moderator has to lift this one.' using errcode = 'P0001';
  end if;
  update public.mutes set lifted_at = now(), lifted_by = me where id = p_mute and lifted_at is null;
end $$;

-- Mutes in force: your own (who set it isn't told), or someone else's where you can act.
create or replace function public.villager_mutes(who uuid)
returns table (id bigint, game_id text, until timestamptz, reason text, at timestamptz, by_name text, can_lift boolean)
language sql stable security definer set search_path = public as $$
  select x.id, x.game_id, x.until, x.reason, x.created_at,
         case when who <> auth.uid() then coalesce(nullif(p.display_name, ''), p.username) end,
         who <> auth.uid() and (not x.by_village or public.runs_village(auth.uid()))
  from public.mutes x left join public.profiles p on p.id = x.muted_by
  where x.profile_id = who and x.lifted_at is null and (x.until is null or x.until > now())
    and (who = auth.uid() or public.can_handle_report(x.game_id))
  order by x.created_at desc
$$;

revoke execute on function public.mute_villager(uuid, text, int, text) from public, anon;
revoke execute on function public.unmute_villager(bigint) from public, anon;
revoke execute on function public.villager_mutes(uuid) from public, anon;
grant execute on function public.mute_villager(uuid, text, int, text) to authenticated;
grant execute on function public.unmute_villager(bigint) to authenticated;
grant execute on function public.villager_mutes(uuid) to authenticated;

-- 3. The check --------------------------------------------------------------------------------------------------------------
-- Stops the write if whoever is signed in is muted in g, or everywhere. The words start with "You're muted" (the app looks for it).
create or replace function public.stop_if_muted(g text) returns void
language plpgsql stable security definer set search_path = public as $$
declare x public.mutes%rowtype;
begin
  if auth.uid() is null then return; end if;  -- the SQL Editor and seeds
  select * into x from public.mutes m
  where m.profile_id = auth.uid() and m.lifted_at is null and (m.until is null or m.until > now())
    and (m.game_id is null or m.game_id = g)
  order by m.game_id nulls first, m.until desc nulls first limit 1;
  if x.id is null then return; end if;
  raise exception 'You''re muted % %. Why: %',
    case when x.game_id is null then 'in the village' else 'in this game' end,
    case when x.until is null then 'until a moderator lifts it' else 'until ' || to_char(x.until at time zone 'UTC', 'FMDD Mon, HH24:MI') || ' UTC' end,
    x.reason using errcode = 'P0001';
end $$;
revoke execute on function public.stop_if_muted(text) from public, anon, authenticated;

-- One trigger for every table. It runs last (zz_), after the triggers that fill in a row's game.
create or replace function public.not_muted() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; g text;
begin
  if auth.uid() is null then return new; end if;
  r := to_jsonb(new);
  -- Notes the site writes itself (published, withdrawn) aren't someone talking.
  if tg_table_name = 'chat_messages' and r ->> 'kind' <> 'chat' then return new; end if;
  g := case tg_table_name
    when 'draft_votes'     then (select d.game_id from public.drafts d where d.id = (r ->> 'draft_id')::uuid)
    when 'batch_votes'     then (select b.game_id from public.draft_batches b where b.id = (r ->> 'batch_id')::uuid)
    when 'video_votes'     then (select v.game_id from public.videos v where v.id = (r ->> 'video_id')::uuid)
    when 'community_votes' then (select c.game_id from public.communities c where c.id = (r ->> 'community_id')::uuid)
    when 'objects'         then split_part(r ->> 'name', '/', 1)   -- a picture, in its game's folder
    else r ->> 'game_id' end;                                      -- none (a new game, a name): only a mute everywhere counts
  perform public.stop_if_muted(g);
  return new;
end $$;
revoke execute on function public.not_muted() from public, anon, authenticated;

do $$
declare t text; what text;
begin
  for t, what in values
    ('chat_messages',   'insert or update of body'),
    ('chat_reactions',  'insert'),
    ('chat_poll_votes', 'insert or update'),
    ('staff_messages',  'insert'),
    ('drafts',          'insert or update of content'),
    ('draft_batches',   'insert'),
    ('draft_votes',     'insert or update'),
    ('batch_votes',     'insert or update'),
    ('questions',       'insert or update of reply'),
    ('question_askers', 'insert'),
    ('videos',          'insert'),
    ('video_votes',     'insert or update'),
    ('communities',     'insert'),
    ('community_votes', 'insert or update'),
    ('tier_lists',      'insert or update'),
    ('games',           'insert'),
    ('game_votes',      'insert'),
    ('game_asks',       'insert'),
    ('profiles',        'update of display_name, username')
  loop
    execute format('drop trigger if exists zz_not_muted on public.%I', t);
    execute format('create trigger zz_not_muted before %s on public.%I for each row execute function public.not_muted()', what, t);
  end loop;
  -- Sharing a party; saving your own stays open.
  drop trigger if exists zz_not_muted on public.party_plans;
  create trigger zz_not_muted before update of shared on public.party_plans
    for each row when (new.shared) execute function public.not_muted();
  -- Pictures. Guarded, because the test database has no storage.
  if to_regclass('storage.objects') is not null then
    execute 'drop trigger if exists zz_not_muted on storage.objects';
    execute 'create trigger zz_not_muted before insert on storage.objects for each row execute function public.not_muted()';
  end if;
end $$;

-- 4. Readout (every column should say true) ----------------------------------------------------------------------------------
select
  (select relrowsecurity from pg_class where oid = 'public.mutes'::regclass)
    and not has_table_privilege('authenticated', 'public.mutes', 'select')
    and not has_table_privilege('authenticated', 'public.mutes', 'insert')
    and not has_table_privilege('authenticated', 'public.mutes', 'update')
    and not has_table_privilege('authenticated', 'public.mutes', 'delete')                        as table_is_private,
  (select count(*) = 20 from pg_trigger t join pg_class c on c.oid = t.tgrelid
   where t.tgname = 'zz_not_muted' and c.relnamespace = 'public'::regnamespace)                   as every_table_checks,
  has_function_privilege('authenticated', 'public.mute_villager(uuid, text, int, text)', 'execute')
    and has_function_privilege('authenticated', 'public.unmute_villager(bigint)', 'execute')      as moderators_can_use_it,
  not has_function_privilege('anon', 'public.mute_villager(uuid, text, int, text)', 'execute')
    and not has_function_privilege('anon', 'public.villager_mutes(uuid)', 'execute')              as visitors_cannot,
  not has_function_privilege('authenticated', 'public.stop_if_muted(text)', 'execute')            as inner_part_is_private;
