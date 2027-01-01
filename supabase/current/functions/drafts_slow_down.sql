-- Last changed by 20270111000000_walkthroughs.sql
-- Before that: 20261220100000_limits.sql, 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.drafts_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.action = 'setup' then
    if octet_length(new.content::text) > 200000 then
      raise exception 'That setup is too big to send.' using errcode = 'P0001';
    end if;
  elsif octet_length(new.content::text) > public.draft_room(new.action, new.content) then
    raise exception 'That''s too long to send. Split it into smaller changes.' using errcode = 'P0001';
  end if;
  -- Batch rows keep their batch's limits; the SQL Editor and seeds (no one signed in) aren't counted.
  if new.batch_id is not null or auth.uid() is null then return new; end if;
  perform public.limit_hold('draft', new.author_id, new.game_id);
  return new;
end $function$;
