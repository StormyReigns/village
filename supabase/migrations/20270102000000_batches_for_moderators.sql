-- The Admin and ArchMods skip the 3-batches-a-day limit (Matt, 2026-12-26), the way they already skip the daily count on
-- Drafts and pictures (20261220100000_limits.sql). Everyone else keeps it, a game's own mods included. The other rules
-- stay for all: signed in, 200 rows at most, 20 KB a row, a source, real entries.
--
-- One line changes in send_batch(): "and not public.is_village_moderator()". The rest is as in
-- 20261117120000_no_hourly_draft_limit.sql, which is what the live site runs (compared 2026-12-26).
--
-- Run after 20270101000000_mod_team.sql. Safe to run twice. Running 20261117120000 again would bring the limit back.

create or replace function public.send_batch(g text, block text, title text, source text, rows jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me    uuid := auth.uid();
  bid   uuid;
  r     jsonb;
  name  text;
  card  uuid;
  rev   bigint;
  did   uuid;
  n     int;
  cards uuid[] := '{}';
begin
  if me is null then raise exception 'Sign in to send a batch.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_blocks b where b.game_id = g and b.block_key = block) then
    raise exception 'That Block doesn''t exist.' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(source, ''))) < 3 then
    raise exception 'Say where the sheet is from, so it can be credited.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) = 0 then
    raise exception 'There are no rows to send.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(rows) > 200 then
    raise exception 'A batch holds 200 rows at most. Send the rest as another batch.' using errcode = 'P0001';
  end if;

  select count(*) into n from public.draft_batches where author_id = me and created_at > now() - interval '1 day';
  if n >= 3 and not public.is_village_moderator() then raise exception 'Slow down a little: 3 batches a day at most.' using errcode = 'P0001'; end if;

  insert into public.draft_batches (game_id, block_key, title, source, author_id)
  values (g, block, left(trim(title), 160), left(trim(source), 300), me)
  returning id into bid;

  for r in select * from jsonb_array_elements(rows) loop
    if jsonb_typeof(r -> 'content') <> 'object' then
      raise exception 'A row is missing its content.' using errcode = 'P0001';
    end if;
    if octet_length((r -> 'content')::text) > 20000 then
      raise exception 'A row is too long to send.' using errcode = 'P0001';
    end if;
    name := trim(coalesce(r -> 'content' ->> 'name', ''));
    if char_length(name) not between 1 and 120 then
      raise exception 'Every row needs a name of 1 to 120 characters ("%").', left(name, 40) using errcode = 'P0001';
    end if;
    card := nullif(r ->> 'card', '')::uuid;
    rev := nullif(r ->> 'revision', '')::bigint;
    if card is not null then
      if not exists (select 1 from public.cards c where c.id = card and c.game_id = g and c.block_key = block) then
        raise exception '"%" points at an entry that isn''t in this Block.', left(name, 40) using errcode = 'P0001';
      end if;
      if rev is null or not exists (select 1 from public.card_revisions cr where cr.id = rev and cr.card_id = card) then
        raise exception '"%" needs the version it was based on.', left(name, 40) using errcode = 'P0001';
      end if;
      if card = any(cards) then
        raise exception 'Two rows change the same entry ("%").', left(name, 40) using errcode = 'P0001';
      end if;
      cards := cards || card;
    end if;

    insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, source, theory, author_id, status, batch_id)
    values (g, block, card, case when card is null then null else rev end, 'fact', name, r -> 'content',
            left(coalesce(nullif(trim(r ->> 'source'), ''), trim(source)), 300),
            coalesce(r -> 'content' ->> 'flag', '') = 'unconfirmed', me, 'open', bid)
    returning id into did;
    insert into public.draft_credits (draft_id, profile_id, role) values (did, me, 'author');
  end loop;
  return bid;
end $$;
revoke execute on function public.send_batch(text, text, text, text, jsonb) from public, anon;
grant execute on function public.send_batch(text, text, text, text, jsonb) to authenticated;

-- Readout (every column should say true) ---------------------------------------------------------------------------------------
select
  position('n >= 3 and not public.is_village_moderator()' in pg_get_functiondef(f)) > 0      as moderators_skip_the_limit,
  position('3 batches a day at most' in pg_get_functiondef(f)) > 0                           as players_keep_the_limit,
  position('A batch holds 200 rows at most' in pg_get_functiondef(f)) > 0                    as still_200_rows,
  has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')                                     as signed_in_only
from (select 'public.send_batch(text, text, text, text, jsonb)'::regprocedure as f) x;
