-- Last changed by 20261220000000_moderator_powers.sql
-- Before that: 20261212000000_rewards.sql
CREATE OR REPLACE FUNCTION public.founding_builder_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    if exists (select 1 from public.games g where g.id = new.game_id and g.status in ('prelaunch', 'launch', 'live'))
       and not exists (select 1 from public.badge_awards where badge_key = 'founding-builder' and profile_id = new.author_id)
       and not exists (select 1 from public.profiles where id = new.author_id and is_founder)
       and (select count(*) from public.badge_awards where badge_key = 'founding-builder')
           < coalesce((select max_awards from public.badges where key = 'founding-builder'), 0) then
      perform public.award_badge('founding-builder', new.author_id, new.id);
    end if;
  exception when others then
    raise warning 'Founding Builder not checked for Draft %: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
