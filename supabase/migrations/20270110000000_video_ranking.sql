-- Videos: ranked once a day, pinned ones first, and a guide's own videos (Build 58, 2026-12-29; docs/blocks/videos.md, "Ranking").
-- Run after 20270109000000_youtube_details.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- The site as it is keeps working after this. Safe to run twice: amounts already set are kept.
-- If 20270104000000_limit_settings.sql or 20270109000000_youtube_details.sql is ever run again, run this one again after it.
--
--   videos.score        0 to 1000, worked out by the daily job (score_videos), when a video is added, and when staff change a weight.
--                       Never while someone is looking at a page.
--   videos.pinned       its place among the ones that come first in its spot; empty for all others
--   pin_video()         a moderator puts one video first on an entry (a guide's order is set in its editor instead)
--   guide_videos()      when a guide goes live, the videos in its text ("videos": [{"id", "start"}]) become its own, in that order
--   three amounts       in limit_settings: Village's share for a new video (30), for a busy one (70), and what busy is (20)
--
-- Players add rows to `videos` themselves, so video_defaults sets both new columns: nobody can send a score or a pin along.
-- To undo: drop trigger guide_videos on public.card_pointers; drop function public.guide_videos(), public.pin_video(uuid, boolean),
--          public.score_videos(); run the two files named above again; delete from public.limit_settings where kind like 'video\_rank%';
--          delete from public.limit_kinds where kind like 'video\_rank%'. The two columns can stay.

do $$
begin
  if to_regclass('public.youtube_videos') is null or to_regclass('public.limit_kinds') is null then
    raise exception 'Run 20270104000000_limit_settings.sql and 20270109000000_youtube_details.sql first.';
  end if;
end $$;

-- 1. The columns, and the three amounts -------------------------------------------------------------------------------------
alter table public.videos add column if not exists score int not null default 0;
alter table public.videos add column if not exists pinned smallint;

-- single: one number for the whole village, not one per role (it's kept under 'villager'). low and high: what it may be.
alter table public.limit_kinds add column if not exists single boolean not null default false;
alter table public.limit_kinds add column if not exists low int not null default 0;
alter table public.limit_kinds add column if not exists high int not null default 1000;

insert into public.limit_kinds (kind, position, section, title, one, many, verb, doing, per, per_game, normal, note, single, low, high)
select k.kind, k.position, 'Which video comes first', k.title, 'point', 'points', 'use', 'Ranking', interval '1 day', false,
       jsonb_build_object('new', k.n, 'villager', k.n, 'starter', k.n, 'mod', k.n, 'archmod', k.n, 'admin', k.n), k.note, true, k.low, k.high
from (values
  ('video_rank_new',  200, 'Village''s share for a new video, in percent',  30, 0, 100,  'How much plays and votes on Village count, against views, likes and age on YouTube, while nobody here has watched it yet.'),
  ('video_rank_busy', 210, 'Village''s share for a busy video, in percent', 70, 0, 100,  'The same, once enough people here have played it or voted. In between it moves from one to the other.'),
  ('video_rank_at',   220, 'Plays and votes that make a video busy',        20, 1, 1000, 'Plays by signed-in players, one a day each, and votes.')
) as k (kind, position, title, n, low, high, note)
on conflict (kind) do update set position = excluded.position, section = excluded.section, title = excluded.title, normal = excluded.normal,
  note = excluded.note, single = excluded.single, low = excluded.low, high = excluded.high, per_game = excluded.per_game;

-- 2. The score ----------------------------------------------------------------------------------------------------------------
-- YouTube: views (half), likes and age (a quarter each; a year old counts half). Likes a creator hides are left out, not counted as none.
-- Village: plays, and how many of the votes say it helped. With no votes it's plays alone; from 5 votes on, the votes are most of it.
create or replace function public.video_points(views bigint, likes bigint, published timestamptz, plays bigint, helped bigint, not_helped bigint,
  share_new numeric, share_busy numeric, busy_at numeric) returns int
language sql stable set search_path = public as $$
  select round(1000 * ((1 - m.share) * m.youtube + m.share * ((1 - m.votes) * m.played + m.votes * m.liked)))::int
  from (
    select
      (0.5 * least(1, ln(1 + coalesce(views, 0)::float8) / ln(1000001::float8))
        + case when likes is null then 0 else 0.25 * least(1, ln(1 + likes::float8) / ln(50001::float8)) end
        + case when published is null then 0 else 0.25 * power(0.5::float8, greatest(0, extract(epoch from now() - published)::float8) / 31536000) end)
        / case when likes is null then 0.75 else 1 end                                                                      as youtube,
      plays::float8 / (plays + 3)                                                                                           as played,
      helped::float8 / (helped + not_helped + 1)                                                                            as liked,
      0.8 * least(1, (helped + not_helped)::float8 / 5)                                                                     as votes,
      (share_new + (share_busy - share_new) * least(1, (plays + helped + not_helped)::float8 / greatest(busy_at, 1))) / 100 as share
  ) m
$$;

-- One of the three amounts: what staff set, else the normal one.
create or replace function public.video_rank_amount(k text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select s.amount from public.limit_settings s where s.kind = k and s.role = 'villager' and s.game_id is null),
                  (select (d.normal ->> 'villager')::int from public.limit_kinds d where d.kind = k))::numeric
$$;

-- Every live video, for the daily job and after a weight changes. Writes only the ones whose score moved; answers how many.
-- Plays from signed-out visitors are stored but never counted, as in video_tallies(): they're cheap to fake.
create or replace function public.score_videos() returns int
language plpgsql security definer set search_path = public as $$
declare n int; share_new numeric := public.video_rank_amount('video_rank_new'); share_busy numeric := public.video_rank_amount('video_rank_busy');
  busy_at numeric := public.video_rank_amount('video_rank_at');
begin
  update public.videos v set score = s.points
  from (
    select x.id, public.video_points(y.views, y.likes, y.published_at, coalesce(p.plays, 0), coalesce(t.helped, 0), coalesce(t.not_helped, 0), share_new, share_busy, busy_at) as points
    from public.videos x
    left join public.youtube_videos y on y.youtube_id = x.youtube_id
    left join (select vp.video_id, count(*) as plays from public.video_plays vp where vp.viewer not like 'session:%' group by 1) p on p.video_id = x.id
    left join (select vv.video_id, count(*) filter (where vv.value = 1) as helped, count(*) filter (where vv.value = -1) as not_helped
               from public.video_votes vv group by 1) t on t.video_id = x.id
    where x.status = 'live'
  ) s
  where s.id = v.id and v.score is distinct from s.points;
  get diagnostics n = row_count;
  return n;
end $$;

-- As in 20261108180000_videos.sql, and: a new video gets its first score here, and no pin, whatever was sent.
create or replace function public.video_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
declare y public.youtube_videos%rowtype;
begin
  if new.card_id is not null then
    new.game_id := (select game_id from public.cards where id = new.card_id);
    if new.game_id is null then
      raise exception 'That entry isn''t in the app.' using errcode = 'P0001';
    end if;
  elsif new.block_key is not null then
    if not exists (select 1 from public.game_blocks where game_id = new.game_id and block_key = new.block_key) then
      raise exception 'That Block isn''t in the app.' using errcode = 'P0001';
    end if;
  elsif not exists (select 1 from public.app_pages where game_id = new.game_id and page_key = new.page_key) then
    raise exception 'That Page isn''t in the app.' using errcode = 'P0001';
  end if;
  new.status := 'live';
  new.removed_by := null;
  new.removed_at := null;
  new.created_at := now();
  if coalesce(current_setting('village.guide_videos', true), '') <> 'on' then new.pinned := null; end if;
  select * into y from public.youtube_videos x where x.youtube_id = new.youtube_id;
  new.score := public.video_points(y.views, y.likes, y.published_at, 0, 0, 0,
    public.video_rank_amount('video_rank_new'), public.video_rank_amount('video_rank_busy'), public.video_rank_amount('video_rank_at'));
  return new;
end $$;

-- 3. A guide's own videos -------------------------------------------------------------------------------------------------------
-- They're written in its editor and travel with the update, so they're voted on and published like the rest of it. When that version
-- goes live they become the guide's videos, in the builder's order; one taken off the list leaves the guide. Videos players added under
-- the guide stay as they are. One a moderator took down doesn't come back this way. Never stops a publish.
create or replace function public.guide_videos() returns trigger
language plpgsql security definer set search_path = public as $$
declare list jsonb; was jsonb; by_whom uuid; x jsonb; yt text; kept text[] := '{}';
begin
  if new.channel <> 'stable' then return null; end if;
  select r.content -> 'videos', coalesce(d.author_id, r.created_by) into list, by_whom
  from public.card_revisions r left join public.drafts d on d.id = r.draft_id where r.id = new.revision_id;
  if tg_op = 'UPDATE' then select r.content -> 'videos' into was from public.card_revisions r where r.id = old.revision_id; end if;
  if list is null and was is null then return null; end if;
  begin
    perform set_config('village.guide_videos', 'on', true);
    for x in select e.value from jsonb_array_elements(case when jsonb_typeof(list) = 'array' then list else '[]' end) with ordinality e where e.ordinality <= 12 order by e.ordinality loop
      yt := x ->> 'id';
      if yt is null or yt !~ '^[A-Za-z0-9_-]{11}$' or yt = any(kept) then continue; end if;
      kept := kept || yt;
      insert into public.videos as v (card_id, youtube_id, start_seconds, added_by, pinned)
      values (new.card_id, yt, case when x ->> 'start' ~ '^[0-9]{1,5}$' then least((x ->> 'start')::int, 86400) else 0 end, by_whom, cardinality(kept))
      on conflict (card_id, youtube_id) do update set pinned = excluded.pinned, start_seconds = excluded.start_seconds, status = 'live', removed_at = null
      where v.status = 'live' or v.removed_by is null;
    end loop;
    update public.videos v set status = 'removed', removed_at = now(), pinned = null
    where v.card_id = new.card_id and v.status = 'live' and v.pinned is not null and v.youtube_id <> all(kept);
    perform set_config('village.guide_videos', '', true);
  exception when others then
    raise warning 'Videos of guide % not updated: %', new.card_id, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists guide_videos on public.card_pointers;
create trigger guide_videos after insert or update of revision_id on public.card_pointers
  for each row execute function public.guide_videos();

-- A guide's videos were checked when it was: publishing it never runs into its writer's own limits.
create or replace function public.videos_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('village.guide_videos', true), '') = 'on' then return new; end if;
  perform public.limit_hold('video', new.added_by, new.game_id);
  perform public.limit_hold('video_day', new.added_by, new.game_id);
  return new;
end $$;

-- 4. Pinning one on any other entry ------------------------------------------------------------------------------------------------
create or replace function public.pin_video(v uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); vid public.videos;
begin
  select * into vid from public.videos x where x.id = v and x.status = 'live';
  if vid.id is null then raise exception 'That video isn''t here.' using errcode = 'P0001'; end if;
  if me is null or not public.is_moderator(vid.game_id) then
    raise exception 'Only this game''s moderators can pin a video.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.cards c join public.game_blocks b on b.game_id = c.game_id and b.block_key = c.block_key where c.id = vid.card_id and b.type = 'guide') then
    raise exception 'A guide''s videos are put in order in its editor.' using errcode = 'P0001';
  end if;
  if not public.count_write('video_pin', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 pins an hour at most.' using errcode = 'P0001';
  end if;
  -- One pin per spot: a new one takes the place of the last.
  update public.videos x set pinned = case when p_on and x.id = v then 1 end
  where x.game_id = vid.game_id and x.card_id is not distinct from vid.card_id and x.block_key is not distinct from vid.block_key
    and x.page_key is not distinct from vid.page_key and (x.id = v or x.pinned is not null);
  perform public.mod_note(case when p_on then 'video_pinned' else 'video_unpinned' end, vid.game_id, vid.added_by, p_ref => v::text);
end $$;

-- 5. The daily job also looks after videos waiting in a guide's update -----------------------------------------------------------------
-- Without this their details would be tidied away a day after they were pasted, before anyone published the guide. 12 an update
-- and 200 in all, newest first, so a pile of updates can't use up the day's YouTube allowance.
create or replace function public.draft_videos() returns setof text
language sql stable set search_path = public as $$
  select w.id from (
    select e.value ->> 'id' as id, max(d.created_at) as at
    from public.drafts d
    cross join lateral jsonb_array_elements(case when jsonb_typeof(d.content -> 'videos') = 'array' then d.content -> 'videos' else '[]' end) with ordinality e
    where d.status in ('checking', 'open', 'approved', 'preview') and d.content ? 'videos' and e.ordinality <= 12
    group by 1
  ) w
  where w.id ~ '^[A-Za-z0-9_-]{11}$' order by w.at desc limit 200
$$;

create or replace function public.videos_to_refresh() returns text[]
language sql stable set search_path = public as $$
  select coalesce(array_agg(distinct a.id), '{}')
  from (select v.youtube_id as id from public.videos v where v.status = 'live' union all select public.draft_videos()) a
$$;

-- As in 20270109000000_youtube_details.sql, except that the tidying keeps what a waiting update still needs.
create or replace function public.save_youtube(p_channels jsonb, p_videos jsonb, p_tidy boolean default false)
returns table (channels_written int, videos_written int, deleted int)
language plpgsql set search_path = public as $$
#variable_conflict use_column
declare n int;
begin
  insert into public.youtube_channels as t (id, name, handle, avatar_url, subscribers)
  select distinct on (s.id) s.id, s.name, s.handle, s.avatar_url, s.subscribers
  from jsonb_to_recordset(coalesce(p_channels, '[]')) as s (id text, name text, handle text, avatar_url text, subscribers bigint)
  left join public.youtube_channels old on old.id = s.id
  where old.id is null
     or (old.name, old.handle, old.avatar_url, old.subscribers) is distinct from (s.name, s.handle, s.avatar_url, s.subscribers)
  order by s.id
  on conflict (id) do update set name = excluded.name, handle = excluded.handle, avatar_url = excluded.avatar_url,
    subscribers = excluded.subscribers, changed_at = now();
  get diagnostics channels_written = row_count;

  insert into public.youtube_videos as t (youtube_id, state, channel_id, title, thumb_url, seconds, published_at, views, likes)
  select distinct on (s.youtube_id) s.youtube_id, s.state, s.channel_id, s.title, s.thumb_url, s.seconds, s.published_at, s.views, s.likes
  from (
    -- One that can't be watched here keeps only its mark.
    select r.youtube_id, r.state,
           case when r.state = 'ok' then r.channel_id end   as channel_id,
           case when r.state = 'ok' then r.title end        as title,
           case when r.state = 'ok' then r.thumb_url end    as thumb_url,
           case when r.state = 'ok' then r.seconds end      as seconds,
           case when r.state = 'ok' then r.published_at end as published_at,
           case when r.state = 'ok' then r.views end        as views,
           case when r.state = 'ok' then r.likes end        as likes
    from jsonb_to_recordset(coalesce(p_videos, '[]')) as r
      (youtube_id text, state text, channel_id text, title text, thumb_url text, seconds int, published_at timestamptz, views bigint, likes bigint)
  ) s
  left join public.youtube_videos old on old.youtube_id = s.youtube_id
  where old.youtube_id is null
     or (old.state, old.channel_id, old.title, old.thumb_url, old.seconds, old.published_at, old.views, old.likes)
        is distinct from (s.state, s.channel_id, s.title, s.thumb_url, s.seconds, s.published_at, s.views, s.likes)
  order by s.youtube_id
  on conflict (youtube_id) do update set state = excluded.state, channel_id = excluded.channel_id, title = excluded.title,
    thumb_url = excluded.thumb_url, seconds = excluded.seconds, published_at = excluded.published_at,
    views = excluded.views, likes = excluded.likes, changed_at = now();
  get diagnostics videos_written = row_count;

  deleted := 0;
  if p_tidy then
    -- The day's grace is for a video being added right now: its details are saved a moment before it is.
    delete from public.youtube_videos y
    where y.changed_at < now() - interval '1 day'
      and not exists (select 1 from public.videos v where v.youtube_id = y.youtube_id and v.status = 'live')
      and y.youtube_id not in (select public.draft_videos());
    get diagnostics deleted = row_count;
    delete from public.youtube_channels c
    where not exists (select 1 from public.youtube_videos y where y.channel_id = c.id);
    get diagnostics n = row_count;
    deleted := deleted + n;
  end if;
  return next;
end $$;

-- 6. The settings screen knows a single number --------------------------------------------------------------------------------------------
-- Both as in 20270104000000_limit_settings.sql, plus single, low and high.
create or replace function public.staff_limits(p_game text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare made jsonb;
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'Settings are for ArchMods and the Admin.' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object(
    'kind', d.kind, 'section', d.section, 'title', d.title, 'note', d.note, 'per_game', d.per_game,
    'single', d.single, 'low', d.low, 'high', d.high,
    'games', (select coalesce(jsonb_agg(distinct x.game_id), '[]') from public.limit_settings x where x.kind = d.kind and x.game_id is not null),
    'normal', d.normal,
    'village', (select coalesce(jsonb_object_agg(x.role, x.amount), '{}') from public.limit_settings x where x.kind = d.kind and x.game_id is null),
    'game', (select coalesce(jsonb_object_agg(x.role, x.amount), '{}') from public.limit_settings x where x.kind = d.kind and x.game_id = p_game)
  ) order by d.position) into made
  from public.limit_kinds d where p_game is null or d.per_game;
  return coalesce(made, '[]');
end $$;

create or replace function public.set_limit(p_kind text, p_game text, p_amounts jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); d public.limit_kinds%rowtype; s public.limit_settings%rowtype;
  r text; v jsonb; amt int; said text := '';
  names jsonb := '{"new":"New accounts","villager":"Villagers","starter":"Starters","mod":"Game mods","archmod":"ArchMods","admin":"Admin"}';
begin
  if me is null or not public.runs_village(me) then raise exception 'Settings are for ArchMods and the Admin.' using errcode = 'P0001'; end if;
  select * into d from public.limit_kinds x where x.kind = p_kind;
  if d.kind is null then raise exception 'That limit isn''t here.' using errcode = 'P0001'; end if;
  if p_game is not null then
    if not d.per_game then raise exception 'That one is the same in every game.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.games g where g.id = p_game and g.status <> 'archived') then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  end if;
  if p_amounts is null or jsonb_typeof(p_amounts) <> 'object' or p_amounts = '{}' then raise exception 'Nothing to change.' using errcode = 'P0001'; end if;
  if not public.count_write('limit_set', me, 100, interval '1 hour') then
    raise exception 'Slow down a little: 100 changes to settings an hour at most.' using errcode = 'P0001';
  end if;
  -- One change to a limit at a time.
  perform 1 from public.limit_kinds x where x.kind = p_kind for update;
  for r, v in select e.key, e.value from jsonb_each(p_amounts) e order by array_position(array['new', 'villager', 'starter', 'mod', 'archmod', 'admin'], e.key) loop
    if names ->> r is null then raise exception 'That role isn''t here.' using errcode = 'P0001'; end if;
    if d.single then
      -- One number for everyone, never empty.
      if r <> 'villager' then raise exception 'That one is a single number.' using errcode = 'P0001'; end if;
      if v <> '"normal"' and not (jsonb_typeof(v) = 'number' and v::text ~ '^[0-9]{1,4}$' and v::text::int between d.low and d.high) then
        raise exception 'Use a whole number from % to %.', d.low, d.high using errcode = 'P0001';
      end if;
    end if;
    if r = 'admin' and not exists (select 1 from public.profiles p where p.id = me and p.is_founder) then
      raise exception 'Only the Admin changes the Admin''s own limits.' using errcode = 'P0001';
    end if;
    if v = '"normal"' then
      delete from public.limit_settings x where x.kind = p_kind and x.role = r and x.game_id is not distinct from p_game;
      said := said || ', ' || case when d.single then 'back to normal' else (names ->> r) || case when p_game is null then ' back to normal' else ' as the village' end end;
      continue;
    end if;
    if jsonb_typeof(v) = 'null' then
      if r not in ('mod', 'archmod', 'admin') then raise exception '% always keep a number, 1000 at most.', names ->> r using errcode = 'P0001'; end if;
      amt := null;
    elsif jsonb_typeof(v) = 'number' and v::text ~ '^[0-9]{1,4}$' and v::text::int <= 1000 then amt := v::text::int;
    else raise exception 'Use a whole number from 0 to 1000.' using errcode = 'P0001'; end if;
    insert into public.limit_settings (kind, role, game_id, amount, set_by) values (p_kind, r, p_game, amt, me)
    on conflict (kind, role, coalesce(game_id, '')) do update set amount = excluded.amount, set_by = excluded.set_by, set_at = now();
    said := said || ', ' || case when d.single then amt::text else (names ->> r) || ' ' || case when amt is null then 'no limit' when amt = 0 then 'off' else amt::text end end;
  end loop;
  perform public.mod_note('limits_changed', p_game, null, p_ref => p_kind, p_subject => d.title || ': ' || substr(said, 3));
  -- A new weight counts at once.
  if p_kind like 'video\_rank%' then perform public.score_videos(); end if;
end $$;

-- 7. Who may call what ------------------------------------------------------------------------------------------------------------------------
revoke execute on function public.video_points(bigint, bigint, timestamptz, bigint, bigint, bigint, numeric, numeric, numeric),
  public.video_rank_amount(text), public.score_videos(), public.guide_videos(), public.draft_videos(), public.pin_video(uuid, boolean),
  public.videos_to_refresh(), public.save_youtube(jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.pin_video(uuid, boolean) to authenticated;
revoke execute on function public.staff_limits(text), public.set_limit(text, text, jsonb) from public, anon;
grant execute on function public.staff_limits(text), public.set_limit(text, text, jsonb) to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select on public.drafts to service_role;
    grant execute on function public.score_videos(), public.draft_videos(), public.videos_to_refresh(), public.save_youtube(jsonb, jsonb, boolean) to service_role;
  end if;
end $$;

-- 8. The first scores, and a readout: the first four should say true ------------------------------------------------------------------------------
select public.score_videos() as videos_scored;
select
  not exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['score_videos()', 'draft_videos()', 'save_youtube(jsonb, jsonb, boolean)']) f
    where has_function_privilege(r, 'public.' || f, 'execute'))                                                        as only_the_server_scores,
  has_function_privilege('authenticated', 'public.pin_video(uuid, boolean)', 'execute')
    and not has_function_privilege('anon', 'public.pin_video(uuid, boolean)', 'execute')                                as pins_need_signing_in,
  not has_table_privilege('authenticated', 'public.videos', 'update')                                                  as no_player_changes_a_score,
  (select count(*) = 3 from public.limit_kinds where single)                                                           as three_amounts,
  (select count(*) from public.videos where status = 'live')                                                           as live_videos,
  (select max(score) from public.videos where status = 'live')                                                         as best_score;
