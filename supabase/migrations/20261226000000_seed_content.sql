-- Made-up forum and chat content, all of it removable (Build 34; docs/forums.md, "Seed content"). Safe to run twice.
-- Run after 20261225000000_forum_lines.sql, in the SQL Editor as usual. It adds no content by itself: npm run seed:add does.
--
-- How a row is known to be seed:
--   accounts   their ids all start 5eed0000-0000-4000-8000-. Sign-in makes random ids, so no real account is ever one.
--   messages, reactions, their follows and read marks    they belong to a seed account.
--   everything else (a win line, and the follows made for a real person)    listed in seed_rows, a private table.
--
-- Who sees it: only the Village's own staff (is_staff), so no visitor takes made-up villagers for real ones.
-- seed_show(true) shows it to everyone, seed_show(false) hides it again. Everyone else's reading is unchanged.
--
-- Seed accounts can't sign in: no password, no Discord or email identity, an address that can't get mail (.invalid), banned.
-- seed_add, seed_remove, seed_counts and seed_show can be called only with the project's secret key, or here in the SQL Editor:
--   select public.seed_remove();

do $$
begin
  if to_regprocedure('public.post_forum_lines(text)') is null or to_regprocedure('public.is_staff()') is null then
    raise exception 'Run 20261225000000_forum_lines.sql and everything before it first.';
  end if;
end $$;

-- 1. What's seed ------------------------------------------------------------------------------------------------------
create table if not exists public.seed_rows (
  kind text not null check (kind in ('line', 'mark')),
  ref  text not null,   -- a forum_lines id, or '<profile>|<scope>|<game>|<thread>'
  primary key (kind, ref)
);
alter table public.seed_rows enable row level security;
-- No policies: only the functions below read and write it.
revoke all on public.seed_rows from public, anon, authenticated;

create or replace function public.is_seed(who uuid) returns boolean
language sql immutable as $$
  select who >= '5eed0000-0000-4000-8000-000000000000'::uuid and who <= '5eed0000-0000-4000-8000-ffffffffffff'::uuid
$$;
revoke execute on function public.is_seed(uuid) from public, anon, authenticated;

-- 2. Who sees it ------------------------------------------------------------------------------------------------------
-- Two restrictive rules: on top of the ones already there, never instead of them. true takes them away (everyone sees the
-- seed), false puts them back. They call nothing new, only is_staff, which visitors may already call (so rerunning
-- 20261220100000_limits.sql, which takes back visitors' other grants, can't lock them out of the chats). The ids are
-- is_seed's range, written out; the (select ...) is asked once per read.
create or replace function public.seed_show(to_everyone boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  drop policy if exists "seed messages are for staff" on public.chat_messages;
  drop policy if exists "seed villagers are for staff" on public.profiles;
  if to_everyone is not true then
    create policy "seed messages are for staff" on public.chat_messages as restrictive for select using (
      (not (author_id >= '5eed0000-0000-4000-8000-000000000000'::uuid and author_id <= '5eed0000-0000-4000-8000-ffffffffffff'::uuid)
        and (event ->> 'seed') is distinct from 'true')
      or (select public.is_staff()));
    create policy "seed villagers are for staff" on public.profiles as restrictive for select using (
      not (id >= '5eed0000-0000-4000-8000-000000000000'::uuid and id <= '5eed0000-0000-4000-8000-ffffffffffff'::uuid)
      or (select public.is_staff()));
  end if;
  return coalesce(to_everyone, false);
end $$;
revoke execute on function public.seed_show(boolean) from public, anon, authenticated;
do $$ begin perform public.seed_show(false); end $$;

-- 3. Counting ---------------------------------------------------------------------------------------------------------
create or replace function public.seed_counts() returns jsonb
language sql stable security definer set search_path = public as $$
  with m as (select x.id, public.is_seed(x.author_id) or (x.event ->> 'seed') is not distinct from 'true' as seed from public.chat_messages x)
  select jsonb_object_agg(t.name, jsonb_build_object('seed', t.seed, 'real', t.total - t.seed)) from (
    select 'accounts' as name, count(*) filter (where public.is_seed(id)) as seed, count(*) as total from public.profiles
    union all select 'messages', count(*) filter (where seed), count(*) from m
    union all select 'reactions', count(*) filter (where public.is_seed(r.profile_id) or m.seed), count(*)
      from public.chat_reactions r join m on m.id = r.message_id
    union all select 'mentions', count(*) filter (where public.is_seed(n.profile_id) or m.seed), count(*)
      from public.chat_mentions n join m on m.id = n.message_id
    union all select 'follows and read marks', count(*) filter (where public.is_seed(k.profile_id) or s.ref is not null), count(*)
      from public.chat_thread_marks k left join public.seed_rows s
        on s.kind = 'mark' and s.ref = concat_ws('|', k.profile_id, k.scope, coalesce(k.game_id, ''), k.thread_key)
    union all select 'system lines', count(*) filter (where public.is_seed(l.author_id) or s.ref is not null), count(*)
      from public.forum_lines l left join public.seed_rows s on s.kind = 'line' and s.ref = l.id::text
    -- Never seeded; here to show they don't move.
    union all select 'drafts', count(*) filter (where public.is_seed(author_id)), count(*) from public.drafts
    union all select 'votes', count(*) filter (where public.is_seed(voter_id)), count(*) from public.draft_votes
    union all select 'badges', count(*) filter (where public.is_seed(profile_id)), count(*) from public.badge_awards
    -- News of a tag, in a database where 20261124000000_inbox_news.sql has been run.
    union all select 'inbox', count(*) filter (where public.is_seed(profile_id) or payload ->> 'message' in (select id::text from m where seed)), count(*) from public.inbox
  ) t
$$;
revoke execute on function public.seed_counts() from public, anon, authenticated;

-- 4. Removing: all or nothing -----------------------------------------------------------------------------------------
create or replace function public.seed_remove() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  before jsonb := public.seed_counts();
  gone   bigint[];
  hidden int;
begin
  perform pg_advisory_xact_lock(hashtextextended('village-seed', 0));
  select coalesce(array_agg(m.id), '{}') into gone from public.chat_messages m
  where public.is_seed(m.author_id) or (m.event ->> 'seed') = 'true';

  -- A real person's reply inside a made-up post would be left with no post around it: taken back, never deleted.
  update public.chat_messages m set removed_at = now(), removed_by = m.author_id
  where m.thread_key in (select 'post:' || g from unnest(gone) g) and not (m.id = any(gone)) and m.removed_at is null;
  get diagnostics hidden = row_count;

  -- Real people's follows and read marks: those on made-up posts, and those made for them by seed_add.
  delete from public.chat_thread_marks k
  where k.thread_key in (select 'post:' || g from unnest(gone) g)
     or concat_ws('|', k.profile_id, k.scope, coalesce(k.game_id, ''), k.thread_key) in (select ref from public.seed_rows where kind = 'mark');
  -- A read mark standing on a made-up message in a real chat steps back to the real message before it.
  update public.chat_thread_marks k
  set last_read_id = coalesce((select max(m.id) from public.chat_messages m where m.id < k.last_read_id and not (m.id = any(gone))), 0)
  where k.last_read_id = any(gone) and not public.is_seed(k.profile_id);

  delete from public.forum_lines l
  where public.is_seed(l.author_id) or l.id::text in (select ref from public.seed_rows where kind = 'line');
  delete from public.inbox i where i.payload ->> 'message' in (select g::text from unnest(gone) g);  -- news of those messages
  delete from public.chat_messages where id = any(gone);     -- their reactions, mentions, edits and reports go with them
  delete from auth.users where public.is_seed(id);           -- their profiles, follows and reactions go with them
  delete from public.seed_rows where kind in ('line', 'mark');
  return jsonb_build_object('before', before, 'after', public.seed_counts(), 'real_replies_taken_back', hidden);
end $$;
revoke execute on function public.seed_remove() from public, anon, authenticated;

-- 5. Adding: all or nothing, and nothing if it's already there --------------------------------------------------------
-- data: { accounts: [{id, username, name, at}],
--         messages: [{key, author, scope, game, topic, thread, reply, reply_id, body, spoiler, at}]  oldest first; thread is a
--                   real thread key, or '@<key>' for a post in this list; reply a key in this list, reply_id a real message,
--         reactions: [{key, profile, emoji, at}], busy: [keys that may make a line],
--         wins: [ids of real, published Drafts], follows: [{who, scope, game, thread, unread}] }
create or replace function public.seed_add(data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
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
end $$;
revoke execute on function public.seed_add(jsonb) from public, anon, authenticated;

-- The secret key's role may call them (the in-memory test databases don't all have that role).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.is_seed(uuid), public.seed_counts(), public.seed_remove(),
      public.seed_add(jsonb), public.seed_show(boolean) to service_role;
  end if;
end $$;

-- 6. Readout (every column should say true) ---------------------------------------------------------------------------
select
  (select relrowsecurity from pg_class where oid = 'public.seed_rows'::regclass)
    and not has_table_privilege('anon', 'public.seed_rows', 'select')
    and not has_table_privilege('authenticated', 'public.seed_rows', 'select')                      as list_is_private,
  (select count(*) = 4 and bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('seed_add', 'seed_remove', 'seed_counts', 'seed_show'))                      as players_cannot_call_them,
  (select count(*) = 2 from pg_policies where schemaname = 'public' and permissive = 'RESTRICTIVE'
     and policyname in ('seed messages are for staff', 'seed villagers are for staff'))              as only_staff_see_it,
  not has_function_privilege('anon', 'public.is_seed(uuid)', 'execute')                              as nothing_new_for_visitors;
