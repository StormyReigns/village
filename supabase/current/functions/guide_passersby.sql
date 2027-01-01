-- Last changed by 20270115000000_video_likes.sql
CREATE OR REPLACE FUNCTION public.guide_passersby(p_card uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.id
  from public.videos v
  join public.cards c on c.id = v.card_id
  join public.game_blocks b on b.game_id = c.game_id and b.block_key = c.block_key and b.type = 'guide'
  where v.card_id = p_card and v.status = 'live' and v.pinned is null
    and not exists (select 1 from public.card_revisions r join public.drafts d on d.id = r.draft_id
                    where r.card_id = c.id and d.status = 'stable' and d.author_id = v.added_by)
    and not exists (select 1 from public.moderators m where m.profile_id = v.added_by and (m.game_id is null or m.game_id = c.game_id))
    and not exists (select 1 from public.profiles p where p.id = v.added_by and p.is_founder)
$function$;
