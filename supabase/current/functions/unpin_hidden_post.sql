-- Last changed by 20261231400000_pins_and_saves.sql
CREATE OR REPLACE FUNCTION public.unpin_hidden_post()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update public.pinned_posts set unpinned_at = now() where message_id = new.id and unpinned_at is null;
  return new;
end $function$;
