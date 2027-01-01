-- Last changed by 20261111120000_communities.sql
CREATE OR REPLACE FUNCTION public.decide_community(c uuid, approve boolean, reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare lst public.communities; title text;
begin
  select * into lst from public.communities where id = c for update;
  if lst.id is null then raise exception 'That listing no longer exists.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not public.is_moderator(lst.game_id) then
    raise exception 'Only this game''s moderators can approve listings.' using errcode = 'P0001';
  end if;
  if lst.status <> 'waiting' then raise exception 'This listing has already been decided.' using errcode = 'P0001'; end if;
  if not approve and char_length(trim(coalesce(reason, ''))) < 3 then
    raise exception 'Say in a few words why, so they know what would get it in.' using errcode = 'P0001';
  end if;

  update public.communities
  set status = case when approve then 'live' else 'declined' end, decided_by = auth.uid(), decided_at = now(),
      decline_reason = case when approve then null else left(trim(reason), 300) end
  where id = c;

  select g.title into title from public.games g where g.id = lst.game_id;
  insert into public.inbox (profile_id, game_id, type, payload)
  values (lst.listed_by, lst.game_id, case when approve then 'community_live' else 'community_declined' end,
    jsonb_build_object(
      'community', lst.id,
      'title', case when approve then coalesce(lst.name, 'Your community') || ' is listed on ' || title
                    else coalesce(lst.name, 'Your community') || ' wasn''t listed' end,
      'body', case when approve then 'Players can find it on the game''s home now.' else left(trim(reason), 300) end,
      'href', '/g/' || lst.game_id));
end $function$;
