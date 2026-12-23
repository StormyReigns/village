-- Pictures in the site forum and Village talk (docs/forums.md), and chat pictures that really delete.
-- Run by Matt 2026-12-22. Safe to run twice. Run after 20261222000000_chat_data.sql, in the SQL Editor.
-- Nothing on the site changes when it runs: the picture button outside a game is switched on in the app afterwards.
-- (If the app came first, sending a picture there would be refused with a message; nothing would break.)
--
--   Where they go     chat-images/_site/<you>/<file> and chat-images/_talk/<you>/<file>. A game's id can't have an
--                     underscore (games.id), so nobody can start a game that owns these folders and moderates them.
--   Uploading         the same rules as a game's: signed in, your own folder, 5 MB, pictures only, and the same 50 a
--                     day, counted together with game pictures. Only chat-images; guide and map pictures still need a game.
--   Poll choices      a choice's picture has to come from the folder of the place the poll is in.
--   Deleting          the person who uploaded it, or a Village moderator (is_moderator of a folder that isn't a game is
--                     true only for them).
--
-- The fix: deleting through the storage API also needs a rule that lets the person see the file, and there never was one.
-- So removing a chat message left its pictures reachable by their address, with no error, in every game. The new rule
-- shows a file's row only to who uploaded it and to moderators of its folder. Pictures still open by their address for
-- everyone, as before (the bucket is public), and nobody else can list them.

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'chat_messages' and column_name = 'scope')
     or to_regprocedure('public.count_write(text, uuid, integer, interval)') is null then
    raise exception 'Run 20261222000000_chat_data.sql first: this uses its scope.';
  end if;
end $$;

-- 1. Uploads: as in 20261220100000_limits.sql, plus the two folders outside a game -----------------------------------
create or replace function public.picture_upload_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me     uuid := auth.uid();
  folder text := split_part(new.name, '/', 1);
begin
  if new.bucket_id not in ('chat-images', 'guide-pictures', 'map-pictures') then return new; end if;
  if me is null then return new; end if;  -- the dashboard and the service key
  if not (new.bucket_id = 'chat-images' and folder in ('_site', '_talk'))
     and not exists (select 1 from public.games g where g.id = folder) then
    raise exception 'Pictures go in a game''s folder.' using errcode = 'P0001';
  end if;
  if not public.is_village_moderator() and not public.count_write('picture', me, 50, interval '1 day') then
    raise exception 'Slow down a little: 50 pictures a day at most. You can add more tomorrow.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.picture_upload_check() from public, anon, authenticated;

-- 2. Poll choices: as in 20261202000000_chat_polls.sql, except where the folder comes from ---------------------------
create or replace function public.chat_poll_check() returns trigger
language plpgsql set search_path = public as $$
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
end $$;

-- 3. Seeing a file's row, which deleting it needs --------------------------------------------------------------------
-- Guarded, because some test databases have no storage.
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "chat images: see to remove" on storage.objects';
    execute $p$create policy "chat images: see to remove" on storage.objects for select to authenticated
      using (bucket_id = 'chat-images' and ((storage.foldername(name))[2] = auth.uid()::text
        or public.is_moderator((storage.foldername(name))[1])))$p$;
  end if;
end $$;

-- Readout (every column should say true) ------------------------------------------------------------------------------
select
  position('_talk' in pg_get_functiondef('public.picture_upload_check()'::regprocedure)) > 0   as uploads_know_the_forums,
  position('new.scope' in pg_get_functiondef('public.chat_poll_check()'::regprocedure)) > 0    as polls_know_the_forums,
  exists (select 1 from pg_trigger where tgname = 'picture_upload_check'
          and tgrelid = to_regclass('storage.objects'))                                         as uploads_still_checked,
  exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
          and policyname = 'chat images: see to remove' and cmd = 'SELECT')                     as pictures_can_be_deleted,
  not has_function_privilege('anon', 'public.picture_upload_check()', 'execute')
    and not has_function_privilege('authenticated', 'public.picture_upload_check()', 'execute') as upload_check_is_internal,
  not exists (select 1 from public.games where id in ('_site', '_talk'))                        as folders_belong_to_no_game;
