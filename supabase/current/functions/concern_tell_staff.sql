-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_tell_staff(c concerns, p_owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k text := coalesce(c.ref, 'concern:' || c.id);
begin
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, c.game_id, 'concern_new', jsonb_build_object('key', k, 'concern', c.id, 'kind', c.kind, 'href', '/staff',
    'title', case when c.kind = 'form' then 'A rights holder raised a concern' else 'A concern to look at' end,
    'body', case when c.kind = 'form' and c.ref is null then left(c.place, 200) else public.concern_where(c.card_id, c.message_id, c.game_id) end)
  from (select p.id from public.profiles p where p.is_founder
        union select m.profile_id from public.moderators m where m.game_id is null or (m.game_id = c.game_id and m.appointed_at is not null)) s
  where s.id is distinct from c.reporter_id
    and (s.id is distinct from p_owner or exists (select 1 from public.profiles p where p.id = s.id and p.is_founder))
    and (c.kind = 'form' or not exists (select 1 from public.inbox i where i.profile_id = s.id and i.type = 'concern_new' and i.payload ->> 'key' = k and i.read_at is null));
exception when others then
  raise warning 'Staff not told about concern %: %', c.id, sqlerrm;  -- never lose a concern over its notices
end $function$;
