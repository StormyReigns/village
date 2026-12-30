-- Videos: a Like, and videos added to a guide in passing go last (Build 60, 2026-12-29; docs/blocks/videos.md, "Likes" and "On a guide").
-- Run after 20270110000000_video_ranking.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- The site as it is keeps working after this. Safe to run twice. No new table: a like is a "This helped" vote (video_votes, value 1), so
-- everything people voted so far is kept and counts as a like. One per account per video, and the hourly limit, are as they were.
-- If 20270110000000_video_ranking.sql is ever run again, run this one again after it.
--
--   video_points()      every like now raises a video. Before, a first like could lower one that YouTube likes a lot, because it also moved
--                       weight from YouTube to Village. With no votes, a score is exactly what it was. "Didn't help" is no longer
--                       offered: votes of that kind stay stored and stop counting.
--   guide_passersby()   the videos under a guide that were added by someone who didn't build it. Builders: whoever wrote it, anyone with an
--                       accepted edit on it, and moderators of its game or the village. Worked out when asked, so someone whose edit is
--                       accepted later counts from then on.
-- To undo: drop function public.guide_passersby(uuid); run 20270110000000_video_ranking.sql again.

do $$
begin
  if to_regprocedure('public.score_videos()') is null then
    raise exception 'Run 20270110000000_video_ranking.sql first.';
  end if;
end $$;

-- 1. The score: likes -------------------------------------------------------------------------------------------------------------
-- YouTube's part and the shares are as they were. Village: plays and likes each fill part of what's left to 1, so one more of either only
-- ever adds. A like can't lower a score as long as Village's share for a new video is at least three times what one play or like
-- adds to it (30 against 2 with the normal amounts).
create or replace function public.video_points(views bigint, likes bigint, published timestamptz, plays bigint, helped bigint, not_helped bigint,
  share_new numeric, share_busy numeric, busy_at numeric) returns int
language sql stable set search_path = public as $$
  select round(1000 * ((1 - m.share) * m.youtube + m.share * (1 - (1 - m.played) * (1 - m.liked))))::int
  from (
    select
      (0.5 * least(1, ln(1 + coalesce(views, 0)::float8) / ln(1000001::float8))
        + case when likes is null then 0 else 0.25 * least(1, ln(1 + likes::float8) / ln(50001::float8)) end
        + case when published is null then 0 else 0.25 * power(0.5::float8, greatest(0, extract(epoch from now() - published)::float8) / 31536000) end)
        / case when likes is null then 0.75 else 1 end                                                         as youtube,
      plays::float8 / (plays + 3)                                                                              as played,
      helped::float8 / (helped + 2)                                                                            as liked,
      (share_new + (share_busy - share_new) * least(1, (plays + helped)::float8 / greatest(busy_at, 1))) / 100 as share
  ) m
$$;

update public.limit_kinds k set title = w.title, note = w.note
from (values
  ('video_rank_new',  'Village''s share for a new video, in percent',  'How much plays and likes on Village count, against views, likes and age on YouTube, while nobody here has watched it yet.'),
  ('video_rank_busy', 'Village''s share for a busy video, in percent', 'The same, once enough people here have played or liked it. In between it moves from one to the other.'),
  ('video_rank_at',   'Plays and likes that make a video busy',        'Plays by signed-in players, one a day each, and likes.')
) as w (kind, title, note)
where k.kind = w.kind;

-- 2. Added in passing ---------------------------------------------------------------------------------------------------------------
-- Anyone reading a guide may ask, signed in or not: it only answers which videos, never who is a moderator or who added what.
-- One in the guide's own list (pinned) is never in passing, whoever added it first: that's how a builder lifts one.
create or replace function public.guide_passersby(p_card uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select v.id
  from public.videos v
  join public.cards c on c.id = v.card_id
  join public.game_blocks b on b.game_id = c.game_id and b.block_key = c.block_key and b.type = 'guide'
  where v.card_id = p_card and v.status = 'live' and v.pinned is null
    and not exists (select 1 from public.card_revisions r join public.drafts d on d.id = r.draft_id
                    where r.card_id = c.id and d.status = 'stable' and d.author_id = v.added_by)
    and not exists (select 1 from public.moderators m where m.profile_id = v.added_by and (m.game_id is null or m.game_id = c.game_id))
    and not exists (select 1 from public.profiles p where p.id = v.added_by and p.is_founder)
$$;

-- 3. Who may call what ----------------------------------------------------------------------------------------------------------------
revoke execute on function public.video_points(bigint, bigint, timestamptz, bigint, bigint, bigint, numeric, numeric, numeric) from public, anon, authenticated;
revoke execute on function public.guide_passersby(uuid) from public;
grant execute on function public.guide_passersby(uuid) to anon, authenticated;

-- 4. The new scores, and a readout: the first four should say true ----------------------------------------------------------------------
select public.score_videos() as videos_scored;
select
  public.video_points(800000, 40000, now() - interval '30 days', 10, 1, 0, 30, 70, 20)
    > public.video_points(800000, 40000, now() - interval '30 days', 10, 0, 0, 30, 70, 20)                              as a_like_raises,
  has_function_privilege('anon', 'public.guide_passersby(uuid)', 'execute')                                             as everyone_sees_the_same_order,
  (select count(*) = 3 from public.limit_kinds where kind like 'video\_rank%' and title || note not like '%vote%')       as settings_say_likes,
  (select relrowsecurity from pg_class where oid = 'public.video_votes'::regclass)                                      as votes_are_protected,
  (select count(*) from public.video_votes where value = 1)                                                            as likes_so_far,
  (select count(*) from public.video_votes where value = -1)                                                           as didnt_help_no_longer_counted,
  (select count(*) from public.videos v where v.status = 'live' and exists (select 1 from public.guide_passersby(v.card_id) p where p = v.id)) as added_in_passing;
