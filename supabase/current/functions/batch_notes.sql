-- Last changed by 20261220100000_limits.sql
-- Before that: 20261112000000_draft_batches.sql
CREATE OR REPLACE FUNCTION public.batch_notes(b draft_batches, shipped integer, aside integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  page text;
  who  text;
  href text;
  line text;
  gtitle text;
begin
  select page_key into page from public.game_blocks where game_id = b.game_id and block_key = b.block_key;
  select title into gtitle from public.games where id = b.game_id;
  -- Notes must never undo a decision: if writing one fails, it's skipped (and logged).
  begin
    insert into public.chat_messages (game_id, author_id, body, block_key, thread_key, kind, event)
    values (b.game_id, coalesce(b.decided_by, b.author_id),
      left(case when b.status = 'stable' then b.title || ' is now in the app.'
                else b.title || ' was declined' || coalesce(': ' || b.decline_reason, '.') end, 4000),
      page, 'block:' || b.block_key, 'system',
      jsonb_build_object('type', case when b.status = 'stable' then 'batch_published' else 'batch_declined' end,
        'batch', b.id, 'author', b.author_id, 'shipped', shipped, 'aside', aside, 'reason', b.decline_reason));
  exception when others then
    raise warning 'Chat note for batch % skipped: %', b.id, sqlerrm;
  end;
  begin
    insert into public.inbox (profile_id, game_id, type, payload)
    values (b.author_id, b.game_id, case when b.status = 'stable' then 'batch_published' else 'batch_declined' end,
      jsonb_build_object('batch', b.id,
        'title', case when b.status = 'stable' then b.title || ' is in the ' || coalesce(gtitle, 'game') || ' app'
                      else b.title || ' wasn''t published' end,
        'body', case when b.status <> 'stable' then coalesce(b.decline_reason, '')
                     when aside > 0 then shipped || ' published. ' || aside || ' set aside as Drafts of their own, because those entries changed since you sent them or couldn''t be published.'
                     else 'Thanks for filling in ' || shipped || ' entries.' end,
        'href', '/g/' || b.game_id || '/workshop'));
  exception when others then
    raise warning 'Inbox note for batch % skipped: %', b.id, sqlerrm;
  end;
  -- Discord: one line for the batch, when the game's server takes "New in the app".
  if b.status = 'stable' and shipped > 0 then
    begin
      if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'discord_hooks')
         and exists (select 1 from public.discord_hooks h where h.game_id = b.game_id and h.status = 'ok' and 'published' = any(h.kinds)) then
        select coalesce(nullif(pr.display_name, ''), pr.username) into who from public.profiles pr where pr.id = b.author_id;
        href := public.village_url() || '/g/' || b.game_id || coalesce('/' || page || '/' || b.block_key, '');
        line := '• [' || public.discord_safe(b.title) || '](' || href || ') · found by ' || public.discord_safe(coalesce(who, 'a villager'), 40);
        insert into public.discord_outbox (game_id, kind, line, ref_id) values (b.game_id, 'published', line, b.id)
        on conflict do nothing;
      end if;
    exception when others then
      raise warning 'Discord line for batch % skipped: %', b.id, sqlerrm;
    end;
  end if;
end $function$;
