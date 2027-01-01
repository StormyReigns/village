-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_thread_of(thread text, draft uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case
    when coalesce(thread, 'draft:' || draft) like 'draft:%' then coalesce(
      (select 'card:' || d.card_id from public.drafts d
       where d.id::text = substr(coalesce(thread, 'draft:' || draft), 7) and d.card_id is not null),
      coalesce(thread, 'draft:' || draft))
    else thread end
$function$;
