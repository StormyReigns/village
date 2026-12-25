-- This helped, best answers, and Agree/Disagree (Build 39; docs/forums.md). Safe to run twice.
-- Run after 20261230300000_private_votes.sql, in the SQL Editor as usual. The site works before and after it: nothing shows
-- until the new code is live. Rerunning 20261226000000_seed_content.sql or 20261220100000_limits.sql undoes part of this:
-- run this again after either.
--
--   chat_topics.kind   what a topic's posts are for. 'help': replies get "This helped", and one can be the best answer.
--                      'opinion': the post itself gets Agree and Disagree. Empty: neither. To change one later:
--                        update public.chat_topics set kind = 'opinion' where scope = 'talk' and key = 'bugs';
--   forum_vote_rules() how many votes show the bar to people who haven't voted (5).
--   chat_votes         one row per person per message: 1 is "This helped" on a reply, or Agree on a post; -1 is Disagree.
--                      You can read only your own rows. Nobody writes the table directly.
--   chat_answers       each Help post's best answer, one at most. Everyone reads it, unless the reply or post was removed.
--   vote_chat, mark_best_answer, chat_vote_counts   what the site calls.
--   builder_credit     as before, plus "helpful": replies of yours that helped someone else.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.vote_weeks(uuid)') is null or to_regprocedure('public.is_seed(uuid)') is null then
    raise exception 'Run 20261230300000_private_votes.sql and everything before it first.';
  end if;
end $$;

-- 1. What each topic is for -------------------------------------------------------------------------------------------
-- Filled in only the first time, so running this again never undoes a change of yours.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'chat_topics' and column_name = 'kind') then
    alter table public.chat_topics add column kind text
      constraint chat_topics_kind check (kind in ('help', 'opinion'));
    update public.chat_topics set kind = 'help' where scope = 'game' and game_id is null and key = 'help';
    update public.chat_topics set kind = 'opinion' where game_id is null
      and (scope, key) in (('game', 'story'), ('game', 'builds'), ('site', 'ideas'), ('talk', 'blocks'), ('talk', 'ideas'));
  end if;
end $$;

create or replace function public.forum_vote_rules() returns table (show_after int)
language sql immutable set search_path = public as $$ select 5 $$;
revoke execute on function public.forum_vote_rules() from public, anon, authenticated;

-- 2. The votes --------------------------------------------------------------------------------------------------------
create table if not exists public.chat_votes (
  message_id bigint not null references public.chat_messages (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  value      smallint not null check (value in (1, -1)),
  game_id    text references public.games (id) on delete cascade,  -- the message's; none outside a game
  -- Made up (the seed script's), worked out from the account, so nobody can set it.
  seed       boolean generated always as (profile_id >= '5eed0000-0000-4000-8000-000000000000'::uuid
                                      and profile_id <= '5eed0000-0000-4000-8000-ffffffffffff'::uuid) stored,
  created_at timestamptz not null default now(),
  primary key (message_id, profile_id)
);
create index if not exists chat_votes_profile_id_fk_idx on public.chat_votes (profile_id);
create index if not exists chat_votes_game_id_fk_idx on public.chat_votes (game_id);
alter table public.chat_votes enable row level security;
drop policy if exists "read own chat votes" on public.chat_votes;
create policy "read own chat votes" on public.chat_votes for select to authenticated using (profile_id = (select auth.uid()));
revoke all on public.chat_votes from public, anon, authenticated;
grant select on public.chat_votes to authenticated;

-- 3. The best answers -------------------------------------------------------------------------------------------------
create table if not exists public.chat_answers (
  post_id    bigint primary key references public.chat_messages (id) on delete cascade,
  message_id bigint not null references public.chat_messages (id) on delete cascade,
  marked_by  uuid references public.profiles (id) on delete set null,
  game_id    text references public.games (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (message_id <> post_id)
);
create index if not exists chat_answers_message_id_fk_idx on public.chat_answers (message_id);
create index if not exists chat_answers_marked_by_fk_idx on public.chat_answers (marked_by);
create index if not exists chat_answers_game_id_fk_idx on public.chat_answers (game_id);
alter table public.chat_answers enable row level security;
-- Shown while both messages are there for whoever is reading (so made-up ones stay with staff). A hidden reply stops being
-- the answer; brought back, it is again.
drop policy if exists "read best answers" on public.chat_answers;
create policy "read best answers" on public.chat_answers for select to anon, authenticated using (
  exists (select 1 from public.chat_messages m where m.id = message_id and m.removed_at is null)
  and exists (select 1 from public.chat_messages p where p.id = post_id and p.removed_at is null));
revoke all on public.chat_answers from public, anon, authenticated;
grant select (post_id, message_id, game_id, created_at) on public.chat_answers to anon, authenticated;  -- not who marked it

-- Someone muted can't vote or mark (20261230100000_mutes.sql); taking a vote back stays open.
drop trigger if exists zz_not_muted on public.chat_votes;
create trigger zz_not_muted before insert or update on public.chat_votes for each row execute function public.not_muted();
drop trigger if exists zz_not_muted on public.chat_answers;
create trigger zz_not_muted before insert or update on public.chat_answers for each row execute function public.not_muted();

-- 4. Reading the votes ------------------------------------------------------------------------------------------------
-- For up to 500 messages at once: how many helped (a reply), or the Agree/Disagree split (a post) and your own vote. The
-- split is empty until you've voted or enough people have (forum_vote_rules), so it can't be seen early by asking directly.
-- Counts only, never who. Runs as the owner because the votes themselves are private.
create or replace function public.chat_vote_counts(ids bigint[])
returns table (message_id bigint, helped int, agree int, disagree int, votes int, mine smallint)
language sql stable security definer set search_path = public as $$
  select t.id,
         case when t.post then 0 else t.ups end,
         case when t.post and (t.mine is not null or t.ups + t.downs >= r.show_after) then t.ups end,
         case when t.post and (t.mine is not null or t.ups + t.downs >= r.show_after) then t.downs end,
         t.ups + t.downs, t.mine
  from (
    select m.id, m.topic_id is not null as post,
           count(*) filter (where v.value = 1)::int as ups, count(*) filter (where v.value = -1)::int as downs,
           max(v.value) filter (where v.profile_id = auth.uid()) as mine
    from public.chat_messages m join public.chat_votes v on v.message_id = m.id
    where m.id = any(ids[1:500]) and m.removed_at is null
    group by m.id
  ) t cross join public.forum_vote_rules() r
$$;
revoke execute on function public.chat_vote_counts(bigint[]) from public;
grant execute on function public.chat_vote_counts(bigint[]) to anon, authenticated;

-- 5. Voting -----------------------------------------------------------------------------------------------------------
-- p_value 1: This helped, or Agree. -1: Disagree. Null: take it back. Answers with the message's counts as they are now.
create or replace function public.vote_chat(p_message bigint, p_value int)
returns table (message_id bigint, helped int, agree int, disagree int, votes int, mine smallint)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me   uuid := auth.uid();
  msg  public.chat_messages%rowtype;
  what text;
  had  smallint;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if public.is_seed(me) then raise exception 'Seed accounts vote only through the seed script.' using errcode = 'P0001'; end if;
  if p_value is not null and p_value not in (1, -1) then raise exception 'That isn''t a vote.' using errcode = 'P0001'; end if;
  select v.value into had from public.chat_votes v where v.message_id = p_message and v.profile_id = me;
  if had is distinct from p_value then
    if p_value is not null then
      select * into msg from public.chat_messages m where m.id = p_message;
      if msg.id is null or msg.removed_at is not null or msg.kind <> 'chat' then
        raise exception 'That message isn''t here any more.' using errcode = 'P0001';
      end if;
      -- What its post's topic is for (the post itself, or the post this replies to).
      select t.kind into what from public.chat_messages p join public.chat_topics t on t.id = p.topic_id
      where p.thread_key = msg.thread_key and p.thread_key = 'post:' || p.id and p.removed_at is null;
      if msg.topic_id is not null then
        if what is distinct from 'opinion' then raise exception 'This post isn''t one to agree or disagree with.' using errcode = 'P0001'; end if;
      elsif what is distinct from 'help' then
        raise exception 'Only replies in a Help post can be marked as helping.' using errcode = 'P0001';
      elsif p_value <> 1 then
        raise exception 'Replies can''t be voted down.' using errcode = 'P0001';
      elsif msg.author_id = me then
        raise exception 'Someone else has to say it helped.' using errcode = 'P0001';
      end if;
    end if;
    if not public.count_write('chat_vote', me, 120, interval '1 hour') then
      raise exception 'Slow down a little: 120 votes an hour at most.' using errcode = 'P0001';
    end if;
    if p_value is null then
      delete from public.chat_votes v where v.message_id = p_message and v.profile_id = me;
    else
      insert into public.chat_votes (message_id, profile_id, value, game_id) values (p_message, me, p_value, msg.game_id)
      on conflict on constraint chat_votes_pkey do update set value = excluded.value, created_at = now();
    end if;
  end if;
  return query select * from public.chat_vote_counts(array[p_message]);
end $$;
revoke execute on function public.vote_chat(bigint, int) from public, anon;
grant execute on function public.vote_chat(bigint, int) to authenticated;

-- 6. Marking the best answer ------------------------------------------------------------------------------------------
-- The asker, a moderator of the place, or the Founder. A new one takes the place of the one before; p_on false takes it off.
create or replace function public.mark_best_answer(p_message bigint, p_on boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare
  me   uuid := auth.uid();
  msg  public.chat_messages%rowtype;
  post public.chat_messages%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'Say whether it''s the best answer.' using errcode = 'P0001'; end if;
  select * into msg from public.chat_messages where id = p_message;
  select * into post from public.chat_messages p
  where p.thread_key = msg.thread_key and p.thread_key = 'post:' || p.id and p.id <> msg.id;
  if post.id is null or msg.kind <> 'chat' or msg.removed_at is not null or post.removed_at is not null then
    raise exception 'That reply isn''t here any more.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.chat_topics t where t.id = post.topic_id and t.kind = 'help') then
    raise exception 'Only a Help post has a best answer.' using errcode = 'P0001';
  end if;
  if post.author_id is distinct from me and not public.is_moderator(post.game_id) and not public.runs_village(me) then
    raise exception 'Only the person who asked, or a moderator, picks the best answer.' using errcode = 'P0001';
  end if;
  if p_on = exists (select 1 from public.chat_answers a where a.post_id = post.id and a.message_id = msg.id) then return; end if;
  if not public.count_write('best_answer', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 best answers an hour at most.' using errcode = 'P0001';
  end if;
  if p_on then
    insert into public.chat_answers (post_id, message_id, marked_by, game_id) values (post.id, msg.id, me, post.game_id)
    on conflict (post_id) do update
      set message_id = excluded.message_id, marked_by = excluded.marked_by, created_at = now();
  else
    delete from public.chat_answers a where a.post_id = post.id and a.message_id = msg.id;
  end if;
end $$;
revoke execute on function public.mark_best_answer(bigint, boolean) from public, anon;
grant execute on function public.mark_best_answer(bigint, boolean) to authenticated;

-- A best answer shows up live for everyone reading the post.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_answers') then
    alter publication supabase_realtime add table public.chat_answers;
  end if;
end $$;

-- 7. Credit -----------------------------------------------------------------------------------------------------------
-- As in 20261219300000_builder_credit.sql, with one more column at the end: helpful. (It's dropped first because a function
-- can't gain a column in place.)
drop function if exists public.builder_credit(text, uuid);
create or replace function public.builder_credit(g text default null, who uuid default null)
returns table (game_id text, profile_id uuid, entries int, fixes int, confirmed int, answers int, week int, moderator boolean, helpful int)
language sql stable security definer set search_path = public as $$
  with built as (
    select c.game_id, c.author_id as profile_id,
           count(*) filter (where c.added) as entries,
           count(*) filter (where c.live and not c.added) as fixes,
           count(*) filter (where c.live and c.decided_at > now() - interval '7 days') as week
    from public.credit_drafts(g) c
    where who is null or c.author_id = who
    group by 1, 2
  ),
  -- Yes votes from other people on your Drafts (your own vote on your own Draft never counts).
  yes as (
    select d.game_id, d.author_id as profile_id, count(*) as n
    from public.drafts d join public.draft_votes v on v.draft_id = d.id
    where v.value = 1 and v.voter_id <> d.author_id and d.status <> 'removed'
      and (g is null or d.game_id = g) and (who is null or d.author_id = who)
    group by 1, 2
  ),
  -- Your answers to someone else's question that became an entry or fix in the app.
  ans as (
    select q.game_id, q.answered_by as profile_id, count(*) as n
    from public.questions q join public.drafts d on d.id = q.answer_draft_id
    where d.status = 'stable' and q.status <> 'removed' and q.answered_by is not null
      and q.asked_by is distinct from q.answered_by
      and (g is null or q.game_id = g) and (who is null or q.answered_by = who)
    group by 1, 2
  ),
  -- Your replies in a Help post that helped (Build 39): someone else tapped "This helped", or someone else marked it the
  -- best answer. Each reply counts once, however many taps. Not on your own question; seed never counts, on either side.
  helped as (
    select m.game_id, m.author_id as profile_id, count(*) as n
    from public.chat_messages m
    join public.chat_messages p on m.thread_key = 'post:' || p.id and p.id <> m.id
    where m.scope = 'game' and m.kind = 'chat' and m.removed_at is null and p.removed_at is null
      and p.author_id <> m.author_id and not public.is_seed(m.author_id) and not public.is_seed(p.author_id)
      and (g is null or m.game_id = g) and (who is null or m.author_id = who)
      and (exists (select 1 from public.chat_votes v where v.message_id = m.id and v.value = 1 and v.profile_id <> m.author_id and not v.seed)
        or exists (select 1 from public.chat_answers a where a.message_id = m.id and a.marked_by is distinct from m.author_id))
    group by 1, 2
  ),
  everyone as (
    select b.game_id, b.profile_id from built b where b.entries + b.fixes > 0
    union select y.game_id, y.profile_id from yes y
    union select a.game_id, a.profile_id from ans a
    union select h.game_id, h.profile_id from helped h
  )
  select e.game_id, e.profile_id,
         coalesce(b.entries, 0)::int, coalesce(b.fixes, 0)::int, coalesce(y.n, 0)::int, coalesce(a.n, 0)::int, coalesce(b.week, 0)::int,
         exists (select 1 from public.moderators m where m.profile_id = e.profile_id and (m.game_id is null or m.game_id = e.game_id)),
         coalesce(h.n, 0)::int
  from everyone e
  left join built b on b.game_id = e.game_id and b.profile_id = e.profile_id
  left join yes y on y.game_id = e.game_id and y.profile_id = e.profile_id
  left join ans a on a.game_id = e.game_id and a.profile_id = e.profile_id
  left join helped h on h.game_id = e.game_id and h.profile_id = e.profile_id
$$;
revoke all on function public.builder_credit(text, uuid) from public;
grant execute on function public.builder_credit(text, uuid) to anon, authenticated;

-- 8. Seed -------------------------------------------------------------------------------------------------------------
-- As in 20261226000000_seed_content.sql, plus votes and best answers. seed_remove needs no change: a seed vote goes with its
-- account, and a vote or best answer on a seed message goes with the message.
create or replace function public.seed_counts() returns jsonb
language sql stable security definer set search_path = public as $$
  with m as (select x.id, public.is_seed(x.author_id) or (x.event ->> 'seed') is not distinct from 'true' as seed from public.chat_messages x)
  select jsonb_object_agg(t.name, jsonb_build_object('seed', t.seed, 'real', t.total - t.seed)) from (
    select 'accounts' as name, count(*) filter (where public.is_seed(id)) as seed, count(*) as total from public.profiles
    union all select 'messages', count(*) filter (where seed), count(*) from m
    union all select 'reactions', count(*) filter (where public.is_seed(r.profile_id) or m.seed), count(*)
      from public.chat_reactions r join m on m.id = r.message_id
    union all select 'helped and agree votes', count(*) filter (where v.seed or m.seed), count(*)
      from public.chat_votes v join m on m.id = v.message_id
    union all select 'best answers', count(*) filter (where m.seed), count(*)
      from public.chat_answers a join m on m.id = a.post_id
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

-- data also takes: votes: [{key, profile, value: 1 or -1, at}], answers: [{key: the reply, at}]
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
end $$;
revoke execute on function public.seed_add(jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.seed_counts(), public.seed_add(jsonb) to service_role;
  end if;
end $$;

-- 9. Readout (every column should say true) ---------------------------------------------------------------------------
select
  (select count(*) from public.chat_topics where kind = 'help') >= 1
    and (select count(*) from public.chat_topics where kind = 'opinion') >= 1                               as topics_marked,
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.chat_votes'::regclass, 'public.chat_answers'::regclass))
    and not has_table_privilege('anon', 'public.chat_votes', 'select')                                      as votes_are_private,
  not has_table_privilege('authenticated', 'public.chat_votes', 'insert, update, delete')
    and not has_table_privilege('authenticated', 'public.chat_answers', 'insert, update, delete')           as nobody_writes_directly,
  has_function_privilege('authenticated', 'public.vote_chat(bigint, integer)', 'execute')
    and has_function_privilege('authenticated', 'public.mark_best_answer(bigint, boolean)', 'execute')      as players_can_vote,
  not has_function_privilege('anon', 'public.vote_chat(bigint, integer)', 'execute')
    and not has_function_privilege('anon', 'public.mark_best_answer(bigint, boolean)', 'execute')           as visitors_cannot,
  has_function_privilege('anon', 'public.chat_vote_counts(bigint[])', 'execute')
    and has_function_privilege('anon', 'public.builder_credit(text, uuid)', 'execute')                      as visitors_see_counts,
  (select count(*) = 2 from pg_trigger where tgname = 'zz_not_muted'
     and tgrelid in ('public.chat_votes'::regclass, 'public.chat_answers'::regclass))                       as muted_cannot_vote,
  not has_function_privilege('authenticated', 'public.seed_add(jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.seed_counts()', 'execute')                      as seed_still_private;
