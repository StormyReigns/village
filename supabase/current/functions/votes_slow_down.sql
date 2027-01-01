-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261220100000_limits.sql
CREATE OR REPLACE FUNCTION public.votes_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if current_setting('village.vote_counted', true) = tg_table_name then
      perform set_config('village.vote_counted', '', true);
      return new;
    end if;
    if new.value is not distinct from old.value then return new; end if;
  end if;
  perform public.limit_votes(tg_table_name, new.voter_id);
  if tg_op = 'INSERT' then perform set_config('village.vote_counted', tg_table_name, true); end if;
  return new;
end $function$;
