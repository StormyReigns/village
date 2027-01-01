-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.forum_busy_line()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m public.chat_messages;
  r record;
  n int;
  p int;
begin
  begin
    select * into m from public.chat_messages where id = new.message_id;
    if m.id is null or m.kind <> 'chat' or m.scope <> 'game' or m.removed_at is not null
       or exists (select 1 from public.forum_lines w where w.game_id = m.game_id and w.kind = 'busy' and w.ref = m.id::text) then
      return new;
    end if;
    select * into r from public.forum_line_rules();
    -- Two reactions at the same moment count each other.
    perform pg_advisory_xact_lock(hashtextextended('forum_busy:' || m.id, 0));
    select count(*), count(distinct x.profile_id) into n, p
    from public.chat_reactions x where x.message_id = m.id and x.profile_id <> m.author_id;
    if n < r.reactions or p < r.people then return new; end if;
    insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
    values (m.game_id, 'busy', m.id::text, m.author_id, 'A comment is getting attention.',
            jsonb_build_object('type', 'busy', 'message', m.id))
    on conflict on constraint forum_lines_once do nothing;
    if found then perform public.post_forum_lines(m.game_id); end if;
  exception when others then
    raise warning 'Busy line for message % skipped: %', new.message_id, sqlerrm;
  end;
  return new;
end $function$;
