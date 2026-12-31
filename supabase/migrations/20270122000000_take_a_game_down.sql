-- Taking a game down, and putting it back (docs/staff.md, "Taking a game down"). Safe to run twice.
-- Run after 20270121000000, in the SQL Editor as usual, before the site that goes with it: today's site works before and after it.
-- Running it takes down, puts back and deletes nothing.
--
-- The rule: an ArchMod or the Admin can take any game down, launched or not, and put it back. Both say why, in the mod log. Nothing is
--   deleted: the game keeps every entry, chat, Draft and vote, and comes back with the status it had.
--
-- What it changes:
-- 1. games.status_before: what a game that's down goes back to. Only the two functions write it.
-- 2. take_down_game(game, why): any game that isn't down already. Why is 3 to 300 characters; a game that hasn't launched can go without,
--    as today's site does. It replaces take_down_game(game), and a call with only the game still works.
-- 3. restore_game(game, why): puts it back.
-- 4. chat_messages: a game that's down has its chats closed. They're read by whoever can read the game itself (its moderators and the
--    ArchMods), and nobody posts in them.
-- 5. chat_search_find: search leaves them out too. staff_stats: a game that's down isn't counted as live.
-- 6. log_mod_action: the two functions write the log's line themselves, with why, so it writes none of its own.
--    5 and 6 change a few words inside each function, as it is in the database now.
--
-- If 20261203000000_game_launch.sql, or an older file that makes one of the functions in 5 and 6, is ever run again, run this again after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.may_close_report(text)') is null or to_regprocedure('public.runs_village(uuid)') is null
     or to_regprocedure('public.mod_note(text, text, uuid, bigint, uuid, bigint, text, text, text)') is null
     or to_regprocedure('public.staff_stats()') is null then
    raise exception 'Run the migrations before this one first (up to 20270121000000).';
  end if;
end $$;

-- 1. What it goes back to ----------------------------------------------------------------------------------------------
alter table public.games add column if not exists status_before text;
alter table public.games drop constraint if exists games_status_before_check;
alter table public.games add constraint games_status_before_check check (status_before in ('draft', 'prelaunch', 'launch', 'live'));

-- 2. Down --------------------------------------------------------------------------------------------------------------------
drop function if exists public.take_down_game(text);
create or replace function public.take_down_game(gid text, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare g public.games; v_why text := nullif(btrim(why), '');
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'Only ArchMods and the Admin can take a game down.' using errcode = 'P0001';
  end if;
  select * into g from public.games where id = gid for update;
  if g.id is null then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  if g.status = 'archived' then raise exception 'That game is already down.' using errcode = 'P0001'; end if;
  if char_length(v_why) not between 3 and 300 or (v_why is null and g.status <> 'draft') then
    raise exception 'Say why, in 3 to 300 characters.' using errcode = 'P0001';
  end if;
  update public.games set status = 'archived', status_before = g.status where id = gid;
  perform public.mod_note('game_taken_down', gid, null, p_ref => gid, p_subject => g.title, p_reason => v_why);
end $$;
revoke execute on function public.take_down_game(text, text) from public, anon;
grant execute on function public.take_down_game(text, text) to authenticated;

-- 3. Back --------------------------------------------------------------------------------------------------------------------
-- Returns the status it has again. One taken down before this file was still waiting to launch, so it waits again.
create or replace function public.restore_game(gid text, why text) returns text
language plpgsql security definer set search_path = public as $$
declare g public.games; v_why text := nullif(btrim(why), ''); back text;
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'Only ArchMods and the Admin can put a game back.' using errcode = 'P0001';
  end if;
  select * into g from public.games where id = gid for update;
  if g.id is null then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  if g.status <> 'archived' then raise exception 'That game isn''t down.' using errcode = 'P0001'; end if;
  if v_why is null or char_length(v_why) not between 3 and 300 then
    raise exception 'Say why, in 3 to 300 characters.' using errcode = 'P0001';
  end if;
  back := coalesce(g.status_before, 'draft');
  update public.games set status = back, status_before = null where id = gid;
  perform public.mod_note('game_restored', gid, null, p_ref => gid, p_subject => g.title, p_reason => v_why);
  return back;
end $$;
revoke execute on function public.restore_game(text, text) from public, anon;
grant execute on function public.restore_game(text, text) to authenticated;

-- 4. Its chats --------------------------------------------------------------------------------------------------------------
-- The list of games is read once per question, and "read games" already decides who sees one that's down.
drop policy if exists "a game taken down has its chats closed" on public.chat_messages;
create policy "a game taken down has its chats closed" on public.chat_messages as restrictive for select
  using (scope <> 'game' or game_id in (select g.id from public.games g));
drop policy if exists "nobody posts in a game taken down" on public.chat_messages;
create policy "nobody posts in a game taken down" on public.chat_messages as restrictive for insert
  with check (scope <> 'game' or game_id in (select g.id from public.games g where g.status <> 'archived'));

-- 5 and 6. The functions ----------------------------------------------------------------------------------------------------
do $patch$
declare
  c     record;
  def   text;
  was   text;
  now   text;
  times int;
begin
  for c in select * from (values
    (1, 'public.chat_search_find(tsquery, text, text, text[], boolean, boolean, uuid)',
$a$      and (m.scope <> 'game' or m.game_id in (p_here, p_only)
           or exists (select 1 from public.games g where g.id = m.game_id and g.status <> 'draft'))$a$,
$b$      -- One that's been taken down isn't found at all.
      and (m.scope <> 'game' or exists (select 1 from public.games g where g.id = m.game_id and g.status <> 'archived'
           and (g.status <> 'draft' or m.game_id in (p_here, p_only))))$b$),
    (2, 'public.staff_stats()', $a$'games_live', (select count(*) from public.games where status <> 'draft')$a$,
$b$'games_live', (select count(*) from public.games where status not in ('draft', 'archived'))$b$),
    (3, 'public.log_mod_action()', $a$    when 'games' then
      thing := g;$a$,
$b$    when 'games' then
      -- Taking a game down and putting it back write their own line, with why.
      if o ->> 'status' is distinct from n ->> 'status' and 'archived' in (o ->> 'status', n ->> 'status') then return null; end if;
      thing := g;$b$)
  ) as v (n, fn, was, now) order by n loop
    -- Line endings don't count, so it doesn't matter how it was pasted.
    def := replace(pg_get_functiondef(c.fn::regprocedure), E'\r', '');
    was := replace(c.was, E'\r', ''); now := replace(c.now, E'\r', '');
    -- Already changed (this ran before).
    continue when strpos(def, now) > 0;
    times := (length(def) - length(replace(def, was, ''))) / length(was);
    if times <> 1 then
      raise exception 'Change % to % didn''t find its lines (found %, not 1). Nothing was changed.', c.n, c.fn, times;
    end if;
    execute replace(def, was, now);
  end loop;
end $patch$;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  to_regprocedure('public.take_down_game(text)') is null and to_regprocedure('public.take_down_game(text, text)') is not null
    and to_regprocedure('public.restore_game(text, text)') is not null                                                             as down_and_back,
  (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
     from unnest(array['public.take_down_game(text, text)', 'public.restore_game(text, text)']) f)                                 as signed_in_only,
  not has_column_privilege('authenticated', 'public.games', 'status', 'update')
    and not has_column_privilege('authenticated', 'public.games', 'status_before', 'update')                                       as never_by_hand,
  (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'chat_messages' and permissive = 'RESTRICTIVE'
     and policyname in ('a game taken down has its chats closed', 'nobody posts in a game taken down'))                            as its_chats_close,
  pg_get_functiondef('public.chat_search_find(tsquery, text, text, text[], boolean, boolean, uuid)'::regprocedure) like '%g.status <> ''archived''%'
    and not has_function_privilege('authenticated', 'public.chat_search_find(tsquery, text, text, text[], boolean, boolean, uuid)', 'execute') as search_leaves_it_out,
  pg_get_functiondef('public.staff_stats()'::regprocedure) like '%not in (''draft'', ''archived'')%'
    and pg_get_functiondef('public.log_mod_action()'::regprocedure) like '%write their own line, with why%'                         as counted_and_logged_once;
