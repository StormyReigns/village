-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.change_counts(d drafts)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select d.status = 'stable' and d.decided_by is not null and d.decided_by <> d.author_id and not public.is_seed(d.author_id)
    and public.could_let_in(d.decided_by, d.game_id, coalesce(d.decided_at, now()))
    and not exists (select 1 from public.draft_batches b where b.id = d.batch_id and b.undone_at is not null)
    and public.change_stands(d)
$function$;
