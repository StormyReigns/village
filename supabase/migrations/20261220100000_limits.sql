-- Limits and tighter grants (launch audit 2026-12-20, batch C: findings 5, 10, 12, 13, 16 and 17;
-- audit/2026-12-20-report.md). Safe to run twice. Run after 20261220000000_moderator_powers.sql.
-- Run it in the SQL Editor as usual (the postgres role). Nothing else needs to run with it.
--
-- One account or one script can't flood a game or the storage, signed-out visitors can only call what the
-- signed-out site uses, and nothing a real builder does comes near a limit:
--
--   drafts        300 a day per author (single Drafts; batch rows keep their own 3 batches a day, 200 rows each),
--                 and 20 KB of content (a map or list setup keeps its 200 KB, as ship_setup already checks). Village
--                 moderators skip the daily count. The most anyone has sent in a day so far is 100.
--   votes         120 an hour each for Draft votes, batch votes and Community votes, like video votes. Changing a
--                 vote counts like a new one. Counted in write_log, a private table only these checks read, so a
--                 vote flipped back and forth still counts every time.
--   reports       "Was this right?" reports: 20 an hour, like flags.
--   draft views   1000 a day per viewer; past that a view simply isn't recorded (no error).
--   pictures      50 a day per person across chat-images, guide-pictures and map-pictures, and the first folder
--                 must be a real game. Village moderators skip the count (one day of guide pictures was 80).
--   video plays   ranking counts signed-in plays only. Signed-out plays are still stored, but never move a video up.
--   grants        new functions no longer run for signed-out visitors (anon) or everyone (public) by default.
--                 Every existing function that needs sign-in and every trigger function loses anon. The read-only
--                 ones the signed-out site uses keep it (list in section 5).
--   search_path   fixed on the 5 helper functions that had none.
--   warnings      the 7 functions that swallowed errors with "when others then null" now log a warning saying what
--                 failed. Publishing still never fails because of them.
--
-- Like drafts_client_guard (20261220000000), drafts_slow_down deliberately raises: it runs only on a new Draft
-- (never on publishing, which is an update), and it lets batch rows through untouched.

-- 0. New functions stop running for anon and public by default ------------------------------------------------------
-- The postgres role's defaults. supabase_admin's can't be changed from here (postgres isn't a member of it); the
-- attempt is logged, and the readout at the end says whether it worked. supabase_admin doesn't make our functions.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon;
do $$
begin
  execute 'alter default privileges for role supabase_admin revoke execute on functions from public';
  execute 'alter default privileges for role supabase_admin in schema public revoke execute on functions from anon';
exception when others then
  raise notice 'supabase_admin''s default privileges were left as they are: %', sqlerrm;
end $$;

-- The count of writes that can be changed back and forth (votes) or deleted (pictures) -------------------------------
create table if not exists public.write_log (
  id   bigint generated always as identity primary key,
  who  uuid not null,
  kind text not null,
  at   timestamptz not null default now()
);
create index if not exists write_log_who_kind_at on public.write_log (who, kind, at);
alter table public.write_log enable row level security;
-- No policies: only count_write() reads and writes it.
revoke all on public.write_log from public, anon, authenticated;

-- True and counts one more if `me` has made fewer than `cap` writes of this kind within `per`; else false.
-- Older rows of that person and kind are cleared as it goes, so the table stays small.
create or replace function public.count_write(k text, me uuid, cap int, per interval) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.write_log w where w.who = me and w.kind = k and w.at < now() - per;
  select count(*) into n from public.write_log w where w.who = me and w.kind = k;
  if n >= cap then return false; end if;
  insert into public.write_log (who, kind) values (me, k);
  return true;
end $$;
revoke execute on function public.count_write(text, uuid, int, interval) from public, anon, authenticated;

-- 1. Drafts: 300 a day, 20 KB ----------------------------------------------------------------------------------------
create or replace function public.drafts_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.action = 'setup' then
    if octet_length(new.content::text) > 200000 then
      raise exception 'That setup is too big to send.' using errcode = 'P0001';
    end if;
  elsif octet_length(new.content::text) > 20000 then
    raise exception 'That''s too long to send. Split it into smaller changes.' using errcode = 'P0001';
  end if;
  -- Batch rows keep their batch's limits; the SQL Editor and seeds (no one signed in) aren't counted.
  if new.batch_id is not null or auth.uid() is null or public.is_village_moderator() then return new; end if;
  select count(*) into n from public.drafts
  where author_id = new.author_id and batch_id is null and created_at > now() - interval '1 day';
  if n >= 300 then
    raise exception 'That''s a lot of drafts for one day. You can send more tomorrow.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists drafts_slow_down on public.drafts;
create trigger drafts_slow_down before insert on public.drafts
  for each row execute function public.drafts_slow_down();

-- The same size rule for every way in. Every Draft today is under it (the biggest entry Draft is about 1 KB, the
-- biggest setup about 20 KB). Nothing updates a Draft's content after it's sent, so publishing can't trip it.
alter table public.drafts drop constraint if exists drafts_content_size;
alter table public.drafts add constraint drafts_content_size
  check (octet_length(content::text) <= case when action = 'setup' then 200000 else 20000 end);

-- Indexes for the counts below, so each check stays a quick lookup as the tables grow. drafts_author_idx has the
-- same name and shape as the one in 20261124000000_inbox_news.sql (not run yet), so either can come first.
create index if not exists drafts_author_idx on public.drafts (author_id, created_at);
create index if not exists reports_reporter_idx on public.reports (reporter_id, created_at);
create index if not exists draft_views_viewer_idx on public.draft_views (viewer_key, day);

-- 2. Votes, reports and views ----------------------------------------------------------------------------------------
-- One function for the three vote tables (each has voter_id and value). The app changes a vote with an upsert, which
-- runs the insert trigger and then the update trigger for the same row: the insert counts it, and leaves a note for
-- this transaction so the update doesn't count it twice. A plain update (no upsert) counts on its own.
create or replace function public.votes_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if current_setting('village.vote_counted', true) = tg_table_name then
      perform set_config('village.vote_counted', '', true);
      return new;
    end if;
    if new.value is not distinct from old.value then return new; end if;
  end if;
  if not public.count_write(tg_table_name, new.voter_id, 120, interval '1 hour') then
    raise exception 'Slow down a little: 120 votes an hour at most.' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then perform set_config('village.vote_counted', tg_table_name, true); end if;
  return new;
end $$;
drop trigger if exists votes_slow_down on public.draft_votes;
create trigger votes_slow_down before insert or update on public.draft_votes
  for each row execute function public.votes_slow_down();
drop trigger if exists votes_slow_down on public.batch_votes;
create trigger votes_slow_down before insert or update on public.batch_votes
  for each row execute function public.votes_slow_down();
drop trigger if exists votes_slow_down on public.community_votes;
create trigger votes_slow_down before insert or update on public.community_votes
  for each row execute function public.votes_slow_down();

-- "Was this right?" reports: 20 an hour, like flags. Players only add them (moderators handle them).
create or replace function public.reports_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return new; end if;
  select count(*) into n from public.reports
  where reporter_id = new.reporter_id and created_at > now() - interval '1 hour';
  if n >= 20 then
    raise exception 'Slow down a little: 20 reports an hour at most.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists reports_slow_down on public.reports;
create trigger reports_slow_down before insert on public.reports
  for each row execute function public.reports_slow_down();

-- Draft views: one row per viewer, Draft and day already. Past 1000 Drafts in a day a view isn't recorded; the app
-- never shows an error for a view. A view is always for today (the app never sends a day), so other days can't be
-- used to get round the count.
create or replace function public.draft_views_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return new; end if;
  new.day := current_date;
  select count(*) into n from public.draft_views
  where viewer_key = new.viewer_key and day = new.day;
  if n >= 1000 then return null; end if;
  return new;
end $$;
drop trigger if exists draft_views_slow_down on public.draft_views;
create trigger draft_views_slow_down before insert on public.draft_views
  for each row execute function public.draft_views_slow_down();

-- 3. Pictures: 50 a day, in a real game's folder ---------------------------------------------------------------------
-- Uploads are counted in write_log, so deleting a picture doesn't free up the day's count. The three buckets' own
-- size and type limits stay. Other buckets (the avatars one, once its migration runs) aren't touched.
create or replace function public.picture_upload_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if new.bucket_id not in ('chat-images', 'guide-pictures', 'map-pictures') then return new; end if;
  if me is null then return new; end if;  -- the dashboard and the service key
  if not exists (select 1 from public.games g where g.id = split_part(new.name, '/', 1)) then
    raise exception 'Pictures go in a game''s folder.' using errcode = 'P0001';
  end if;
  if not public.is_village_moderator() and not public.count_write('picture', me, 50, interval '1 day') then
    raise exception 'Slow down a little: 50 pictures a day at most. You can add more tomorrow.' using errcode = 'P0001';
  end if;
  return new;
end $$;
-- Guarded, because the test database has no storage.
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop trigger if exists picture_upload_check on storage.objects';
    execute 'create trigger picture_upload_check before insert on storage.objects
               for each row execute function public.picture_upload_check()';
  end if;
end $$;

-- 4. Video plays: ranking counts signed-in plays only ----------------------------------------------------------------
-- As in 20261219200000_video_tidy.sql, except plays from a signed-out session ('session:...') aren't counted.
create or replace function public.video_tallies(ids uuid[])
returns table (video_id uuid, helped int, not_helped int, plays int)
language sql stable security definer set search_path = public as $$
  select v.id,
         (select count(*) from public.video_votes vv where vv.video_id = v.id and vv.value = 1)::int,
         (select count(*) from public.video_votes vv where vv.video_id = v.id and vv.value = -1)::int,
         (select count(*) from public.video_plays p where p.video_id = v.id and p.viewer not like 'session:%')::int
  from public.videos v
  where v.id = any(ids[1:500]) and v.status = 'live'
$$;

-- 6. Fixed search_path on the 5 helpers that had none ----------------------------------------------------------------
-- (Before section 5, which doesn't care.) All five are plain immutable helpers; public is what the rest use.
alter function public.community_link_ok(text) set search_path = public;
alter function public.discord_safe(text, integer) set search_path = public;
alter function public.game_wiki_ok(jsonb) set search_path = public;
alter function public.village_url() set search_path = public;
alter function public.wilson_lower(numeric, numeric, numeric) set search_path = public;

-- 7. Warnings instead of silent catches ------------------------------------------------------------------------------
-- Each one is the live version unchanged, except that "when others then null" now logs what failed (Supabase →
-- Logs → Postgres shows warnings). The step is still skipped and the publish, decision or vote still goes through.

create or replace function public.batch_notes(b public.draft_batches, shipped integer, aside integer) returns void
language plpgsql security definer set search_path = public as $$
declare
  page text;
  who  text;
  href text;
  line text;
  gtitle text;
begin
  select page_key into page from public.game_blocks where game_id = b.game_id and block_key = b.block_key;
  select title into gtitle from public.games where id = b.game_id;
  -- Notes must never undo a decision: if writing one fails, it's skipped (and logged).
  begin
    insert into public.chat_messages (game_id, author_id, body, block_key, thread_key, kind, event)
    values (b.game_id, coalesce(b.decided_by, b.author_id),
      left(case when b.status = 'stable' then b.title || ' is now in the app.'
                else b.title || ' was declined' || coalesce(': ' || b.decline_reason, '.') end, 4000),
      page, 'block:' || b.block_key, 'system',
      jsonb_build_object('type', case when b.status = 'stable' then 'batch_published' else 'batch_declined' end,
        'batch', b.id, 'author', b.author_id, 'shipped', shipped, 'aside', aside, 'reason', b.decline_reason));
  exception when others then
    raise warning 'Chat note for batch % skipped: %', b.id, sqlerrm;
  end;
  begin
    insert into public.inbox (profile_id, game_id, type, payload)
    values (b.author_id, b.game_id, case when b.status = 'stable' then 'batch_published' else 'batch_declined' end,
      jsonb_build_object('batch', b.id,
        'title', case when b.status = 'stable' then b.title || ' is in the ' || coalesce(gtitle, 'game') || ' app'
                      else b.title || ' wasn''t published' end,
        'body', case when b.status <> 'stable' then coalesce(b.decline_reason, '')
                     when aside > 0 then shipped || ' published. ' || aside || ' set aside as Drafts of their own, because those entries changed since you sent them or couldn''t be published.'
                     else 'Thanks for filling in ' || shipped || ' entries.' end,
        'href', '/g/' || b.game_id || '/workshop'));
  exception when others then
    raise warning 'Inbox note for batch % skipped: %', b.id, sqlerrm;
  end;
  -- Discord: one line for the batch, when the game's server takes "New in the app".
  if b.status = 'stable' and shipped > 0 then
    begin
      if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'discord_hooks')
         and exists (select 1 from public.discord_hooks h where h.game_id = b.game_id and h.status = 'ok' and 'published' = any(h.kinds)) then
        select coalesce(nullif(pr.display_name, ''), pr.username) into who from public.profiles pr where pr.id = b.author_id;
        href := public.village_url() || '/g/' || b.game_id || coalesce('/' || page || '/' || b.block_key, '');
        line := '• [' || public.discord_safe(b.title) || '](' || href || ') · found by ' || public.discord_safe(coalesce(who, 'a villager'), 40);
        insert into public.discord_outbox (game_id, kind, line, ref_id) values (b.game_id, 'published', line, b.id)
        on conflict do nothing;
      end if;
    exception when others then
      raise warning 'Discord line for batch % skipped: %', b.id, sqlerrm;
    end;
  end if;
end $$;

create or replace function public.draft_answers_question() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.question_id is null or new.status is not distinct from old.status or new.status <> 'stable' then return new; end if;
  begin
    update public.questions
    set status = 'answered',
        reply = coalesce(nullif(trim(new.reply), ''), 'Updated ' || new.title),
        answer_card_id = new.card_id, answer_draft_id = new.id,
        answered_by = new.author_id, answered_at = now()
    where id = new.question_id and status = 'open';
    if found then perform public.send_question_reply(new.question_id); end if;
  exception when others then
    raise warning 'Question % not marked answered by Draft %: %', new.question_id, new.id, sqlerrm;
  end;
  return new;
end $$;

create or replace function public.draft_chat_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  page text;
  thread text;
  gone boolean := new.action = 'remove';
begin
  if new.status is not distinct from old.status or new.status not in ('stable', 'declined') then return new; end if;
  -- A note must never undo a publish: if writing it fails for any reason, it's skipped (and logged).
  begin
    select page_key into page from public.game_blocks where game_id = new.game_id and block_key = new.block_key;
    thread := case when new.card_id is null then 'draft:' || new.id else 'card:' || new.card_id end;
    -- The note carries the moderator who decided (the Draft's author if unknown); the chat
    -- shows it as the Village's note, naming both the author and the moderator.
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (
      new.game_id,
      coalesce(new.decided_by, new.author_id),
      left(case
        when new.status = 'stable' and gone then coalesce(nullif(new.content ->> 'name', ''), new.title) || ' was removed from the app.'
        when new.status = 'stable' then new.title || ' is now in the app.'
        else new.title || ' was declined' || coalesce(': ' || new.decline_reason, '.') end, 4000),
      page, new.id, thread, 'system',
      jsonb_build_object(
        'type', case when new.status = 'stable' then 'published' else 'declined' end,
        'draft', new.id,
        'author', new.author_id,
        'before', new.base_revision_id,
        'isNew', old.card_id is null,
        'removed', gone,
        'reason', new.decline_reason));
  exception when others then
    raise warning 'Chat note for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $$;

create or replace function public.game_votes_launch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if (select count(*) from public.game_votes where game_id = new.game_id) >= 5 then
      update public.games
      set status = case when release_date is not null and release_date > current_date then 'prelaunch' else 'live' end,
          launched_at = now()
      where id = new.game_id and status = 'draft';
    end if;
  exception when others then
    -- Never fail the vote: a moderator can launch it instead.
    raise warning 'Game % not launched by its votes: %', new.game_id, sqlerrm;
  end;
  return new;
end $$;

create or replace function public.inbox_draft_decided() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ename text; bkey text; btype text; slug text; pkey text;
  gone boolean := (to_jsonb(new) ->> 'action') = 'remove';
begin
  if new.status is not distinct from old.status or new.status not in ('stable', 'declined') then return new; end if;
  -- Deciding your own Draft isn't news to you.
  if new.decided_by is not distinct from new.author_id then return new; end if;
  begin
    if new.status = 'stable' and new.card_id is not null and not gone then
      select cd.block_key, cd.slug, b.page_key, b.type, rev.content ->> 'name' into bkey, slug, pkey, btype, ename
      from public.cards cd
      left join public.game_blocks b on b.game_id = cd.game_id and b.block_key = cd.block_key
      left join public.card_pointers p on p.card_id = cd.id and p.channel = 'stable'
      left join public.card_revisions rev on rev.id = p.revision_id
      where cd.id = new.card_id;
    end if;
    insert into public.inbox (profile_id, game_id, type, payload)
    values (new.author_id, new.game_id,
      case when new.status = 'stable' then 'draft_published' else 'draft_declined' end,
      jsonb_strip_nulls(jsonb_build_object(
        'draft', new.id, 'title', left(new.title, 120), 'by', new.decided_by,
        'removed', case when gone then true end,
        'fresh', case when new.status = 'stable' and not gone and old.card_id is null and new.card_id is not null then true end,
        'reason', case when new.status = 'declined' then left(trim(new.decline_reason), 300) end,
        'card', new.card_id, 'entry', left(ename, 80), 'block', bkey, 'blockType', btype, 'slug', slug, 'page', pkey)));
  exception when others then
    raise warning 'Inbox note for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $$;

create or replace function public.restore_entry(draft uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  d    public.drafts;
  rid  bigint;
  page text;
begin
  select * into d from public.drafts where id = draft;
  if d.id is null or d.action <> 'remove' then raise exception 'That isn''t a removal.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not public.is_moderator(d.game_id) then
    raise exception 'Only this game''s moderators can bring an entry back.' using errcode = 'P0001';
  end if;
  if d.status <> 'stable' then raise exception 'That entry was never removed.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.card_pointers where card_id = d.card_id and channel = 'stable') then
    raise exception 'That entry is already back in the app.' using errcode = 'P0001';
  end if;

  select max(id) into rid from public.card_revisions where card_id = d.card_id;
  if rid is null then raise exception 'That entry has no versions to bring back.' using errcode = 'P0001'; end if;

  insert into public.card_pointers (card_id, channel, revision_id, updated_by)
  values (d.card_id, 'stable', rid, auth.uid());

  -- The chat note must never undo bringing it back.
  begin
    select page_key into page from public.game_blocks where game_id = d.game_id and block_key = d.block_key;
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (
      d.game_id, auth.uid(),
      left(coalesce(nullif((select content ->> 'name' from public.card_revisions where id = rid), ''), d.title) || ' is back in the app.', 4000),
      page, d.id, 'card:' || d.card_id, 'system',
      jsonb_build_object('type', 'published', 'draft', d.id, 'author', d.author_id, 'before', null,
                         'isNew', false, 'restored', true, 'reason', null));
  exception when others then
    raise warning 'Chat note for bringing back Draft % skipped: %', d.id, sqlerrm;
  end;

  return rid;
end $$;

create or replace function public.set_aside_row(draft uuid, note text) returns void
language plpgsql security definer set search_path = public as $$
declare d public.drafts; b public.draft_batches; who text;
begin
  if auth.uid() is null then raise exception 'Sign in to set a row aside.' using errcode = 'P0001'; end if;
  select * into d from public.drafts where id = draft for update;
  if d.id is null or d.batch_id is null then raise exception 'That row isn''t in a batch.' using errcode = 'P0001'; end if;
  select * into b from public.draft_batches where id = d.batch_id;
  if b.status <> 'open' then raise exception 'This batch has already been decided.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(note, ''))) < 3 then
    raise exception 'Say in a few words what''s off, so it can be fixed.' using errcode = 'P0001';
  end if;
  -- Filed as a report, which also keeps the reports' own limit (20 an hour) and one per person.
  insert into public.flags (draft_id, reason, note, reporter_id) values (d.id, 'wrong', left(trim(note), 500), auth.uid());
  update public.drafts set batch_id = null where id = d.id;
  if auth.uid() is distinct from b.author_id then
    select coalesce(nullif(pr.display_name, ''), pr.username) into who from public.profiles pr where pr.id = auth.uid();
    begin
      insert into public.inbox (profile_id, game_id, type, payload)
      values (b.author_id, b.game_id, 'batch_row_aside', jsonb_build_object('batch', b.id, 'draft', d.id,
        'title', coalesce(who, 'Someone') || ' set aside ' || d.title || ' from ' || b.title,
        'body', left(trim(note), 300), 'href', '/g/' || b.game_id || '/workshop'));
    exception when others then
      raise warning 'Inbox note for set-aside row % skipped: %', d.id, sqlerrm;
    end;
  end if;
end $$;

-- 5. Who runs what ---------------------------------------------------------------------------------------------------
-- Last, so it covers everything above. For every function in public (extensions' own aside):
--   trigger functions   nobody calls them directly (Postgres runs a trigger regardless of this grant).
--   everything else     whoever could run it before keeps it as their own grant (authenticated, service_role),
--                       then public and anon lose it; the read-only ones the signed-out site uses get anon back.
-- The signed-out list: the ten read-only tallies and credits, the three "is this person a moderator" checks that
-- policies call, count_video_play (plays from signed-out visitors are stored, never ranked), wilson_lower (the
-- Standouts views use it) and profile_counts (public profile pages). Checked against every .rpc() in src.
do $$
declare
  f record;
  sr boolean := exists (select 1 from pg_roles where rolname = 'service_role');
  signed_out text[] := array['builder_credit', 'entry_credit', 'community_tallies', 'entry_tiers', 'tier_list_count',
    'tier_list_stamp', 'tier_reasons', 'tier_tallies', 'video_tallies', 'draft_viewer_counts', 'is_moderator',
    'is_staff', 'is_village_moderator', 'count_video_play', 'wilson_lower', 'profile_counts'];
begin
  for f in
    select p.oid, p.oid::regprocedure as sig, p.proname,
           p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype) as trig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    if f.trig then
      execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    else
      if has_function_privilege('authenticated', f.oid, 'execute') then
        execute format('grant execute on function %s to authenticated', f.sig);
      end if;
      if sr and has_function_privilege('service_role', f.oid, 'execute') then
        execute format('grant execute on function %s to service_role', f.sig);
      end if;
      execute format('revoke execute on function %s from public, anon', f.sig);
      if f.proname = any (signed_out) then
        execute format('grant execute on function %s to anon', f.sig);
      end if;
    end if;
  end loop;
end $$;
-- New in this file and internal: the loop above kept authenticated's default grant.
revoke execute on function public.count_write(text, uuid, int, interval) from public, anon, authenticated;

-- Checks (the SQL Editor shows only this last result) ---------------------------------------------------------------
select
  exists (select 1 from pg_trigger where tgname = 'drafts_slow_down' and tgrelid = 'public.drafts'::regclass)    as drafts_daily_limit,
  exists (select 1 from pg_constraint where conname = 'drafts_content_size')                                     as drafts_size_limit,
  (select count(*) from pg_trigger where tgname = 'votes_slow_down') = 3                                          as votes_limited,
  exists (select 1 from pg_trigger where tgname = 'reports_slow_down')
    and exists (select 1 from pg_trigger where tgname = 'draft_views_slow_down')                                 as reports_and_views_limited,
  (to_regclass('storage.objects') is null
    or exists (select 1 from pg_trigger where tgname = 'picture_upload_check'
               and tgrelid = to_regclass('storage.objects')))                                                    as pictures_limited,
  position('session:' in pg_get_functiondef('public.video_tallies(uuid[])'::regprocedure)) > 0                   as plays_ranked_signed_in,
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute'))                           as anon_can_run,
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype)
                and has_function_privilege('anon', p.oid, 'execute'))                                           as no_trigger_fn_for_anon,
  has_function_privilege('authenticated', 'public.ship_draft(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.ship_draft(uuid)', 'execute')                                as sign_in_fns_signed_in_only,
  not exists (select 1 from pg_default_acl a join pg_namespace n on n.oid = a.defaclnamespace
              where n.nspname = 'public' and a.defaclobjtype = 'f' and pg_get_userbyid(a.defaclrole) = 'postgres'
                and a.defaclacl::text like '%anon=X%')                                                           as new_fns_not_for_anon,
  not exists (select 1 from pg_default_acl a join pg_namespace n on n.oid = a.defaclnamespace
              where n.nspname = 'public' and a.defaclobjtype = 'f' and pg_get_userbyid(a.defaclrole) = 'supabase_admin'
                and a.defaclacl::text like '%anon=X%')                                                           as supabase_admin_defaults_changed,
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname in ('community_link_ok', 'discord_safe', 'game_wiki_ok',
                'village_url', 'wilson_lower') and p.proconfig is null)                                         as search_paths_fixed,
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.prosrc ~* 'when others then\s*null')                             as no_silent_catches;
