-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.change_stands(d drafts)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare card uuid; v record; was bigint; stands uuid[] := '{}'; at_version jsonb := '{}';
begin
  if d.action = 'remove' then
    return not exists (select 1 from public.pointer_events e where e.card_id = d.card_id and e.channel = 'stable' and e.from_revision is null
                       and e.created_at > coalesce(d.decided_at, d.created_at));
  elsif d.action = 'remove_block' then
    return not exists (select 1 from public.game_blocks b where b.game_id = d.game_id and b.block_key = d.block_key and b.page_key is not null)
      and not exists (select 1 from public.drafts x where x.game_id = d.game_id and x.block_key = d.block_key and x.action = 'remove_block'
                      and x.status = 'stable' and x.decided_at > d.decided_at);
  end if;
  select r.card_id into card from public.card_revisions r where r.draft_id = d.id order by r.id desc limit 1;
  if card is null or not exists (select 1 from public.card_revisions r where r.card_id = card and r.draft_id is null and r.summary like 'Put back: %') then
    return true;
  end if;
  -- The entry's versions in order, with the changes each one holds. A version put back holds what the one it copies held.
  for v in select r.id, r.content, r.draft_id, r.draft_id is null and coalesce(r.summary, '') like 'Put back: %' as back
           from public.card_revisions r where r.card_id = card order by r.id loop
    if v.back then
      select max(o.id) into was from public.card_revisions o where o.card_id = card and o.id < v.id and o.content = v.content;
      if was is not null then
        select coalesce(array_agg(x::uuid), '{}') into stands from jsonb_array_elements_text(at_version -> was::text) x;
      end if;
    elsif v.draft_id is not null then stands := stands || v.draft_id;
    end if;
    at_version := at_version || jsonb_build_object(v.id::text, to_jsonb(stands));
  end loop;
  return d.id = any (stands);
end $function$;
