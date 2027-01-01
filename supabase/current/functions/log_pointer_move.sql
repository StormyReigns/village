-- Last changed by 20261020000000_init.sql
CREATE OR REPLACE FUNCTION public.log_pointer_move()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.pointer_events (card_id, channel, from_revision, to_revision, actor)
  values (new.card_id, new.channel,
          case when tg_op = 'UPDATE' then old.revision_id end,
          new.revision_id, new.updated_by);
  return new;
end $function$;
