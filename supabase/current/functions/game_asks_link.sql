-- Last changed by 20261221000000_game_asks.sql
CREATE OR REPLACE FUNCTION public.game_asks_link()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    update public.game_asks set game_id = new.id
    where game_id is null and name_key in (public.game_name_key(new.title), public.game_name_key(new.short_title));
  exception when others then
    -- Never fail starting a game: the asks just stay in Most wanted until a moderator tidies them.
    raise warning 'Asks for % not linked to the new game: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
