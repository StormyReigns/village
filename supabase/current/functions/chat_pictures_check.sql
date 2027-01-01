-- Last changed by 20261231300000_safety_gaps.sql
CREATE OR REPLACE FUNCTION public.chat_pictures_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  folder text := coalesce(new.game_id, '_' || new.scope);  -- the game's, or _site or _talk (pictureFolder in src/lib/forum.ts)
  pic    jsonb;
  pth    text;
begin
  if new.attachments is null or auth.uid() is null then return new; end if;
  for pic in select value from jsonb_array_elements(new.attachments) loop
    pth := pic ->> 'path';
    if pth is null or char_length(pth) > 200 or split_part(pth, '/', 1) is distinct from folder
       or split_part(pth, '/', 2) is distinct from new.author_id::text
       or split_part(pth, '/', 3) !~ '^[0-9a-f-]{36}\.(webp|jpg|png|gif)$' or split_part(pth, '/', 4) <> '' then
      raise exception 'A picture has to be one you uploaded here.' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $function$;
