-- Starter threads (Build 37b; docs/home.md): three questions in each game's forum, posted by the Founder and pinned, so the
-- home's feed always has a conversation to open. Run in the SQL Editor, after 20261226000000. Safe to run twice: a starter
-- that's there isn't posted again; run it again later and games added since get theirs.

-- Which posts are pinned. Everyone reads it; nobody writes it from the site (only here, in the SQL Editor).
create table if not exists public.pinned_posts (
  message_id bigint primary key references public.chat_messages (id) on delete cascade,
  key        text not null unique,          -- 'start:<game>:<topic>', so each is posted once
  created_at timestamptz not null default now()
);
alter table public.pinned_posts enable row level security;
revoke all on public.pinned_posts from public, anon, authenticated;
grant select on public.pinned_posts to anon, authenticated;
drop policy if exists "read pinned posts" on public.pinned_posts;
create policy "read pinned posts" on public.pinned_posts for select to anon, authenticated using (true);

do $$
declare
  founder uuid := (select id from public.profiles where is_founder order by created_at limit 1);
  g record; s record; mid bigint; n int := 0;
begin
  if founder is null then raise warning 'No Founder account, so no starters were posted.'; return; end if;
  for g in select id from public.games where status in ('prelaunch', 'launch', 'live') order by id loop
    for s in select * from (values
      ('story',  E'Which moment made you put the controller down?\n\nMark spoilers, keep the feelings.'),
      ('builds', E'What are you running right now?\n\nYour setup, and the one thing in it you''d never swap out.'),
      ('help',   E'What do you wish you''d known before you started?\n\nOne thing, no spoilers. Somebody is starting tonight.')
    ) v(topic, body) loop
      continue when exists (select 1 from public.pinned_posts p where p.key = 'start:' || g.id || ':' || s.topic);
      -- Five minutes apart, going back: ten messages in one minute is the site's limit, the Founder's too.
      n := n + 1; mid := null;
      insert into public.chat_messages (scope, game_id, author_id, body, topic_id, created_at)
      select 'game', g.id, founder, s.body, t.id, now() - n * interval '5 minutes' from public.chat_topics t where t.scope = 'game' and t.game_id is null and t.key = s.topic
      returning id into mid;
      if mid is null then raise exception 'No topic %.', s.topic; end if;
      insert into public.pinned_posts (message_id, key) values (mid, 'start:' || g.id || ':' || s.topic);
    end loop;
  end loop;
end $$;

-- What's there now: three a game, and both columns true.
select m.game_id, count(*) as starters, bool_and(m.thread_key = 'post:' || m.id) as open_as_threads,
  not has_table_privilege('authenticated', 'public.pinned_posts', 'insert, update, delete') as only_you_can_pin
from public.pinned_posts p join public.chat_messages m on m.id = p.message_id group by m.game_id order by 1;
