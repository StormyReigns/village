-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.count_put_back()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d public.drafts;
begin
  begin
    if tg_table_name = 'game_blocks' then
      for d in select x.* from public.drafts x where x.game_id = new.game_id and x.block_key = new.block_key and x.action = 'remove_block' and x.status = 'stable' loop
        perform public.count_one(d);
      end loop;
    elsif new.from_revision is null or exists (select 1 from public.card_revisions r where r.id = new.to_revision and r.draft_id is null and r.summary like 'Put back: %') then
      for d in select x.* from public.drafts x where x.status = 'stable'
               and (x.id in (select r.draft_id from public.card_revisions r where r.card_id = new.card_id) or (x.action = 'remove' and x.card_id = new.card_id)) loop
        perform public.count_one(d);
      end loop;
    end if;
  exception when others then
    raise warning 'Changes to % not looked at again: %', case when tg_table_name = 'game_blocks' then 'a Block' else 'an entry' end, sqlerrm;
  end;
  return null;
end $function$;
