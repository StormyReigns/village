-- Last changed by 20270118000000_my_play_links.sql
CREATE OR REPLACE FUNCTION public.my_links(g text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('a', ca.block_key || '.' || ca.slug, 'b', cb.block_key || '.' || cb.slug,
           'an', na.name, 'bn', nb.name, 'run', l.run)
           order by l.created_at, l.a, l.b, l.run), '[]'::jsonb)
  from public.player_links l
  join public.cards ca on ca.id = l.a
  join public.cards cb on cb.id = l.b
  cross join lateral (select r.content ->> 'name' as name from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
                      where p.card_id = l.a order by p.channel = 'stable' desc limit 1) na
  cross join lateral (select r.content ->> 'name' as name from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
                      where p.card_id = l.b order by p.channel = 'stable' desc limit 1) nb
  where l.profile_id = (select auth.uid()) and l.game_id = g
$function$;
