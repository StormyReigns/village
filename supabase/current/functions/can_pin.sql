-- Last changed by 20261231400000_pins_and_saves.sql
CREATE OR REPLACE FUNCTION public.can_pin(p_scope text, p_game text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  r  record;
begin
  if me is null or not coalesce(public.chat_place_ok(p_scope, p_game), false) then return false; end if;
  if public.runs_village(me) or public.is_moderator(p_game) then return true; end if;
  if p_scope <> 'game' then return false; end if;
  select * into r from public.forum_pin_rules();
  return exists (
    select 1 from (
      select b.profile_id, b.entries + b.fixes as live,
             rank() over (order by b.entries + b.fixes + 2 * (b.confirmed + b.answers + b.helpful) desc, b.entries + b.fixes desc) as place
      from public.builder_credit(p_game) b
    ) t where t.profile_id = me and t.live >= r.min_live and t.place <= r.top_builders);
end $function$;
