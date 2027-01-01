-- Last changed by 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.share_sheet(p_id uuid, on_off boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); s public.player_sheets%rowtype;
begin
  if me is null then raise exception 'Sign in to share your sheet.' using errcode = 'P0001'; end if;
  select * into s from public.player_sheets x where x.id = p_id and x.profile_id = me for update;
  if s.id is null then raise exception 'Save your sheet first.' using errcode = 'P0001'; end if;
  if coalesce(on_off, false) then
    if s.hidden_at is not null then raise exception 'A moderator took this sheet''s link down, so it can''t be shared.' using errcode = 'P0001'; end if;
    perform public.stop_if_muted(s.game_id);
    -- Only turning it on is counted, so nobody is ever kept from making theirs private.
    if not public.count_write('sheet_share', me, 60, interval '1 hour') then
      raise exception 'Slow down a little: try sharing again in a while.' using errcode = 'P0001';
    end if;
  end if;
  update public.player_sheets x set shared = coalesce(on_off, false) where x.id = p_id;
end $function$;
