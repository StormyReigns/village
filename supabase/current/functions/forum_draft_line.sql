-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.forum_draft_line()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    perform public.forum_win(new, 'draft:' || new.id);
    if new.action = 'edit' then perform public.forum_milestone(new.game_id, new.author_id); end if;
    perform public.post_forum_lines(new.game_id);
  exception when others then
    raise warning 'Forum line for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
