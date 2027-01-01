-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.forum_batch_line()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  ids uuid[];
  d   public.drafts;
begin
  begin
    select array_agg(x.id) into ids from public.drafts x where x.batch_id = new.id and x.status = 'stable';
    if ids is null then return new; end if;
    if cardinality(ids) = 1 then
      select * into d from public.drafts where id = ids[1];
      perform public.forum_win(d, 'batch:' || new.id);
    else
      insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
      values (new.game_id, 'win', 'batch:' || new.id, new.author_id, cardinality(ids) || ' entries went live.',
              jsonb_build_object('type', 'win', 'batch', new.id, 'block', new.block_key, 'count', cardinality(ids),
                                 'builders', public.forum_line_builders(ids)))
      on conflict on constraint forum_lines_once do nothing;
    end if;
    perform public.forum_milestone(new.game_id, new.author_id);
    perform public.post_forum_lines(new.game_id);
  exception when others then
    raise warning 'Forum line for batch % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
