-- Last changed by 20261230100000_mutes.sql
CREATE OR REPLACE FUNCTION public.not_muted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb; g text;
begin
  if auth.uid() is null then return new; end if;
  r := to_jsonb(new);
  -- Notes the site writes itself (published, withdrawn) aren't someone talking.
  if tg_table_name = 'chat_messages' and r ->> 'kind' <> 'chat' then return new; end if;
  g := case tg_table_name
    when 'draft_votes'     then (select d.game_id from public.drafts d where d.id = (r ->> 'draft_id')::uuid)
    when 'batch_votes'     then (select b.game_id from public.draft_batches b where b.id = (r ->> 'batch_id')::uuid)
    when 'video_votes'     then (select v.game_id from public.videos v where v.id = (r ->> 'video_id')::uuid)
    when 'community_votes' then (select c.game_id from public.communities c where c.id = (r ->> 'community_id')::uuid)
    when 'objects'         then split_part(r ->> 'name', '/', 1)   -- a picture, in its game's folder
    else r ->> 'game_id' end;                                      -- none (a new game, a name): only a mute everywhere counts
  perform public.stop_if_muted(g);
  return new;
end $function$;
