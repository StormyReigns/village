-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.post_forum_lines(g text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r      record;
  game   text;
  l      public.forum_lines;
  room   int;
  posted int := 0;
begin
  select * into r from public.forum_line_rules();
  for game in select distinct w.game_id from public.forum_lines w
              where w.posted_at is null and w.dropped_at is null and (g is null or w.game_id = g) loop
    -- One at a time per game, so two can't both take the last place. If another is posting, the timer comes back.
    continue when not pg_try_advisory_xact_lock(hashtextextended('forum_lines:' || game, 0));
    update public.forum_lines w set dropped_at = now()
    where w.game_id = game and w.posted_at is null and w.dropped_at is null
      and (w.created_at < now() - r.stale
        or (w.kind = 'busy' and not exists (select 1 from public.chat_messages m where m.id::text = w.ref and m.removed_at is null))
        or (w.event ? 'draft' and not exists (
              select 1 from public.drafts d where d.id::text = w.event ->> 'draft' and d.status = 'stable'
                and (d.card_id is null or exists (select 1 from public.card_pointers p where p.card_id = d.card_id and p.channel = 'stable')))));
    select r.per_day - count(*) into room from public.forum_lines w
    where w.game_id = game and w.posted_at > now() - interval '24 hours';
    for l in select * from public.forum_lines w
             where w.game_id = game and w.posted_at is null and w.dropped_at is null
             order by (w.kind = 'busy'), w.id limit greatest(room, 0) loop
      begin
        insert into public.chat_messages (game_id, author_id, body, thread_key, kind, event)
        values (l.game_id, l.author_id, l.body, 'line:' || l.id, 'system', l.event);
        update public.forum_lines set posted_at = now() where id = l.id;
        posted := posted + 1;
      exception when others then
        raise warning 'Forum line % dropped: %', l.id, sqlerrm;
        update public.forum_lines set dropped_at = now() where id = l.id;
      end;
    end loop;
  end loop;
  return posted;
end $function$;
