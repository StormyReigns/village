-- Last changed by 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.limit_hold(k text, who uuid, g text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l record; tbl text; person text; stamp text; only_these text := ''; place text := ''; nth timestamptz; joined timestamptz;
begin
  l := public.limit_of(k, who, g);
  if l.cap is null then return; end if;
  if l.cap = 0 then perform public.limit_stop(k, l.role, 0); end if;
  -- Where each kind is kept. These are the only names that reach the query below.
  case k
    when 'message', 'message_hour' then tbl := 'chat_messages'; person := 'author_id'; stamp := 'created_at'; only_these := $q$ and x.kind = 'chat'$q$;
    when 'reaction'   then tbl := 'chat_reactions'; person := 'profile_id';  stamp := 'created_at';
    when 'picture'    then tbl := 'write_log';      person := 'who';         stamp := 'at'; only_these := $q$ and x.kind = 'picture'$q$;
    when 'video', 'video_day' then tbl := 'videos'; person := 'added_by';    stamp := 'created_at';
    when 'draft'      then tbl := 'drafts';         person := 'author_id';   stamp := 'created_at'; only_these := ' and x.batch_id is null';
    when 'batch'      then tbl := 'draft_batches';  person := 'author_id';   stamp := 'created_at';
    when 'start_game' then tbl := 'games';          person := 'created_by';  stamp := 'created_at';
    when 'question'   then tbl := 'questions';      person := 'asked_by';    stamp := 'created_at';
    when 'answer'     then tbl := 'questions';      person := 'answered_by'; stamp := 'answered_at';
    when 'community'  then tbl := 'communities';    person := 'listed_by';   stamp := 'created_at';
    else raise exception 'Nothing counts the limit %.', k;
  end case;
  if l.here then place := ' and x.game_id = $3';
  elsif cardinality(l.apart) > 0 then place := ' and (x.game_id is null or x.game_id <> all($4))'; end if;
  execute format('select x.%1$I from public.%2$I x where x.%3$I = $1 and x.%1$I > now() - $2%4$s%5$s order by x.%1$I desc offset $5 limit 1', stamp, tbl, person, only_these, place)
    into nth using who, l.per, g, l.apart, l.cap - 1;
  if nth is null then return; end if;
  nth := nth + l.per;
  if l.role = 'new' then
    select p.created_at + case when k in ('video', 'video_day') then interval '7 days' else interval '2 days' end into joined from public.profiles p where p.id = who;
    nth := least(nth, joined);
  end if;
  perform public.limit_stop(k, l.role, l.cap, nth);
end $function$;
