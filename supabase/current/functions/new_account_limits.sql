-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261231300000_safety_gaps.sql
CREATE OR REPLACE FUNCTION public.new_account_limits()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); joined timestamptz;
begin
  if me is null then return new; end if;  -- the SQL Editor and seeds
  if tg_table_name = 'game_votes' and public.is_new_account(me) then
    select created_at into joined from public.profiles where id = me;
    raise exception 'Your account is new, so you can vote for a game from % UTC.',
      to_char((joined + interval '2 days') at time zone 'UTC', 'FMDD Mon, HH24:MI') using errcode = 'P0001';
  end if;
  return new;
end $function$;
