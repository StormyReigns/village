-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.forum_milestone(g text, who uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  n   int;
  top int;
begin
  select count(*) into n from public.card_pointers p join public.cards c on c.id = p.card_id
  where c.game_id = g and p.channel = 'stable';
  select max(m) into top from public.forum_line_rules() r, unnest(r.milestones) m where m <= n;
  if top is null or exists (select 1 from public.forum_lines w where w.game_id = g and w.kind = 'milestone' and w.ref::int >= top) then return; end if;
  insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
  values (g, 'milestone', top::text, who, top || ' entries are live.', jsonb_build_object('type', 'milestone', 'count', top))
  on conflict on constraint forum_lines_once do nothing;
end $function$;
