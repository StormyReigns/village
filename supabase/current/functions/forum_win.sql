-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.forum_win(d drafts, p_ref text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  was   jsonb;
  live  jsonb;
  parts jsonb;
  name  text;
  fresh boolean;
begin
  if d.action = 'edit' then
    fresh := d.base_revision_id is null;
    select r.content into live from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
    where p.card_id = d.card_id and p.channel = 'stable';
    name := case when coalesce(live ->> 'spoiler', '') = 'true' then 'A spoiler entry' else coalesce(nullif(live ->> 'name', ''), d.title) end;
    if not fresh then
      select r.content into was from public.card_revisions r where r.id = d.base_revision_id;
      select jsonb_agg(x.k order by x.k) into parts from (
        select k from (select jsonb_object_keys(public.entry_parts(was)) as k union select jsonb_object_keys(public.entry_parts(d.content))) a
        where k not in ('order', 'wiki', 'spoiler', 'flag', 'source')
          and public.part_value(public.entry_parts(was) -> k) is distinct from public.part_value(public.entry_parts(d.content) -> k)
        limit 40) x;
    end if;
  else
    fresh := d.action <> 'setup';
    select b.title into name from public.game_blocks b where b.game_id = d.game_id and b.block_key = d.block_key;
  end if;
  insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
  values (d.game_id, 'win', p_ref, d.author_id, left(coalesce(name, d.title) || ' went live.', 4000),
          jsonb_build_object('type', 'win', 'draft', d.id, 'action', d.action, 'isNew', fresh,
                             'parts', coalesce(parts, '[]'::jsonb), 'builders', public.forum_line_builders(array[d.id])))
  on conflict on constraint forum_lines_once do nothing;
end $function$;
