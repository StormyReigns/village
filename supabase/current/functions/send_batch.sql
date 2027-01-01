-- Last changed by 20270111000000_walkthroughs.sql
-- Before that: 20261112000000_draft_batches.sql, 20261117120000_no_hourly_draft_limit.sql, 20270102000000_batches_for_moderators.sql, 20270103000000_batch_order.sql, 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.send_batch(g text, block text, title text, source text, rows jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me    uuid := auth.uid();
  bid   uuid;
  r     jsonb;
  name  text;
  card  uuid;
  rev   bigint;
  did   uuid;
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

  perform public.limit_hold('batch', me, g);

  insert into public.draft_batches (game_id, block_key, title, source, author_id)
  values (g, block, left(trim(title), 160), left(trim(source), 300), me)
  returning id into bid;

  for r in select * from jsonb_array_elements(rows) loop
    k := k + 1;
    if jsonb_typeof(r -> 'content') <> 'object' then
      raise exception 'A row is missing its content.' using errcode = 'P0001';
    end if;
    if octet_length((r -> 'content')::text) > public.draft_room('edit', r -> 'content') then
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
end $function$;
