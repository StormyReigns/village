-- Last changed by 20261111120000_communities.sql
CREATE OR REPLACE FUNCTION public.remove_community(c uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare lst public.communities;
begin
  select * into lst from public.communities where id = c for update;
  if lst.id is null then raise exception 'That listing no longer exists.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not (public.is_moderator(lst.game_id) or lst.listed_by = auth.uid()) then
    raise exception 'Only a moderator or whoever listed it can take it down.' using errcode = 'P0001';
  end if;
  update public.communities set status = 'removed', decided_by = auth.uid(), decided_at = now() where id = c;
  update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
  where community_id = c and status = 'open';
end $function$;
