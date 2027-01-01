-- Last changed by 20261220100000_limits.sql
-- Before that: 20261111120000_communities.sql
CREATE OR REPLACE FUNCTION public.community_link_ok(u text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select u ~* '^https://([a-z0-9-]+\.)+[a-z]{2,}(:[0-9]+)?(/[^[:space:]]*)?$'
     and lower(substring(u from '^https://([^/:]+)')) not in (
       'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'cutt.ly', 'rebrand.ly',
       'tiny.cc', 'shorturl.at', 'rb.gy', 'linktr.ee', 'discord.gg', 'discord.com', 'discordapp.com', 'www.discord.com')
$function$;
