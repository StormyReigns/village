-- Last changed by 20261109120000_tier_lists_submit.sql
-- Before that: 20261109000000_tier_lists.sql
CREATE OR REPLACE FUNCTION public.share_tier_list(g text, b text, on_off boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare list uuid;
begin
  update public.tier_lists set shared = on_off
  where game_id = g and block_key = b and profile_id = auth.uid() and kind = 'main' returning id into list;
  if list is null then raise exception 'Save your list first.' using errcode = 'P0001'; end if;
  return list;
end $function$;

-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.share_tier_list(l uuid, on_off boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update public.tier_lists set shared = on_off where id = l and profile_id = auth.uid() and kind in ('main', 'unique');
  if not found then raise exception 'Save your list first.' using errcode = 'P0001'; end if;
  return l;
end $function$;
