-- Last changed by 20261226000000_seed_content.sql
CREATE OR REPLACE FUNCTION public.seed_show(to_everyone boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  drop policy if exists "seed messages are for staff" on public.chat_messages;
  drop policy if exists "seed villagers are for staff" on public.profiles;
  if to_everyone is not true then
    create policy "seed messages are for staff" on public.chat_messages as restrictive for select using (
      (not (author_id >= '5eed0000-0000-4000-8000-000000000000'::uuid and author_id <= '5eed0000-0000-4000-8000-ffffffffffff'::uuid)
        and (event ->> 'seed') is distinct from 'true')
      or (select public.is_staff()));
    create policy "seed villagers are for staff" on public.profiles as restrictive for select using (
      not (id >= '5eed0000-0000-4000-8000-000000000000'::uuid and id <= '5eed0000-0000-4000-8000-ffffffffffff'::uuid)
      or (select public.is_staff()));
  end if;
  return coalesce(to_everyone, false);
end $function$;
