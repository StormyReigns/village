-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261220100000_limits.sql, 20261223000000_forum_pictures.sql
CREATE OR REPLACE FUNCTION public.picture_upload_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me     uuid := auth.uid();
  folder text := split_part(new.name, '/', 1);
  g      text;
begin
  if new.bucket_id not in ('chat-images', 'guide-pictures', 'map-pictures') then return new; end if;
  if me is null then return new; end if;  -- the dashboard and the service key
  if not (new.bucket_id = 'chat-images' and folder in ('_site', '_talk')) then
    select x.id into g from public.games x where x.id = folder;
    if g is null then raise exception 'Pictures go in a game''s folder.' using errcode = 'P0001'; end if;
  end if;
  perform public.limit_hold('picture', me, g);
  -- Counted here, so taking a picture away doesn't make room for another.
  delete from public.write_log w where w.who = me and w.kind = 'picture' and w.at < now() - interval '1 day';
  insert into public.write_log (who, kind, game_id) values (me, 'picture', g);
  return new;
end $function$;
