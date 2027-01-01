-- Last changed by 20261118000000_planner_share.sql
CREATE OR REPLACE FUNCTION public.share_party_plan(g text, b text, r text, on_off boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare plan_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to share your party.' using errcode = 'P0001'; end if;
  update public.party_plans set shared = coalesce(on_off, false)
  where game_id = g and block_key = b and route = coalesce(r, '') and profile_id = auth.uid()
  returning id into plan_id;
  if plan_id is null then raise exception 'Save your party first.' using errcode = 'P0001'; end if;
  return plan_id;
end $function$;
