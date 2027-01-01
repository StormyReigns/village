-- Last changed by 20270111000000_walkthroughs.sql
-- Before that: 20261220200000_own_drafts.sql
CREATE OR REPLACE FUNCTION public.own_draft(d uuid, what text, new_content jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  dr public.drafts%rowtype;
  nm text;
  page text;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into dr from public.drafts where id = d for update;
  if dr.id is null then raise exception 'That update no longer exists.' using errcode = 'P0001'; end if;
  if dr.author_id is distinct from me then
    raise exception 'Only the player who sent this update can change it.' using errcode = 'P0001';
  end if;
  if dr.status not in ('checking', 'open') or dr.decided_by is not null then
    raise exception 'This update has already been decided.' using errcode = 'P0001';
  end if;
  if dr.batch_id is not null then
    raise exception 'This update came in a sheet. Change the sheet instead.' using errcode = 'P0001';
  end if;
  select page_key into page from public.game_blocks where game_id = dr.game_id and block_key = dr.block_key;

  if what = 'withdraw' then
    update public.drafts set status = 'withdrawn', decided_by = me, decided_at = now(), decline_reason = null where id = d;
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (dr.game_id, me, left(dr.title || ' was withdrawn by its author.', 4000), page, d,
      case when dr.card_id is null then 'draft:' || d else 'card:' || dr.card_id end, 'system',
      jsonb_build_object('type', 'withdrawn', 'draft', d, 'author', me));

  elsif what = 'replace' then
    if dr.action <> 'edit' then
      raise exception 'Only a fix or a new entry can be replaced.' using errcode = 'P0001';
    end if;
    if new_content is null or jsonb_typeof(new_content) <> 'object' then
      raise exception 'Send the new version.' using errcode = 'P0001';
    end if;
    nm := btrim(coalesce(new_content ->> 'name', ''));
    if char_length(nm) not between 1 and 120 then
      raise exception 'Names can be 1 to 120 characters.' using errcode = 'P0001';
    end if;
    if octet_length(new_content::text) > public.draft_room(dr.action, new_content) then
      raise exception 'That''s too long to send. Split it into smaller changes.' using errcode = 'P0001';
    end if;
    if not public.is_village_moderator() and not public.count_write('draft_replace', me, 300, interval '1 day') then
      raise exception 'That''s a lot of changes for one day. You can send more tomorrow.' using errcode = 'P0001';
    end if;
    -- The same Draft and talk, on the version it was written on (base_revision_id is left as it is).
    update public.drafts set content = new_content, title = nm, theory = coalesce(new_content ->> 'flag', '') = 'unconfirmed' where id = d;
    -- Votes were on the old version.
    delete from public.draft_votes where draft_id = d;
    delete from public.draft_shows where draft_id = d and player_id <> me;
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (dr.game_id, me, left(nm || ': its author sent a new version. Checks so far were cleared.', 4000), page, d,
      case when dr.card_id is null then 'draft:' || d else 'card:' || dr.card_id end, 'system',
      -- The version it replaces stays in the talk, so what was said about it still makes sense.
      jsonb_build_object('type', 'replaced', 'draft', d, 'author', me, 'was', dr.content));

  else
    raise exception 'Say withdraw or replace.' using errcode = 'P0001';
  end if;
end $function$;
