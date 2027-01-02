-- A message in an entry's chat is sent from the game the entry is in (docs/chat.md, "Thread keys"). Safe to run twice.
-- Run after 20270203000000, in the SQL Editor as usual, before or after the site that goes with it: nothing on the site changes.
-- Running it changes, hides and deletes no message. It is asked only as a new one is sent; those already there stay as they are.
--
-- The rule: a villager's message named for an entry (card:<id>, or a step of a walkthrough, card:<id>~<step>) or for an update (draft:<id>) is refused
-- with "That isn't in this game." when that entry or update is in another game. Chats under posts have had the same rule since 20261222000000.
--
-- What it lets through, on purpose:
--   - An entry or update that isn't there (any more): it's in no other game, and somebody may have its chat open.
--   - entry:<block>.<id> and block:<id>: these are names, not numbers. Two games can both have a Block called "units", so there is nothing to compare,
--     and each game's chat of that name is its own.
--   - The notes the database writes itself (kind 'system'), so that a note can never stop an update from being published, withdrawn or put back.
--
-- What it changes: one function, chat_place_check, by one branch. Everything it asked before, it still asks. A message in an entry's chat costs one
-- look at the entry (or update) by its number.
--
-- To undo it: run this file's function again without the branch under "An entry's chat".
-- If 20261222000000_chat_data.sql is ever run again, run this one again after it.

begin;

do $$
begin
  if to_regprocedure('public.chat_place_check()') is null
     or not exists (select 1 from pg_trigger where tgname = 'chat_place_check' and tgrelid = 'public.chat_messages'::regclass and not tgisinternal) then
    raise exception 'Run 20261222000000_chat_data.sql before this one.';
  end if;
end $$;

create or replace function public.chat_place_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.chat_topics; about text[];
begin
  if new.topic_id is not null then
    select * into t from public.chat_topics where id = new.topic_id;
    if t.id is null or t.scope <> new.scope or (t.game_id is not null and t.game_id is distinct from new.game_id) then
      raise exception 'That topic isn''t one of this place''s.' using errcode = 'P0001';
    end if;
    if new.thread_key is not null or new.kind <> 'chat' then
      raise exception 'A post starts its own thread.' using errcode = 'P0001';
    end if;
    new.thread_key := 'post:' || new.id;
  elsif new.thread_key like 'post:%' then
    if not exists (select 1 from public.chat_messages m
                   where m.id::text = substr(new.thread_key, 6) and m.thread_key = new.thread_key and m.topic_id is not null
                     and m.scope = new.scope and m.game_id is not distinct from new.game_id) then
      raise exception 'That post isn''t here.' using errcode = 'P0001';
    end if;
  elsif new.scope <> 'game' and new.thread_key is not null then
    raise exception 'Outside a game, a thread is a post.' using errcode = 'P0001';
  elsif new.kind = 'chat' and (new.thread_key like 'card:%' or new.thread_key like 'draft:%') then
    -- An entry's chat, or an update's. In capitals the number is another name, which no chat is read by: it's asked about all the same.
    about := regexp_match(new.thread_key, '^(card|draft):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(~.*)?$', 'i');
    if (about[1] = 'card' and exists (select 1 from public.cards c where c.id = about[2]::uuid and c.game_id is distinct from new.game_id))
       or (about[1] = 'draft' and exists (select 1 from public.drafts d where d.id = about[2]::uuid and d.game_id is distinct from new.game_id)) then
      raise exception 'That isn''t in this game.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.chat_place_check() from public, anon, authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  (select position('t in this game.' in p.prosrc) > 0 from pg_proc p where p.oid = 'public.chat_place_check()'::regprocedure)  as the_rule_is_there,
  (select p.prosecdef and p.proconfig @> array['search_path=public'] from pg_proc p where p.oid = 'public.chat_place_check()'::regprocedure) as it_runs_as_before,
  not has_function_privilege('anon', 'public.chat_place_check()', 'execute')
    and not has_function_privilege('authenticated', 'public.chat_place_check()', 'execute')                                              as nobody_calls_it,
  exists (select 1 from pg_trigger where tgname = 'chat_place_check' and tgrelid = 'public.chat_messages'::regclass and tgenabled = 'O')  as it_is_asked;
