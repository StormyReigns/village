-- Last changed by 20270108000000_map_overlay.sql
-- Before that: 20270107000000_my_map.sql
CREATE OR REPLACE FUNCTION public.share_my_map(g text, on_off boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); made uuid;
begin
  if me is null then raise exception 'Sign in to share your map.' using errcode = 'P0001'; end if;
  if coalesce(on_off, false) then
    if not public.my_map_on(g) then
      raise exception 'My map isn''t on for this game.' using errcode = 'P0001';
    end if;
    perform public.stop_if_muted(g);
    -- Only turning it on is counted, so nobody is ever kept from making theirs private.
    if not public.count_write('my_map_share', me, 60, interval '1 hour') then
      raise exception 'Slow down a little: try sharing again in a while.' using errcode = 'P0001';
    end if;
  end if;
  update public.player_maps m set shared = coalesce(on_off, false) where m.game_id = g and m.profile_id = me returning m.id into made;
  if made is null then raise exception 'Put a pin on your map first.' using errcode = 'P0001'; end if;
  return made;
end $function$;
