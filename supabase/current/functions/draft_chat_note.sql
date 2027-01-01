-- Last changed by 20270114000000_delete_blocks.sql
-- Before that: 20261101120000_chat_reactions_system.sql, 20261120000000_remove_requests.sql, 20261220100000_limits.sql
CREATE OR REPLACE FUNCTION public.draft_chat_note()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  page text;
  thread text;
  gone boolean := new.action in ('remove', 'remove_block');
begin
  if new.status is not distinct from old.status or new.status not in ('stable', 'declined') then return new; end if;
  -- A note must never undo a publish: if writing it fails for any reason, it's skipped (and logged).
  begin
    select page_key into page from public.game_blocks where game_id = new.game_id and block_key = new.block_key;
    if new.action = 'remove_block' then page := coalesce(page, new.content #>> '{was,page}'); end if;
    thread := case when new.card_id is null then 'draft:' || new.id else 'card:' || new.card_id end;
    -- The note carries the moderator who decided (the Draft's author if unknown); the chat
    -- shows it as the Village's note, naming both the author and the moderator.
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (
      new.game_id,
      coalesce(new.decided_by, new.author_id),
      left(case
        when new.status = 'stable' and gone then coalesce(nullif(new.content ->> 'name', ''), new.title) || ' was removed from the app.'
        when new.status = 'stable' then new.title || ' is now in the app.'
        else new.title || ' was declined' || coalesce(': ' || new.decline_reason, '.') end, 4000),
      page, new.id, thread, 'system',
      jsonb_build_object(
        'type', case when new.status = 'stable' then 'published' else 'declined' end,
        'draft', new.id,
        'author', new.author_id,
        'before', new.base_revision_id,
        'isNew', old.card_id is null,
        'removed', gone,
        'reason', new.decline_reason));
  exception when others then
    raise warning 'Chat note for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
