-- Last changed by 20270124000000_one_name_each.sql
-- Before that: 20261020000000_init.sql, 20261021000000_workshop_live.sql, 20261230200000_account_checks.sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  nm     text;
  pic    text := new.raw_user_meta_data ->> 'avatar_url';
  handle text := 'villager_' || substr(replace(new.id::text, '-', ''), 1, 8);
begin
  begin
    nm := public.first_name_free(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), new.id);
  exception when others then
    raise warning 'A new villager''s name was left out: %', sqlerrm;
    nm := null;
  end;
  -- Somebody may have picked this very username.
  while exists (select 1 from public.profiles p where p.username = handle) loop
    handle := 'villager_' || substr(md5(gen_random_uuid()::text), 1, 15);
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id, handle, nm,
    case when char_length(pic) <= 300 and pic ~ '^https://cdn\.discordapp\.com/[A-Za-z0-9/_.?=&-]+$' then pic end
  );
  return new;
end $function$;
