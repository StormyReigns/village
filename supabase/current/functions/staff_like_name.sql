-- Last changed by 20270124000000_one_name_each.sql
-- Before that: 20261230200000_account_checks.sql, 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.staff_like_name(t text, who uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (select public.name_key(t) as whole),
  k as (select translate(whole, 'l10', 'iio') as key, translate(regexp_replace(whole, '[0-9]+$', ''), 'l10', 'iio') as base from a),
  words as (select '(village|staff|team|mod|mods|moderator|moderators|archmod|archmods|admin|admins|administrator|official|support|founder|bot|system)+' as w)
  select k.key <> '' and (
    k.base ~ translate('^(the)?village(s)?(staff|team|mod|mods|moderator|moderators|admin|admins|official|support|founder|bot)?$', 'l', 'i')
    or k.base ~ translate('^(staff|mod|mods|moderator|moderators|admin|admins|administrator|founder|official|support|system)$', 'l', 'i')
    or k.base ~ '(mods|moderators|archmod|archmoderator)$'
    or exists (
      select 1 from public.profiles p cross join lateral (values (p.display_name), (p.username)) as v (n)
      cross join lateral (select translate(public.name_key(v.n), 'l10', 'iio') as name) as s
      where p.id is distinct from who and s.name <> '' and (p.is_founder or p.id in (select m.profile_id from public.moderators m where m.game_id is null))
        and (k.key = s.name
          or exists (select 1 from (values (k.key), (k.base)) as x (o) where
               (starts_with(x.o, s.name) and substr(x.o, char_length(s.name) + 1) ~ ('^' || translate(words.w, 'l', 'i') || '$'))
            or (right(x.o, char_length(s.name)) = s.name and left(x.o, -char_length(s.name)) ~ ('^' || translate(words.w, 'l', 'i') || '$'))))))
  from k, words
$function$;
