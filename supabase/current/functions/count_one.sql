-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.count_one(d drafts)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare first_one boolean := false;
begin
  begin
    if not public.change_counts(d) then
      delete from public.counted_changes c where c.draft_id = d.id;
      return;
    end if;
    first_one := not public.counts_as_voter(d.author_id);
    insert into public.counted_changes (draft_id, author_id, game_id, let_in_by, counted_at)
    values (d.id, d.author_id, d.game_id, d.decided_by, coalesce(d.decided_at, now())) on conflict (draft_id) do nothing;
  exception when others then
    raise warning 'Change % not counted: %', d.id, sqlerrm;
    first_one := false;
  end;
  if first_one then perform public.launch_waiting(d.author_id); end if;
end $function$;
