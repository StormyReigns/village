-- Last changed by 20261212000000_rewards.sql
CREATE OR REPLACE FUNCTION public.award_badge(badge text, who uuid, why uuid DEFAULT NULL::uuid, quiet boolean DEFAULT false, at timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b   public.badges;
  num int;
  n   int;
begin
  if who is null or exists (select 1 from public.badge_awards where badge_key = badge and profile_id = who) then return null; end if;
  select * into b from public.badges where key = badge for update;
  if b.key is null then return null; end if;
  if (b.starts_at is not null and at < b.starts_at) or (b.ends_at is not null and at >= b.ends_at) then return null; end if;
  -- Checked again under the lock: someone else may have just taken it.
  if exists (select 1 from public.badge_awards where badge_key = badge and profile_id = who) then return null; end if;
  select count(*), coalesce(max(number), 0) + 1 into n, num from public.badge_awards where badge_key = badge;
  if b.max_awards is not null and n >= b.max_awards then return null; end if;
  if not b.numbered then num := null; end if;
  insert into public.badge_awards (badge_key, profile_id, number, draft_id, awarded_at) values (badge, who, num, why, at);
  if not quiet then
    insert into public.inbox (profile_id, game_id, type, payload)
    values (who, b.game_id, 'badge_new', jsonb_strip_nulls(jsonb_build_object(
      'badge', badge, 'name', b.name, 'number', num, 'of', b.max_awards)));
  end if;
  return coalesce(num, 0);
end $function$;
