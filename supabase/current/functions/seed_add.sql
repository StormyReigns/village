-- Last changed by 20261231200000_answers_and_votes.sql
-- Before that: 20261226000000_seed_content.sql
CREATE OR REPLACE FUNCTION public.seed_add(data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x      jsonb;
  ids    jsonb := '{}';
  mid    bigint;
  lid    bigint;
  k      text;
  upto   bigint;
  d      public.drafts;
begin
  perform pg_advisory_xact_lock(hashtextextended('village-seed', 0));
  if exists (select 1 from public.profiles where public.is_seed(id)) then
    return jsonb_build_object('added', false, 'after', public.seed_counts());
  end if;

  for x in select * from jsonb_array_elements(data -> 'accounts') loop
    if not public.is_seed((x ->> 'id')::uuid) then raise exception 'Not a seed id: %', x ->> 'id'; end if;
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, confirmation_token, recovery_token,
                            email_change_token_new, email_change, raw_app_meta_data, raw_user_meta_data, banned_until, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', (x ->> 'id')::uuid, 'authenticated', 'authenticated',
            (x ->> 'username') || '@seed.invalid', '', '', '', '', '', '{"provider":"seed","providers":[]}',
            jsonb_build_object('name', x ->> 'name'), '2999-01-01', (x ->> 'at')::timestamptz, now());
    update public.profiles set username = x ->> 'username', display_name = x ->> 'name', created_at = (x ->> 'at')::timestamptz
    where id = (x ->> 'id')::uuid;
  end loop;

  -- The site's own triggers do the rest: threads, tags, replies, follows and read marks.
  for x in select * from jsonb_array_elements(data -> 'messages') loop
    if not public.is_seed((x ->> 'author')::uuid) then raise exception 'Only seed accounts write seed messages: %', x ->> 'key'; end if;
    k := x ->> 'thread';
    if k like '@%' then
      if ids ->> substr(k, 2) is null then raise exception 'No post % before %', k, x ->> 'key'; end if;
      k := 'post:' || (ids ->> substr(k, 2));
    end if;
    if x ->> 'reply' is not null and ids ->> (x ->> 'reply') is null then raise exception 'No message % before %', x ->> 'reply', x ->> 'key'; end if;
    insert into public.chat_messages (scope, game_id, author_id, body, thread_key, topic_id, reply_to, spoiler, created_at)
    values (x ->> 'scope', x ->> 'game', (x ->> 'author')::uuid, x ->> 'body', k,
            case when x ->> 'topic' is not null then (select t.id from public.chat_topics t
              where t.scope = x ->> 'scope' and t.key = x ->> 'topic' and (t.game_id is null or t.game_id = x ->> 'game')
              order by t.game_id nulls last limit 1) end,
            coalesce((ids ->> (x ->> 'reply'))::bigint, (x ->> 'reply_id')::bigint),
            coalesce((x ->> 'spoiler')::boolean, false), (x ->> 'at')::timestamptz)
    returning id into mid;
    if x ->> 'topic' is not null and not exists (select 1 from public.chat_messages where id = mid and topic_id is not null) then
      raise exception 'No topic % for %', x ->> 'topic', x ->> 'key';
    end if;
    update public.chat_mentions set created_at = (x ->> 'at')::timestamptz where message_id = mid;
    ids := ids || jsonb_build_object(x ->> 'key', mid);
  end loop;

  -- Popular messages that shouldn't make a line are marked as already dealt with, so the daily limit stays free for real news.
  insert into public.forum_lines (game_id, kind, ref, author_id, body, event, dropped_at)
  select m.game_id, 'busy', m.id::text, m.author_id, 'A comment is getting attention.', jsonb_build_object('type', 'busy', 'message', m.id), now()
  from public.chat_messages m
  where m.scope = 'game' and m.id in (select (ids ->> (r ->> 'key'))::bigint from jsonb_array_elements(data -> 'reactions') r)
    and m.id not in (select (ids ->> b)::bigint from jsonb_array_elements_text(coalesce(data -> 'busy', '[]')) b)
  on conflict on constraint forum_lines_once do nothing;
  for x in select * from jsonb_array_elements(data -> 'reactions') loop
    if not public.is_seed((x ->> 'profile')::uuid) then raise exception 'Only seed accounts react.'; end if;
    insert into public.chat_reactions (message_id, profile_id, emoji, created_at)
    values ((ids ->> (x ->> 'key'))::bigint, (x ->> 'profile')::uuid, x ->> 'emoji', (x ->> 'at')::timestamptz)
    on conflict do nothing;
  end loop;

  -- Votes and best answers (Build 39): only seed accounts vote, and only on messages in this list.
  for x in select * from jsonb_array_elements(coalesce(data -> 'votes', '[]')) loop
    if not public.is_seed((x ->> 'profile')::uuid) then raise exception 'Only seed accounts vote here.'; end if;
    if ids ->> (x ->> 'key') is null then raise exception 'No message % to vote on', x ->> 'key'; end if;
    insert into public.chat_votes (message_id, profile_id, value, game_id, created_at)
    select m.id, (x ->> 'profile')::uuid, (x ->> 'value')::smallint, m.game_id, (x ->> 'at')::timestamptz
    from public.chat_messages m where m.id = (ids ->> (x ->> 'key'))::bigint;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(data -> 'answers', '[]')) loop
    insert into public.chat_answers (post_id, message_id, marked_by, game_id, created_at)
    select p.id, m.id, p.author_id, p.game_id, (x ->> 'at')::timestamptz
    from public.chat_messages m
    join public.chat_messages p on m.thread_key = 'post:' || p.id and p.id <> m.id
    where m.id = (ids ->> (x ->> 'key'))::bigint;
    if not found then raise exception 'No reply % to be a best answer', x ->> 'key'; end if;
  end loop;

  -- A win, through the real code, about something that really went live and names its real builder.
  for k in select * from jsonb_array_elements_text(coalesce(data -> 'wins', '[]')) loop
    select * into d from public.drafts where id = k::uuid and status = 'stable';
    continue when d.id is null or exists (select 1 from public.forum_lines l where l.game_id = d.game_id and l.kind = 'win' and l.ref = 'draft:' || k);
    perform public.forum_win(d, 'draft:' || k);
    update public.forum_lines l set event = l.event || '{"seed": true}'
    where l.game_id = d.game_id and l.kind = 'win' and l.ref = 'draft:' || k returning l.id into lid;
    insert into public.seed_rows (kind, ref) values ('line', lid::text);
    perform public.post_forum_lines(d.game_id);
  end loop;

  -- Follows for a real person, each with its last few messages unread. A chat they already have a mark on is left alone.
  for x in select * from jsonb_array_elements(coalesce(data -> 'follows', '[]')) loop
    k := x ->> 'thread';
    if k like '@%' then k := 'post:' || (ids ->> substr(k, 2)); end if;
    select coalesce(max(q.id), 0) into upto from (
      select m.id from public.chat_thread_rows(x ->> 'scope', x ->> 'game', k) m where m.kind = 'chat'
      order by m.id desc offset (x ->> 'unread')::int) q;
    insert into public.chat_thread_marks (profile_id, scope, game_id, thread_key, follow, last_read_id)
    values ((x ->> 'who')::uuid, x ->> 'scope', x ->> 'game', k, 'self', upto)
    on conflict on constraint chat_thread_marks_unique do nothing;
    if found then
      insert into public.seed_rows (kind, ref) values ('mark', concat_ws('|', x ->> 'who', x ->> 'scope', coalesce(x ->> 'game', ''), k));
      update public.chat_mentions set read_at = now()
      where profile_id = (x ->> 'who')::uuid and thread_key = k and message_id <= upto and read_at is null;
    end if;
  end loop;
  return jsonb_build_object('added', true, 'after', public.seed_counts());
end $function$;
