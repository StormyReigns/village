-- Last changed by 20261231400000_pins_and_saves.sql
CREATE OR REPLACE FUNCTION public.pinned_posts_place()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  select m.scope, m.game_id into new.scope, new.game_id from public.chat_messages m where m.id = new.message_id;
  if new.key is not null and new.unpinned_at is null
     and (select count(*) from public.pinned_posts p where p.scope = new.scope and p.game_id is not distinct from new.game_id
            and p.unpinned_at is null) >= (select r.max_pins from public.forum_pin_rules() r) then
    new.unpinned_at := now();
  end if;
  return new;
end $function$;
