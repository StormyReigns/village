-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.rebuild_counted_changes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  delete from public.counted_changes c where not exists (select 1 from public.drafts d where d.id = c.draft_id and public.change_counts(d));
  insert into public.counted_changes (draft_id, author_id, game_id, let_in_by, counted_at)
  select d.id, d.author_id, d.game_id, d.decided_by, coalesce(d.decided_at, d.created_at)
  from public.drafts d where d.status = 'stable' and public.change_counts(d)
  on conflict (draft_id) do update set author_id = excluded.author_id, game_id = excluded.game_id, let_in_by = excluded.let_in_by, counted_at = excluded.counted_at;
  select count(*) into n from public.counted_changes;
  return n;
end $function$;
