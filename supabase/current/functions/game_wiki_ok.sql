-- Last changed by 20261220100000_limits.sql
-- Before that: 20261113000000_game_wiki.sql
CREATE OR REPLACE FUNCTION public.game_wiki_ok(w jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select w is null or (
    jsonb_typeof(w) = 'object'
    and jsonb_typeof(w -> 'name') = 'string' and char_length(w ->> 'name') between 2 and 60
    -- https, a real host name (letters in the last part, so no bare numbers or localhost), api.php
    and coalesce((w ->> 'api') ~* '^https://([a-z0-9-]+\.)+[a-z]{2,}(/[a-z0-9._~-]+)*/api\.php$', false)
    and coalesce((w ->> 'article') ~* '^https://([a-z0-9-]+\.)+[a-z]{2,}/[^[:space:]?#]*\$1$', false)
    and lower(substring(w ->> 'api' from '^https://([^/]+)')) = lower(substring(w ->> 'article' from '^https://([^/]+)'))
    and (w -> 'bracket' is null
      or (jsonb_typeof(w -> 'bracket') = 'string' and char_length(w ->> 'bracket') between 1 and 60
          and (w ->> 'bracket') !~ '[#<>\[\]|{}]'))
  )
$function$;
