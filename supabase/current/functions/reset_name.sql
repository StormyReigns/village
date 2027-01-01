-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.reset_name(who uuid, what text, why text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me     uuid := auth.uid();
  words  text := btrim(coalesce(why, ''));
  p      public.profiles%rowtype;
  nm     text;
  handle text;
begin
  if me is null or not public.runs_village(me) then raise exception 'Only an ArchMod or the Admin can reset a name.' using errcode = 'P0001'; end if;
  if what is null or what not in ('name', 'username', 'both') then raise exception 'Pick the name, the username or both.' using errcode = 'P0001'; end if;
  if char_length(words) not between 3 and 300 then raise exception 'Say why, in 3 to 300 characters. They''ll see it.' using errcode = 'P0001'; end if;
  select * into p from public.profiles where id = who for update;
  if p.id is null then raise exception 'That villager isn''t here.' using errcode = 'P0001'; end if;
  if who = me then raise exception 'That''s you. You can change your name on your profile.' using errcode = 'P0001'; end if;
  if p.is_founder or (public.runs_village(who) and not exists (select 1 from public.profiles a where a.id = me and a.is_founder)) then
    raise exception 'The Admin''s name is theirs, and only the Admin can reset an ArchMod''s.' using errcode = 'P0001';
  end if;
  nm := p.display_name; handle := p.username;
  if what in ('name', 'both') and nullif(p.display_name, '') is not null and p.display_name !~ '^Villager( [0-9]+)?$' then
    nm := public.first_name_free('Villager', who);
    if nm is null then raise exception 'There''s no free name right now. Try again later.' using errcode = 'P0001'; end if;
  end if;
  if what in ('username', 'both') and p.username !~ '^villager_[0-9a-f]{8,15}$' then
    handle := 'villager_' || substr(replace(who::text, '-', ''), 1, 8);
    while exists (select 1 from public.profiles x where x.username = handle and x.id <> who) or public.name_taken(handle, who, false) loop
      handle := 'villager_' || substr(md5(gen_random_uuid()::text), 1, 15);
    end loop;
  end if;
  if (nm, handle) is not distinct from (p.display_name, p.username) then
    raise exception 'There''s nothing to reset: that''s already the name the village gives.' using errcode = 'P0001';
  end if;
  if not public.count_write('reset_name', me, 60, interval '1 day') then
    raise exception 'Slow down a little: 60 name resets a day at most.' using errcode = 'P0001';
  end if;
  update public.profiles set display_name = nm, username = handle where id = who;
  delete from public.write_log w where w.who = reset_name.who and ((w.kind = 'locked_name' and nm is distinct from p.display_name) or (w.kind = 'locked_username' and handle <> p.username));
  insert into public.write_log (who, kind)
  select reset_name.who, k.kind from (values ('locked_name', nm is distinct from p.display_name), ('locked_username', handle <> p.username)) as k (kind, done) where k.done;
  perform public.mod_note('name_reset', null, who,
    p_ref => case when nm is distinct from p.display_name and handle <> p.username then 'both' when handle <> p.username then 'username' else 'name' end,
    p_subject => concat_ws(' · ', case when nm is distinct from p.display_name then p.display_name end, case when handle <> p.username then p.username end), p_reason => words);
  insert into public.inbox (profile_id, type, payload) values (who, 'name_reset', jsonb_build_object(
    'title', 'The Village Staff reset your ' || case when nm is distinct from p.display_name then 'name' else 'username' end,
    'body', 'You''re ' || coalesce(nullif(nm, ''), handle) || ' for now. Why: ' || words || ' You can pick another in 7 days.', 'name', coalesce(nullif(nm, ''), handle), 'reason', words, 'href', '/me'));
  return coalesce(nullif(nm, ''), handle);
end $function$;
