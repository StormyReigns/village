-- Last changed by 20261223000000_forum_pictures.sql
-- Before that: 20261202000000_chat_polls.sql
CREATE OR REPLACE FUNCTION public.chat_poll_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  opt jsonb;
  lbl text;
  img jsonb;
  pth text;
  ends timestamptz;
  tidy jsonb := '[]'::jsonb;
  folder text := coalesce(new.game_id, '_' || new.scope);  -- the game's, or _site or _talk
begin
  if new.poll is null or current_user not in ('anon', 'authenticated') then return new; end if;
  if char_length(btrim(new.body)) = 0 then
    raise exception 'A poll needs a question.' using errcode = 'P0001';
  end if;
  for opt in select value from jsonb_array_elements(new.poll -> 'options') loop
    lbl := btrim(coalesce(opt ->> 'label', ''));
    if char_length(lbl) not between 1 and 80 then
      raise exception 'Each choice needs a short name (80 letters at most).' using errcode = 'P0001';
    end if;
    img := opt -> 'image';
    if img is not null and jsonb_typeof(img) <> 'null' then
      pth := img ->> 'path';
      if pth is null or pth like '%..%' or split_part(pth, '/', 1) is distinct from folder
         or split_part(pth, '/', 2) <> new.author_id::text or split_part(pth, '/', 3) = '' then
        raise exception 'A choice''s picture has to be one you uploaded here.' using errcode = 'P0001';
      end if;
      tidy := tidy || jsonb_build_array(jsonb_build_object('label', lbl, 'image',
        jsonb_build_object('path', pth, 'w', coalesce((img ->> 'w')::int, 0), 'h', coalesce((img ->> 'h')::int, 0))));
    else
      tidy := tidy || jsonb_build_array(jsonb_build_object('label', lbl));
    end if;
  end loop;
  begin
    ends := (new.poll ->> 'ends_at')::timestamptz;
  exception when others then
    raise warning 'chat_poll_check: an end time that isn''t one (%), so a day is used', sqlerrm;
    ends := now() + interval '1 day';
  end;
  ends := least(greatest(ends, now() + interval '1 minute'), now() + interval '3 days');
  new.poll := jsonb_build_object('options', tidy, 'ends_at', to_jsonb(ends));
  return new;
end $function$;
