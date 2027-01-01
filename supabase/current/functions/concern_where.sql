-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_where(p_card uuid, p_message bigint, g text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select r.content ->> 'name' from public.card_pointers p join public.card_revisions r on r.id = p.revision_id where p.card_id = p_card and p.channel = 'stable'),
                  case when p_message is not null then 'a message' else 'a picture' end)
    || coalesce(', in ' || (select coalesce(x.short_title, x.title) from public.games x where x.id = g),
                (select case m.scope when 'site' then ' in the site forum' when 'talk' then ' in Village talk' end from public.chat_messages m where m.id = p_message), '')
$function$;
