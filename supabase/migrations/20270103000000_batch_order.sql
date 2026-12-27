-- A pasted sheet keeps its order (Matt, 2026-12-27).
--
-- ship_batch() publishes a batch's rows by created_at, then id. Every row of a batch had the same created_at (now() is one
-- moment for the whole call), so the order fell to the random ids: Pokopia's 13 guides came out shuffled. send_batch() now
-- dates each row a millionth of a second after the one above it, so sorting by date is the sheet's order.
--
-- Two parts:
-- 1. send_batch(): the counter "k" and the created_at it sets. The rest is as in 20270102000000_batches_for_moderators.sql,
--    which is what the live site runs (compared 2026-12-27). ship_batch() doesn't change. Batches already sent keep their dates.
-- 2. Pokopia's 13 guides go in story order (their cards' position, nothing else). A game without them is untouched.
--
-- Run after 20270102000000. Safe to run twice. Running 20270102000000 again would bring the shuffling back.
-- The app shows the new order after the next publish in Pokopia, or within a few hours.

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
  k     int := 0; -- which row of the sheet this is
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
    k := k + 1;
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

    insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, source, theory, author_id, status, batch_id, created_at)
    values (g, block, card, case when card is null then null else rev end, 'fact', name, r -> 'content',
            left(coalesce(nullif(trim(r ->> 'source'), ''), trim(source)), 300),
            coalesce(r -> 'content' ->> 'flag', '') = 'unconfirmed', me, 'open', bid,
            now() + k * interval '1 microsecond')
    returning id into did;
    insert into public.draft_credits (draft_id, profile_id, role) values (did, me, 'author');
  end loop;
  return bid;
end $$;
revoke execute on function public.send_batch(text, text, text, text, jsonb) from public, anon;
grant execute on function public.send_batch(text, text, text, text, jsonb) to authenticated;

-- The 13 guides, in story order ---------------------------------------------------------------------------------------------
update public.cards c set position = v.at
from (values
  ('nothing-s-happening-what-is-it-waiting-for', 0),
  ('raise-the-environment-level', 1),
  ('rebuild-a-pok-mon-center', 2),
  ('who-teaches-which-move', 3),
  ('the-rocks-around-onix-won-t-break', 4),
  ('bleak-beach-or-rocky-ridges-first', 5),
  ('turn-the-pc-on-in-bleak-beach', 6),
  ('get-the-brightness-to-100', 7),
  ('turn-the-pc-on-in-rocky-ridges', 8),
  ('get-the-mood-to-100', 9),
  ('reach-the-tower-in-the-sky', 10),
  ('rebuild-the-huge-building-floor-by-floor', 11),
  ('what-the-tower-on-the-beach-wants', 12)
) as v(slug, at)
where c.game_id = 'pokopia' and c.block_key = 'story-help' and c.slug = v.slug and c.position is distinct from v.at;

-- Readout (every column should say true) ---------------------------------------------------------------------------------------
select
  position('interval ''1 microsecond''' in pg_get_functiondef(f)) > 0                        as rows_keep_the_sheets_order,
  position('n >= 3 and not public.is_village_moderator()' in pg_get_functiondef(f)) > 0      as limits_unchanged,
  has_function_privilege('authenticated', f, 'execute')
    and not has_function_privilege('anon', f, 'execute')                                     as signed_in_only,
  (select count(*) = 13 and min(c.slug) filter (where c.position = 0) = 'nothing-s-happening-what-is-it-waiting-for'
      and min(c.slug) filter (where c.position = 12) = 'what-the-tower-on-the-beach-wants'
      and count(distinct c.position) = 13
   from public.cards c where c.game_id = 'pokopia' and c.block_key = 'story-help' and c.position < 13)  as guides_in_story_order
from (select 'public.send_batch(text, text, text, text, jsonb)'::regprocedure as f) x;
