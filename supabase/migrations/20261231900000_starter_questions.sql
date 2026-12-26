-- Starter questions of their own (the chat check's Run C; docs/home.md, "Starters"): each game's three pinned questions are
-- about that game, where both had the same three. It also takes down the test post "This is a test" with what's under it.
-- Run in the SQL Editor, after 20261231000000_starter_threads.sql (before it, this stops with an error and changes nothing).
-- Nothing has to be run after it. Safe to run twice: the second time changes nothing.
-- It adds no table, function or rule. A starter changes only while it has its first words and nobody else has replied, so an
-- answer never ends up under a question it wasn't for. Changed ones say "edited", like any other message.

do $$
declare
  founder uuid := (select id from public.profiles where is_founder order by created_at limit 1);
  s record; post public.chat_messages%rowtype; n int;
begin
  if founder is null then raise warning 'No Founder account, so nothing was changed.'; return; end if;

  -- 1. The questions
  for s in select * from (values
    ('fortunes-weave', 'story',  E'Which moment made you put the controller down?\n\nMark spoilers, keep the feelings.',
      E'Whose path did you play first, and would you pick it again?\n\nCai, Dietrich, Leda or Theodora. Mark spoilers past Part I.'),
    ('fortunes-weave', 'builds', E'What are you running right now?\n\nYour setup, and the one thing in it you''d never swap out.',
      E'Who''s the one unit you''d never bench?\n\nType # to link them, and say what class they''re in.'),
    ('fortunes-weave', 'help',   E'What do you wish you''d known before you started?\n\nOne thing, no spoilers. Somebody is starting tonight.',
      E'What should you do before Part I ends?\n\nOne thing each, no spoilers. Some of it can''t be done later.'),
    ('ocarina-of-time', 'story',  E'Which moment made you put the controller down?\n\nMark spoilers, keep the feelings.',
      E'Which temple do you still dread, and which room is to blame?\n\nMark spoilers for anyone new to Hyrule.'),
    ('ocarina-of-time', 'builds', E'What are you running right now?\n\nYour setup, and the one thing in it you''d never swap out.',
      E'You''ve just pulled the Master Sword. Where do you go first?\n\nThe item, heart or horse you won''t start a temple without.'),
    ('ocarina-of-time', 'help',   E'What do you wish you''d known before you started?\n\nOne thing, no spoilers. Somebody is starting tonight.',
      E'Which Gold Skulltula or heart piece can''t you find?\n\nSay the area and what you''re carrying, and whoever has it can point you there.')
  ) v(game, topic, was, now_asks) loop
    update public.chat_messages m set body = s.now_asks
    from public.pinned_posts p
    where p.key = 'start:' || s.game || ':' || s.topic and m.id = p.message_id
      and m.author_id = founder and m.body = s.was and m.removed_at is null
      and not exists (select 1 from public.chat_messages r where r.thread_key = 'post:' || m.id and r.id <> m.id
        and r.author_id is distinct from founder and r.removed_at is null);
  end loop;

  -- 2. The test post (225), hidden as "Remove" hides a message, never deleted. Not if a real person has answered in it. The two
  --    made-up replies go with it: with them there, the site's own Remove says "Others have replied, so this post stays."
  select * into post from public.chat_messages where id = 225 for update;
  if post.author_id = founder and post.scope = 'site' and post.body like 'This is a test%' and post.removed_at is null then
    if exists (select 1 from public.chat_messages r where r.thread_key = 'post:225' and r.author_id is distinct from founder
      and not public.is_seed(r.author_id) and r.removed_at is null) then
      raise warning 'Somebody real has answered post 225, so it was left up.';
    else
      update public.chat_messages set removed_at = now(), removed_by = author_id where (id = 225 or thread_key = 'post:225') and removed_at is null;
      get diagnostics n = row_count;
      raise notice 'Post 225 and what was under it: % messages hidden.', n;
    end if;
  end if;
end $$;

-- What's there now: the six questions, each with its own words, and the test post gone.
select m.game_id, split_part(p.key, ':', 3) as topic, split_part(m.body, E'\n', 1) as question,
  not exists (select 1 from public.pinned_posts p2 join public.chat_messages m2 on m2.id = p2.message_id
    where p2.key like 'start:%' and m2.id <> m.id and m2.body = m.body) as only_here,
  not exists (select 1 from public.chat_messages t where (t.id = 225 or t.thread_key = 'post:225') and t.removed_at is null) as test_post_gone
from public.pinned_posts p join public.chat_messages m on m.id = p.message_id where p.key like 'start:%' order by 1, 2;
