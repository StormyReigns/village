-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.create_unique_tier_list(g text, b text, t text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); list uuid; name text := btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g'));
begin
  if me is null then raise exception 'Sign in to make a list of your own.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_blocks where game_id = g and block_key = b and type = 'tierlist') then
    raise exception 'That tier list isn''t in the app.' using errcode = 'P0001';
  end if;
  if char_length(name) not between 1 and 40 then raise exception 'Give it a title of up to 40 characters.' using errcode = 'P0001'; end if;
  if (select count(*) from public.tier_lists where game_id = g and block_key = b and profile_id = me and kind = 'unique') >= 20 then
    raise exception 'That''s 20 lists here already. Delete one to start another.' using errcode = 'P0001';
  end if;
  perform public.tier_slow_down(me);
  insert into public.tier_lists (game_id, block_key, profile_id, kind, title) values (g, b, me, 'unique', name) returning id into list;
  return list;
end $function$;
