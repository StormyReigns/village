-- Hides Matt's own test posts in Fortune's Weave's Workshop chat (the 2026-12-10 review, fix 3):
-- "Text", "Testing spoiler", "test", "#Eshmel", "Testing chat in chat", "Last test", "Dndhd🤔" and
-- the rest, 19 messages from Oct 21 to Nov 15. To a visitor the chat read like an empty test room.
--
-- Hidden, not deleted: each is marked taken back by its author, as if Matt had used "Remove" on it
-- himself. Visitors and villagers stop seeing them; moderators still see them faded, with
-- "Removed · only moderators see it", and "Restore" brings any back. Pictures are kept.
-- Only these ids, only Matt's, only ones not hidden already, so it's safe to run twice.
-- Run order: on its own, any time. No other change depends on it.

update public.chat_messages
set removed_at = now(), removed_by = author_id
where game_id = 'fortunes-weave'
  and author_id = '603c0306-20d6-4c79-a320-e395466bdb38'
  and kind is distinct from 'system'
  and removed_at is null
  and id in (2, 3, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 128);

-- What's left that a visitor sees from people (should be 0 until someone posts for real), and how
-- many of the 19 are hidden now (should be 19).
select
  (select count(*) from public.chat_messages where game_id = 'fortunes-weave' and kind is distinct from 'system' and removed_at is null) as visible_people_messages,
  (select count(*) from public.chat_messages where id in (2, 3, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 128) and removed_at is not null) as test_posts_hidden;
