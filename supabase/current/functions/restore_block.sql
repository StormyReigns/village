-- Last changed by 20270114000000_delete_blocks.sql
CREATE OR REPLACE FUNCTION public.restore_block(draft uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d     public.drafts;
  b     public.game_blocks;
  pkey  text;
  other text;
begin
  select * into d from public.drafts where id = draft;
  if d.id is null or d.action <> 'remove_block' then raise exception 'That didn''t delete a Block.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not public.is_moderator(d.game_id) then
    raise exception 'Only this game''s moderators can bring a Block back.' using errcode = 'P0001';
  end if;
  if d.status <> 'stable' then raise exception 'That Block was never deleted.' using errcode = 'P0001'; end if;
  select * into b from public.game_blocks where game_id = d.game_id and block_key = d.block_key for update;
  if b.block_key is null then raise exception 'That Block is gone for good.' using errcode = 'P0001'; end if;
  if b.page_key is not null then raise exception 'That Block is already back in the app.' using errcode = 'P0001'; end if;
  pkey := d.content #>> '{was,page}';
  if pkey is null or not exists (select 1 from public.app_pages where game_id = d.game_id and page_key = pkey) then
    raise exception 'The Page it was on isn''t in the app any more.' using errcode = 'P0001';
  end if;
  if b.type = 'planner' and b.plan_setup -> 'sheets' = 'true'::jsonb and nullif(b.plan_setup ->> 'roster', '') is null then
    other := public.sheets_block(d.game_id);
    if other is not null then raise exception 'This game has sheets already, in %.', other using errcode = 'P0001'; end if;
  end if;

  update public.game_blocks set page_key = pkey where game_id = d.game_id and block_key = d.block_key;

  -- The chat note must never undo bringing it back.
  begin
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (d.game_id, auth.uid(), left(coalesce(b.title, b.block_key) || ' is back in the app.', 4000), pkey, d.id, 'draft:' || d.id, 'system',
      jsonb_build_object('type', 'published', 'draft', d.id, 'author', d.author_id, 'before', null, 'isNew', false, 'restored', true, 'reason', null));
  exception when others then
    raise warning 'Chat note for bringing back Block % skipped: %', d.block_key, sqlerrm;
  end;
end $function$;
