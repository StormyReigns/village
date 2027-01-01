-- Last changed by 20261231700000_faster_credit.sql
CREATE OR REPLACE FUNCTION public.credit_drafts(g text, who uuid DEFAULT NULL::uuid)
 RETURNS TABLE(draft_id uuid, game_id text, card_id uuid, author_id uuid, added boolean, live boolean, decided_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Each published Draft's version that's still in the entry's history, with the version just before it and the live one.
  with made as materialized (
    select d.id, d.game_id, r.card_id, d.author_id, d.decided_at, p.revision_id as rid, r.id as rev,
           (select max(b.id) from public.card_revisions b where b.card_id = r.card_id and b.id < r.id) as before_id
    from public.drafts d
    join public.card_revisions r on r.draft_id = d.id
    join public.card_pointers p on p.card_id = r.card_id and p.channel = 'stable' and r.id <= p.revision_id
    join public.cards c on c.id = r.card_id
    where d.status = 'stable' and d.author_id is not null
      and (g is null or c.game_id = g) and (who is null or d.author_id = who)
  ),
  -- Only the versions a fix is judged by, each taken apart once.
  parts as materialized (
    select r.id, public.entry_parts(r.content) as p from public.card_revisions r
    where r.id in (select rev from made where before_id is not null union select before_id from made where before_id is not null
                   union select rid from made where before_id is not null)
  )
  -- Two values that are the same as written are the same: part_value is asked only about the rest.
  select m.id, m.game_id, m.card_id, m.author_id, m.before_id is null as added,
         m.before_id is null or exists (
           select 1 from (select jsonb_object_keys(b.p) as k union select jsonb_object_keys(a.p)) ks
           where b.p -> ks.k is distinct from a.p -> ks.k
             and public.part_value(b.p -> ks.k) is distinct from public.part_value(a.p -> ks.k)
             and (n.p -> ks.k is not distinct from a.p -> ks.k or public.part_value(n.p -> ks.k) is not distinct from public.part_value(a.p -> ks.k))
         ) as live,
         m.decided_at
  from made m
  left join parts a on a.id = m.rev
  left join parts b on b.id = m.before_id
  left join parts n on n.id = m.rid
$function$;
