-- The data under the forums (Build 25, 2026-12-22; audit/2026-12-22-chat-report.md, docs/chat.md). Safe to run twice.
-- Run after 20261220100000_limits.sql (it uses its count_write), in the SQL Editor as usual. Nothing else needs to run
-- with it, and nothing on the site changes: Workshop chats read and post exactly as before.
--
--   chat_messages.scope    where a message lives: 'game' (every message so far, a game's Workshop chat and later its
--                          forum), 'site' (the site forum) or 'talk' (Village talk). A 'game' message has a game; the
--                          other two have none. Every existing message becomes 'game' without being rewritten.
--   chat_messages.topic_id a forum post: the first message of a thread, with a topic. The database names its thread
--                          'post:<its id>'; replies carry that key. Thread keys may now start with post:.
--   chat_topics            the topics, as rows, so the community can add its own later: Help, Story, Builds for every
--                          game; General and Ideas for the site forum; Blocks, Ideas and Bugs for Village talk. The
--                          Workshop isn't a topic: it's the Workshop chats that already exist. Everyone reads them;
--                          moderators add them, through add_chat_topic (20 a day).
--   chat_thread_marks      one row per person per thread they follow, posted in or read: follow ('self', 'auto', or
--                          'off' for "I unfollowed, don't follow me again"), whether they posted, and the last message
--                          they read (to count unread and bring them back to that exact message). A row with no thread
--                          is the main chat of a game or place. People read only their own; nobody writes them
--                          directly: follow_chat_thread and mark_chat_read do, and so does posting (below).
--   chat_mentions          one row per person tagged in a message (<@id>), and one when someone replies to your
--                          message, each with its own "read" time, for the header's badge. People read only their own.
--
-- Posting does two things here, for every client: the first message of a thread makes its author follow it ('auto'),
-- never anyone else; and any post moves the author's own read mark to it. A new entry's thread is named for its Draft
-- (draft:<id>) until it's published and moves to its card (card:<id>), as in src/lib/threads.ts: chat_thread_of() reads
-- it the same way, and publishing moves follows and read marks to the card.
--
-- Messages are also guarded: a client can't move one to another place, thread or topic, or change who wrote it.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.count_write(text, uuid, integer, interval)') is null then
    raise exception 'Run 20261220100000_limits.sql first: this uses its count_write.';
  end if;
end $$;

-- 1. Where a message lives --------------------------------------------------------------------------------------------
alter table public.chat_messages add column if not exists scope text not null default 'game';
-- Town Hall (a message with no game) never had any; if one exists, it's the site's.
update public.chat_messages set scope = 'site' where game_id is null and scope = 'game';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chat_messages_scope_check') then
    alter table public.chat_messages add constraint chat_messages_scope_check
      check (scope in ('game', 'site', 'talk') and (scope = 'game') = (game_id is not null));
  end if;
end $$;

-- Thread keys may name a forum post too.
alter table public.chat_messages drop constraint if exists chat_messages_thread_key_check;
alter table public.chat_messages add constraint chat_messages_thread_key_check
  check (thread_key is null or (thread_key ~ '^(card|draft|block|entry|post):.+' and char_length(thread_key) <= 200));

-- 2. Topics -----------------------------------------------------------------------------------------------------------
create table if not exists public.chat_topics (
  id         uuid primary key default gen_random_uuid(),
  scope      text not null,
  game_id    text references public.games (id) on delete cascade,  -- with 'game': null means every game
  key        text not null,
  name       text not null,
  position   smallint not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint chat_topics_scope check (scope in ('game', 'site', 'talk') and (scope = 'game' or game_id is null)),
  constraint chat_topics_key check (key ~ '^[a-z0-9-]{2,24}$'),
  constraint chat_topics_name check (char_length(btrim(name)) between 2 and 40),
  constraint chat_topics_unique unique nulls not distinct (scope, game_id, key)
);
alter table public.chat_topics enable row level security;
drop policy if exists "read topics" on public.chat_topics;
create policy "read topics" on public.chat_topics for select to anon, authenticated using (true);
revoke all on public.chat_topics from public, anon, authenticated;
grant select on public.chat_topics to anon, authenticated;

insert into public.chat_topics (scope, game_id, key, name, position) values
  ('game', null, 'help', 'Help', 1), ('game', null, 'story', 'Story', 2), ('game', null, 'builds', 'Builds', 3),
  ('site', null, 'general', 'General', 1), ('site', null, 'ideas', 'Ideas', 2),
  ('talk', null, 'blocks', 'Blocks', 1), ('talk', null, 'ideas', 'Ideas', 2), ('talk', null, 'bugs', 'Bugs', 3)
on conflict on constraint chat_topics_unique do nothing;

alter table public.chat_messages add column if not exists topic_id uuid references public.chat_topics (id);

-- 3. Which thread a message is in (src/lib/threads.ts, threadOf) ------------------------------------------------------
-- A new entry's Draft thread (draft:<id>) is its card's (card:<id>) once published; a message from before threads has
-- no key, only its Draft. Read as the caller, like the browser's own reading (its Drafts come through the same rules).
create or replace function public.chat_thread_of(thread text, draft uuid) returns text
language sql stable set search_path = public as $$
  select case
    when coalesce(thread, 'draft:' || draft) like 'draft:%' then coalesce(
      (select 'card:' || d.card_id from public.drafts d
       where d.id::text = substr(coalesce(thread, 'draft:' || draft), 7) and d.card_id is not null),
      coalesce(thread, 'draft:' || draft))
    else thread end
$$;
grant execute on function public.chat_thread_of(text, uuid) to anon, authenticated;

-- Every message in one thread (or, with no key, a place's main chat), however it was stored.
create or replace function public.chat_thread_rows(p_scope text, p_game text, p_key text)
returns setof public.chat_messages
language sql stable set search_path = public as $$
  select m.* from public.chat_messages m
  where m.scope = p_scope and (m.game_id = p_game or (p_game is null and m.game_id is null))
    and case
      when p_key is null then m.thread_key is null and m.linked_draft_id is null
      else m.thread_key = p_key
        or (p_key like 'card:%' and (m.thread_key like 'draft:%' or (m.thread_key is null and m.linked_draft_id is not null))
            and public.chat_thread_of(m.thread_key, m.linked_draft_id) = p_key)
        or (p_key like 'draft:%' and m.thread_key is null and m.linked_draft_id::text = substr(p_key, 7))
    end
$$;
grant execute on function public.chat_thread_rows(text, text, text) to anon, authenticated;

-- A place a person can follow or read: a game's, or the site's or Village talk's (no game).
create or replace function public.chat_place_ok(p_scope text, p_game text) returns boolean
language sql stable set search_path = public as $$
  select case
    when p_scope = 'game' then exists (select 1 from public.games g where g.id = p_game)
    when p_scope in ('site', 'talk') then p_game is null
    else false end
$$;
grant execute on function public.chat_place_ok(text, text) to anon, authenticated;

-- A thread that's there to follow: its entry, Draft, Block or post exists in that place (or it's the main chat).
-- Security definer to see Drafts a visitor can't (hidden ones); it answers only true or false, and is internal.
create or replace function public.chat_thread_exists(p_scope text, p_game text, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.chat_place_ok(p_scope, p_game) and case
    when p_key is null then true
    when p_key like 'post:%' then exists (
      select 1 from public.chat_messages m
      where m.id::text = substr(p_key, 6) and m.topic_id is not null and m.thread_key = p_key
        and m.scope = p_scope and m.game_id is not distinct from p_game)
    when p_scope <> 'game' then false
    when p_key like 'card:%' then exists (select 1 from public.cards c where c.id::text = substr(p_key, 6) and c.game_id = p_game)
    when p_key like 'draft:%' then exists (select 1 from public.drafts d where d.id::text = substr(p_key, 7) and d.game_id = p_game)
    when p_key like 'block:%' then exists (select 1 from public.game_blocks b where b.game_id = p_game and b.block_key = substr(p_key, 7))
    when p_key like 'entry:%' then char_length(p_key) <= 200
    else false end
$$;
revoke execute on function public.chat_thread_exists(text, text, text) from public, anon, authenticated;

-- 4. Guards on messages -----------------------------------------------------------------------------------------------
-- A new message: a post's topic belongs to its place, and its thread gets the post's own name; a reply to a post
-- names a post in the same place; outside a game, only posts, replies to them and the main chat.
create or replace function public.chat_place_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.chat_topics;
begin
  if new.topic_id is not null then
    select * into t from public.chat_topics where id = new.topic_id;
    if t.id is null or t.scope <> new.scope or (t.game_id is not null and t.game_id is distinct from new.game_id) then
      raise exception 'That topic isn''t one of this place''s.' using errcode = 'P0001';
    end if;
    if new.thread_key is not null or new.kind <> 'chat' then
      raise exception 'A post starts its own thread.' using errcode = 'P0001';
    end if;
    new.thread_key := 'post:' || new.id;
  elsif new.thread_key like 'post:%' then
    if not exists (select 1 from public.chat_messages m
                   where m.id::text = substr(new.thread_key, 6) and m.thread_key = new.thread_key and m.topic_id is not null
                     and m.scope = new.scope and m.game_id is not distinct from new.game_id) then
      raise exception 'That post isn''t here.' using errcode = 'P0001';
    end if;
  elsif new.scope <> 'game' and new.thread_key is not null then
    raise exception 'Outside a game, a thread is a post.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.chat_place_check() from public, anon, authenticated;
drop trigger if exists chat_place_check on public.chat_messages;
create trigger chat_place_check before insert on public.chat_messages
  for each row execute function public.chat_place_check();

-- Changing a message (moderators hide it or mark a spoiler): never its place, thread, topic, author or kind.
-- Not security definer: it has to see who is changing it (a player, or the database's own functions).
create or replace function public.chat_keep_place() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated')
     and (new.scope, new.game_id, new.thread_key, new.topic_id, new.author_id, new.kind, new.event, new.linked_draft_id)
         is distinct from (old.scope, old.game_id, old.thread_key, old.topic_id, old.author_id, old.kind, old.event, old.linked_draft_id) then
    raise exception 'A message stays where it was posted, as who posted it.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.chat_keep_place() from public, anon, authenticated;
drop trigger if exists chat_keep_place on public.chat_messages;
create trigger chat_keep_place before update on public.chat_messages
  for each row execute function public.chat_keep_place();

-- 5. Follows and read marks -------------------------------------------------------------------------------------------
create table if not exists public.chat_thread_marks (
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  scope        text not null,
  game_id      text references public.games (id) on delete cascade,
  thread_key   text,                       -- null: the main chat of the game or place
  follow       text,                       -- 'self', 'auto', 'off' (unfollowed: never followed again by itself), or null
  posted       boolean not null default false,
  last_read_id bigint not null default 0,  -- the newest message read; anything after it is unread
  updated_at   timestamptz not null default now(),
  constraint chat_thread_marks_place check (scope in ('game', 'site', 'talk') and (scope = 'game') = (game_id is not null)),
  constraint chat_thread_marks_key check (thread_key is null or (thread_key ~ '^(card|draft|block|entry|post):.+' and char_length(thread_key) <= 200)),
  constraint chat_thread_marks_follow check (follow is null or follow in ('self', 'auto', 'off')),
  constraint chat_thread_marks_unique unique nulls not distinct (profile_id, scope, game_id, thread_key)
);
create index if not exists chat_thread_marks_recent_idx on public.chat_thread_marks (profile_id, updated_at desc);
create index if not exists chat_thread_marks_following_idx on public.chat_thread_marks (profile_id)
  where follow in ('self', 'auto');
alter table public.chat_thread_marks enable row level security;
drop policy if exists "read my thread marks" on public.chat_thread_marks;
create policy "read my thread marks" on public.chat_thread_marks for select to authenticated using (profile_id = auth.uid());
revoke all on public.chat_thread_marks from public, anon, authenticated;
grant select on public.chat_thread_marks to authenticated;

-- 6. Mentions ---------------------------------------------------------------------------------------------------------
create table if not exists public.chat_mentions (
  message_id bigint not null references public.chat_messages (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  why        text not null check (why in ('tag', 'reply')),
  scope      text not null,
  game_id    text,
  thread_key text,  -- the thread it's in, read as chat_thread_of does
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  primary key (message_id, profile_id)
);
create index if not exists chat_mentions_unread_idx on public.chat_mentions (profile_id, message_id) where read_at is null;
create index if not exists chat_mentions_mine_idx on public.chat_mentions (profile_id, created_at desc);
alter table public.chat_mentions enable row level security;
drop policy if exists "read my mentions" on public.chat_mentions;
create policy "read my mentions" on public.chat_mentions for select to authenticated using (profile_id = auth.uid());
revoke all on public.chat_mentions from public, anon, authenticated;
grant select on public.chat_mentions to authenticated;

-- 7. Posting: the starter follows, the author's read mark moves, the tagged and the replied-to hear of it -------------
create or replace function public.chat_thread_news() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k text;
  started boolean := false;
  replied uuid;
begin
  if new.kind is distinct from 'chat' then return new; end if;
  begin
    k := public.chat_thread_of(new.thread_key, new.linked_draft_id);
    if k is not null then
      started := not exists (select 1 from public.chat_thread_rows(new.scope, new.game_id, k) m
                             where m.id < new.id and m.kind = 'chat');
    end if;
    insert into public.chat_thread_marks as x (profile_id, scope, game_id, thread_key, follow, posted, last_read_id)
    values (new.author_id, new.scope, new.game_id, k, case when started then 'auto' end, true, new.id)
    on conflict on constraint chat_thread_marks_unique do update
      set posted = true,
          last_read_id = greatest(x.last_read_id, excluded.last_read_id),
          follow = coalesce(x.follow, excluded.follow),
          updated_at = now();

    insert into public.chat_mentions (message_id, profile_id, why, scope, game_id, thread_key)
    select new.id, p.id, 'tag', new.scope, new.game_id, k
    from (select distinct lower(m.arr[1]) as id from regexp_matches(new.body, '<@([0-9a-fA-F-]{36})>', 'g') as m(arr) limit 20) t
    join public.profiles p on p.id::text = t.id
    where p.id <> new.author_id
    on conflict do nothing;

    if new.reply_to is not null then
      select author_id into replied from public.chat_messages where id = new.reply_to and kind = 'chat';
      if replied is not null and replied <> new.author_id then
        insert into public.chat_mentions (message_id, profile_id, why, scope, game_id, thread_key)
        values (new.id, replied, 'reply', new.scope, new.game_id, k)
        on conflict do nothing;
      end if;
    end if;
  exception when others then
    -- Never fail a message over its follow, read mark or mentions.
    raise warning 'Chat follow, read mark or mentions skipped for message %: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.chat_thread_news() from public, anon, authenticated;
drop trigger if exists chat_thread_news on public.chat_messages;
create trigger chat_thread_news after insert on public.chat_messages
  for each row execute function public.chat_thread_news();

-- Publishing a new entry moves its Draft thread's follows and read marks to its card.
create or replace function public.chat_marks_follow_card() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  was text := 'draft:' || new.id;
  now_key text := 'card:' || new.card_id;
begin
  begin
    -- Where someone already has a mark on the card, fold the Draft's into it.
    update public.chat_thread_marks c
    set last_read_id = greatest(c.last_read_id, d.last_read_id),
        posted = c.posted or d.posted,
        follow = coalesce(c.follow, d.follow),
        updated_at = now()
    from public.chat_thread_marks d
    where d.scope = 'game' and d.game_id = new.game_id and d.thread_key = was
      and c.profile_id = d.profile_id and c.scope = 'game' and c.game_id = new.game_id and c.thread_key = now_key;
    delete from public.chat_thread_marks d
    where d.scope = 'game' and d.game_id = new.game_id and d.thread_key = was
      and exists (select 1 from public.chat_thread_marks c
                  where c.profile_id = d.profile_id and c.scope = 'game' and c.game_id = new.game_id and c.thread_key = now_key);
    update public.chat_thread_marks set thread_key = now_key, updated_at = now()
    where scope = 'game' and game_id = new.game_id and thread_key = was;
    update public.chat_mentions set thread_key = now_key
    where scope = 'game' and game_id = new.game_id and thread_key = was;
  exception when others then
    raise warning 'Chat follows for Draft % not moved to its card: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.chat_marks_follow_card() from public, anon, authenticated;
drop trigger if exists drafts_chat_marks on public.drafts;
create trigger drafts_chat_marks after update on public.drafts
  for each row when (old.card_id is null and new.card_id is not null)
  execute function public.chat_marks_follow_card();

-- 8. What a player calls ----------------------------------------------------------------------------------------------
-- Follow a thread (on) or stop (off). Following starts with nothing unread. 200 changes an hour.
create or replace function public.follow_chat_thread(p_scope text, p_game text, p_thread text, p_follow boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text := public.chat_thread_of(p_thread, null);
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_follow is null then raise exception 'Say whether to follow it.' using errcode = 'P0001'; end if;
  if not public.chat_thread_exists(p_scope, p_game, k) then
    raise exception 'That chat isn''t here.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_follow', me, 200, interval '1 hour') then
    raise exception 'Slow down a little: 200 follows an hour at most.' using errcode = 'P0001';
  end if;
  insert into public.chat_thread_marks as x (profile_id, scope, game_id, thread_key, follow, last_read_id)
  values (me, p_scope, p_game, k, case when p_follow then 'self' else 'off' end,
          coalesce((select max(m.id) from public.chat_thread_rows(p_scope, p_game, k) m), 0))
  on conflict on constraint chat_thread_marks_unique do update
    set follow = excluded.follow, updated_at = now();
end $$;
revoke execute on function public.follow_chat_thread(text, text, text, boolean) from public, anon;
grant execute on function public.follow_chat_thread(text, text, text, boolean) to authenticated;

-- Read a thread (or a place's main chat, with no key) up to a message: unread after it, and mentions up to it read.
-- Never moves a mark back. Only a mark that moves counts toward the limit: 2000 an hour.
create or replace function public.mark_chat_read(p_scope text, p_game text, p_thread text, p_upto bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text := public.chat_thread_of(p_thread, null);
  newest bigint;
  upto bigint;
  had bigint;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_upto is null or p_upto < 0 then raise exception 'Say which message was read.' using errcode = 'P0001'; end if;
  if not public.chat_thread_exists(p_scope, p_game, k) then
    raise exception 'That chat isn''t here.' using errcode = 'P0001';
  end if;
  select max(m.id) into newest from public.chat_thread_rows(p_scope, p_game, k) m;
  upto := least(p_upto, coalesce(newest, 0));
  select last_read_id into had from public.chat_thread_marks
  where profile_id = me and scope = p_scope and game_id is not distinct from p_game and thread_key is not distinct from k;
  if had is not null and had >= upto then return; end if;
  if not public.count_write('chat_read', me, 2000, interval '1 hour') then
    raise exception 'Slow down a little.' using errcode = 'P0001';
  end if;
  insert into public.chat_thread_marks as x (profile_id, scope, game_id, thread_key, last_read_id)
  values (me, p_scope, p_game, k, upto)
  on conflict on constraint chat_thread_marks_unique do update
    set last_read_id = greatest(x.last_read_id, excluded.last_read_id), updated_at = now();
  update public.chat_mentions set read_at = now()
  where profile_id = me and read_at is null and message_id <= upto
    and scope = p_scope and game_id is not distinct from p_game and thread_key is not distinct from k;
end $$;
revoke execute on function public.mark_chat_read(text, text, text, bigint) from public, anon;
grant execute on function public.mark_chat_read(text, text, text, bigint) to authenticated;

-- Mark your mentions read, all of them or up to a message (the badge's "mark all read").
create or replace function public.mark_chat_mentions_read(p_upto bigint default null) returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  update public.chat_mentions set read_at = now()
  where profile_id = me and read_at is null and (p_upto is null or message_id <= p_upto);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.mark_chat_mentions_read(bigint) from public, anon;
grant execute on function public.mark_chat_mentions_read(bigint) to authenticated;

-- Your chats: threads you follow or posted in (not ones you unfollowed), newest first, with how many unread.
-- Read as you (security invoker): your own marks, and the messages anyone may read.
create or replace function public.my_chats(max_rows int default 50)
returns table (scope text, game_id text, thread_key text, follow text, posted boolean, last_read_id bigint,
               unread int, last_id bigint, last_at timestamptz)
language sql stable set search_path = public as $$
  select k.scope, k.game_id, k.thread_key, k.follow, k.posted, k.last_read_id,
         coalesce(s.unread, 0), s.last_id, s.last_at
  from public.chat_thread_marks k
  left join lateral (
    select count(*) filter (where m.id > k.last_read_id and m.kind = 'chat' and m.author_id <> auth.uid())::int as unread,
           max(m.id) as last_id, max(m.created_at) as last_at
    from public.chat_thread_rows(k.scope, k.game_id, k.thread_key) m
    where m.removed_at is null
  ) s on true
  where k.profile_id = auth.uid()
    and (k.follow in ('self', 'auto') or (k.posted and k.follow is distinct from 'off'))
  order by coalesce(s.last_at, k.updated_at) desc
  limit least(greatest(coalesce(max_rows, 50), 1), 200)
$$;
revoke execute on function public.my_chats(int) from public, anon;
grant execute on function public.my_chats(int) to authenticated;

-- The badge: unread messages in threads you follow, unread mentions, and both together (a mention in a followed
-- thread counted once).
create or replace function public.my_chat_counts()
returns table (threads int, mentions int, total int)
language sql stable set search_path = public as $$
  with fresh as (
    select m.id from public.chat_thread_marks k
    cross join lateral public.chat_thread_rows(k.scope, k.game_id, k.thread_key) m
    where k.profile_id = auth.uid() and k.follow in ('self', 'auto')
      and m.id > k.last_read_id and m.kind = 'chat' and m.removed_at is null and m.author_id <> auth.uid()
  ), tagged as (
    select x.message_id as id from public.chat_mentions x
    join public.chat_messages m on m.id = x.message_id and m.removed_at is null
    where x.profile_id = auth.uid() and x.read_at is null
  )
  select (select count(*) from fresh)::int, (select count(*) from tagged)::int,
         (select count(*) from (select id from fresh union select id from tagged) u)::int
$$;
revoke execute on function public.my_chat_counts() from public, anon;
grant execute on function public.my_chat_counts() to authenticated;

-- A moderator adds a topic: a game's moderator for their game, a Village moderator for every game, the site forum or
-- Village talk. 20 a day.
create or replace function public.add_chat_topic(p_scope text, p_game text, p_key text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  made uuid;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_scope not in ('game', 'site', 'talk') or (p_scope <> 'game' and p_game is not null)
     or (p_game is not null and not exists (select 1 from public.games where id = p_game)) then
    raise exception 'That place isn''t here.' using errcode = 'P0001';
  end if;
  if not public.is_moderator(p_game) then
    raise exception 'Only moderators add topics for now.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.chat_topics t
             where t.scope = p_scope and t.key = lower(btrim(p_key)) and (t.game_id is null or t.game_id = p_game)) then
    raise exception 'That topic is already here.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_topic', me, 20, interval '1 day') then
    raise exception 'Slow down a little: 20 topics a day at most.' using errcode = 'P0001';
  end if;
  insert into public.chat_topics (scope, game_id, key, name, position, created_by)
  values (p_scope, p_game, lower(btrim(p_key)), btrim(p_name),
          coalesce((select max(position) from public.chat_topics where scope = p_scope and game_id is not distinct from p_game), 0) + 1, me)
  returning id into made;
  return made;
end $$;
revoke execute on function public.add_chat_topic(text, text, text, text) from public, anon;
grant execute on function public.add_chat_topic(text, text, text, text) to authenticated;

-- 9. Indexes for the forums: posts by place and topic, threads by key, the newest in a place ---------------------------
create index if not exists chat_posts_idx on public.chat_messages (scope, game_id, topic_id, id desc) where topic_id is not null;
create index if not exists chat_thread_key_idx on public.chat_messages (thread_key, id) where thread_key is not null;
create index if not exists chat_scope_idx on public.chat_messages (scope, id desc) where scope <> 'game';
create index if not exists chat_draft_idx on public.chat_messages (linked_draft_id) where thread_key is null and linked_draft_id is not null;

-- 10. Who's already here: everyone keeps what they had, with nothing unread -------------------------------------------
-- Each person gets a mark on every thread (and main chat) they posted in, read up to the newest message today; whoever
-- wrote a thread's first message follows it.
insert into public.chat_thread_marks (profile_id, scope, game_id, thread_key, follow, posted, last_read_id)
select t.author_id, t.scope, t.game_id, t.k,
       case when t.k is not null and t.author_id = f.author_id then 'auto' end,
       true, (select coalesce(max(id), 0) from public.chat_messages)
from (
  select distinct m.author_id, m.scope, m.game_id, public.chat_thread_of(m.thread_key, m.linked_draft_id) as k
  from public.chat_messages m where m.kind = 'chat'
) t
left join lateral (
  select m.author_id from public.chat_thread_rows(t.scope, t.game_id, t.k) m
  where m.kind = 'chat' order by m.id limit 1
) f on true
on conflict on constraint chat_thread_marks_unique do nothing;

-- 11. Live updates for the badge (your own mentions only: live updates follow the same rules) ---------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_mentions') then
    alter publication supabase_realtime add table public.chat_mentions;
  end if;
end $$;

-- 12. Readout ---------------------------------------------------------------------------------------------------------
-- Every line should say true.
select
  (select count(*) = 0 from public.chat_messages where scope is null or (scope = 'game') <> (game_id is not null)) as every_message_has_its_place,
  (select count(*) = (select count(*) from public.chat_messages where game_id is not null) from public.chat_messages where scope = 'game') as game_chats_stay_game_chats,
  (select count(*) >= 8 from public.chat_topics) as starting_topics_are_in,
  (select relrowsecurity from pg_class where oid = 'public.chat_topics'::regclass) as topics_have_row_security,
  (select relrowsecurity from pg_class where oid = 'public.chat_thread_marks'::regclass) as marks_have_row_security,
  (select relrowsecurity from pg_class where oid = 'public.chat_mentions'::regclass) as mentions_have_row_security,
  not has_table_privilege('authenticated', 'public.chat_topics', 'insert') as players_cannot_write_topics,
  not has_table_privilege('authenticated', 'public.chat_thread_marks', 'insert')
    and not has_table_privilege('authenticated', 'public.chat_thread_marks', 'update') as players_cannot_write_marks,
  not has_table_privilege('authenticated', 'public.chat_mentions', 'update') as players_cannot_write_mentions,
  not has_table_privilege('anon', 'public.chat_thread_marks', 'select') as signed_out_cannot_read_marks,
  not has_function_privilege('anon', 'public.follow_chat_thread(text, text, text, boolean)', 'execute') as signed_out_cannot_follow,
  not has_function_privilege('authenticated', 'public.chat_thread_exists(text, text, text)', 'execute') as thread_check_is_internal,
  (select count(*) = 4 from pg_trigger where tgname in ('chat_place_check', 'chat_keep_place', 'chat_thread_news', 'drafts_chat_marks') and not tgisinternal) as triggers_in_place;
