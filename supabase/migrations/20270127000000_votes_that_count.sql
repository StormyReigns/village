-- Votes that count: levels, first part (Build 81a; docs/staff.md, "Levels"). Safe to run twice.
-- Run after 20270125000000_rights_form.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- (20270126000000 changes nothing here: before or after it, either way.)
-- The site as it is keeps publishing, voting and showing its totals as before, but for one: a game waiting to launch shows the votes that count. Running this publishes, launches and blurs nothing.
--
-- The rule: anyone may vote. A vote has force once the voter has a change in an app that someone else let in.
--
-- What it adds
--   counted_changes   one row per published change that counts. It counts when an appointed moderator, an ArchMod or the Admin let it in, and
--                     that wasn't its author. Someone who only started a game doesn't make a change count, and one a moderator put back stops counting. Written by a trigger when a Draft is
--                     published, and rebuilt from history by rebuild_counted_changes(), which this file runs once.
--   level_marks       the trusted level: who has it, where, who gave it and who ended it. Rows are ended, never deleted.
--   Neither can be read or written from the browser.
--   level_of(person, game)   admin, archmod, mod, trusted, builder, villager or new. Internal.
--   give_level, take_level   a game's appointed moderators in their game, ArchMods and the Admin everywhere. Logged, 30 a day, never yourself.
--   launch_votes(game)       both numbers for a game that hasn't launched: all votes, and those that count.
-- What it changes
--   is_new_account           joined under 2 days ago with no change that counts yet. How old their Discord account is no longer matters.
--   draft_vote_counts, batch_vote_counts and the views draft_scores and batch_scores: new columns at the end for the votes that count. The
--                            old columns keep their names, order and meaning.
--   A game launches at 5 votes that count (was: any 5). Someone new may vote for a game now; the vote waits like any other.
--   A picture blurs by itself after 3 concerns from people whose votes count (was: from anyone not new).

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regproc('public.send_rights_form') is null or to_regclass('public.mod_log') is null or to_regprocedure('public.is_seed(uuid)') is null
     or to_regprocedure('public.limit_votes(text, uuid)') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'draft_batches' and column_name = 'undone_at') then
    raise exception 'Run the migrations before this one first (up to 20270125000000).';
  end if;
end $$;

-- 1. The tables ---------------------------------------------------------------------------------------------------------
-- Only a list made from history, so a row goes with its Draft or its author.
create table if not exists public.counted_changes (
  draft_id   uuid primary key references public.drafts (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  game_id    text not null,
  let_in_by  uuid references public.profiles (id) on delete set null,
  counted_at timestamptz not null                                      -- when it was published
);
create index if not exists counted_changes_author_fk_idx on public.counted_changes (author_id, game_id);
create index if not exists counted_changes_let_in_by_fk_idx on public.counted_changes (let_in_by);

create table if not exists public.level_marks (
  id           bigint generated always as identity primary key,
  profile_id   uuid references public.profiles (id) on delete set null,
  game_id      text,                                                   -- empty: everywhere. Not linked, so nothing deleted elsewhere takes this with it
  level        text not null default 'trusted' check (level in ('trusted')),  -- not a title: what it's called on the site is the site's to say
  given_by     uuid references public.profiles (id) on delete set null,
  given_at     timestamptz not null default now(),
  given_reason text check (char_length(given_reason) <= 300),
  ended_by     uuid references public.profiles (id) on delete set null,
  ended_at     timestamptz,
  ended_reason text check (char_length(ended_reason) <= 300)
);
create unique index if not exists level_marks_once on public.level_marks (profile_id, coalesce(game_id, ''), level) where ended_at is null;
create index if not exists level_marks_profile_fk_idx on public.level_marks (profile_id);
create index if not exists level_marks_given_by_fk_idx on public.level_marks (given_by);
create index if not exists level_marks_ended_by_fk_idx on public.level_marks (ended_by);

alter table public.counted_changes enable row level security;
alter table public.level_marks enable row level security;
revoke all on public.counted_changes from public, anon, authenticated;
revoke all on public.level_marks from public, anon, authenticated;

-- 2. Which changes count. All internal. -----------------------------------------------------------------------------------
-- Was this person, at that moment, an appointed moderator of the game, an ArchMod or the Admin? Someone who has since stopped is found in the log.
create or replace function public.could_let_in(who uuid, g text, at_time timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = who and p.is_founder)
    or exists (select 1 from public.moderators m where m.profile_id = who
               and (m.game_id is null or (m.game_id = g and m.appointed_at is not null)) and coalesce(m.appointed_at, m.created_at) <= at_time)
    or exists (select 1 from public.mod_log a where a.target = who and a.at <= at_time
               and (a.action = 'archmod_added' or (a.action = 'mod_added' and a.game_id = g))
               and not exists (select 1 from public.mod_log r where r.target = who and r.at <= at_time and r.id > a.id
                               and r.action = case a.action when 'mod_added' then 'mod_removed' else 'archmod_removed' end
                               and r.game_id is not distinct from a.game_id))
$$;

-- Has a moderator put this change back since? Then it stops counting, as an undone sheet's rows do, and counts again if they bring it back.
--   An entry: putting back an earlier version takes out every change made after that version (revert_entry).
--   A removal, of an entry or a Block: it's out once what it removed is back in the app.
-- A later change on top of it is the ordinary life of an entry, and so is a later removal: neither takes anything away.
create or replace function public.change_stands(d public.drafts) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare card uuid; v record; was bigint; stands uuid[] := '{}'; at_version jsonb := '{}';
begin
  if d.action = 'remove' then
    return not exists (select 1 from public.pointer_events e where e.card_id = d.card_id and e.channel = 'stable' and e.from_revision is null
                       and e.created_at > coalesce(d.decided_at, d.created_at));
  elsif d.action = 'remove_block' then
    return not exists (select 1 from public.game_blocks b where b.game_id = d.game_id and b.block_key = d.block_key and b.page_key is not null)
      and not exists (select 1 from public.drafts x where x.game_id = d.game_id and x.block_key = d.block_key and x.action = 'remove_block'
                      and x.status = 'stable' and x.decided_at > d.decided_at);
  end if;
  select r.card_id into card from public.card_revisions r where r.draft_id = d.id order by r.id desc limit 1;
  if card is null or not exists (select 1 from public.card_revisions r where r.card_id = card and r.draft_id is null and r.summary like 'Put back: %') then
    return true;
  end if;
  -- The entry's versions in order, with the changes each one holds. A version put back holds what the one it copies held.
  for v in select r.id, r.content, r.draft_id, r.draft_id is null and coalesce(r.summary, '') like 'Put back: %' as back
           from public.card_revisions r where r.card_id = card order by r.id loop
    if v.back then
      select max(o.id) into was from public.card_revisions o where o.card_id = card and o.id < v.id and o.content = v.content;
      if was is not null then
        select coalesce(array_agg(x::uuid), '{}') into stands from jsonb_array_elements_text(at_version -> was::text) x;
      end if;
    elsif v.draft_id is not null then stands := stands || v.draft_id;
    end if;
    at_version := at_version || jsonb_build_object(v.id::text, to_jsonb(stands));
  end loop;
  return d.id = any (stands);
end $$;

-- The whole rule, in one place. A sheet that was undone earns nothing, and neither do the made-up villagers.
create or replace function public.change_counts(d public.drafts) returns boolean
language sql stable security definer set search_path = public as $$
  select d.status = 'stable' and d.decided_by is not null and d.decided_by <> d.author_id and not public.is_seed(d.author_id)
    and public.could_let_in(d.decided_by, d.game_id, coalesce(d.decided_at, now()))
    and not exists (select 1 from public.draft_batches b where b.id = d.batch_id and b.undone_at is not null)
    and public.change_stands(d)
$$;

-- Makes the list again from history. Returns how many changes count.
create or replace function public.rebuild_counted_changes() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.counted_changes c where not exists (select 1 from public.drafts d where d.id = c.draft_id and public.change_counts(d));
  insert into public.counted_changes (draft_id, author_id, game_id, let_in_by, counted_at)
  select d.id, d.author_id, d.game_id, d.decided_by, coalesce(d.decided_at, d.created_at)
  from public.drafts d where d.status = 'stable' and public.change_counts(d)
  on conflict (draft_id) do update set author_id = excluded.author_id, game_id = excluded.game_id, let_in_by = excluded.let_in_by, counted_at = excluded.counted_at;
  select count(*) into n from public.counted_changes;
  return n;
end $$;

-- 3. Who someone is. Internal. -----------------------------------------------------------------------------------------------
-- Everyone whose votes count, or only this person when they do: a change that counts, in any app, or a moderator someone chose.
create or replace function public.counting_voters(who uuid default null) returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.author_id from public.counted_changes c where who is null or c.author_id = who
  union select m.profile_id from public.moderators m where (m.game_id is null or m.appointed_at is not null) and (who is null or m.profile_id = who)
  union select p.id from public.profiles p where p.is_founder and (who is null or p.id = who)
$$;
create or replace function public.counts_as_voter(who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select who is not null and exists (select 1 from public.counting_voters(who))
$$;

-- New: here under 2 days, with no change that counts, and nobody has said they know them (made them a moderator, or trusted them everywhere).
create or replace function public.is_new_account(who uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('auth.identities') is null then return false; end if;  -- the older checks' test database
  return exists (select 1 from public.profiles p where p.id = who and p.created_at > now() - interval '2 days')
    and not public.counts_as_voter(who)
    and not exists (select 1 from public.level_marks k where k.profile_id = who and k.ended_at is null and k.game_id is null);
end $$;
-- The same, about one game: being trusted there lifts what's new there, and nowhere else.
create or replace function public.is_new_in(who uuid, g text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_new_account(who)
    and not exists (select 1 from public.level_marks k where k.profile_id = who and k.ended_at is null and k.game_id = g)
$$;

-- The amounts in Settings ask about the game they're for. One condition changed inside limit_role, as it is in the database now.
do $$
declare
  fn  constant regprocedure := 'public.limit_role(text, uuid, text)';
  was constant text := 'public.is_new_account(who)';
  def text := replace(pg_get_functiondef(fn), E'\r', '');
begin
  if position('public.is_new_in(who, g)' in def) > 0 then return; end if;  -- done already
  if (length(def) - length(replace(def, was, ''))) / length(was) <> 1 then
    raise exception 'limit_role isn''t as expected. Nothing was changed: send this message to Claude.';
  end if;
  execute replace(def, was, 'public.is_new_in(who, g)');
end $$;

-- The highest that applies in this game (g empty: everywhere). Being trusted doesn't by itself make a vote count: ask counts_as_voter.
-- Someone who only started the game is whatever they'd be without it.
create or replace function public.level_of(who uuid, g text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from public.profiles p where p.id = who) then null
    when exists (select 1 from public.profiles p where p.id = who and p.is_founder) then 'admin'
    when exists (select 1 from public.moderators m where m.profile_id = who and m.game_id is null) then 'archmod'
    when exists (select 1 from public.moderators m where m.profile_id = who and m.game_id = g and m.appointed_at is not null) then 'mod'
    when exists (select 1 from public.level_marks k where k.profile_id = who and k.ended_at is null and (k.game_id is null or k.game_id = g)) then 'trusted'
    when exists (select 1 from public.counted_changes c where c.author_id = who) then 'builder'
    when public.is_new_account(who) then 'new'
    else 'villager' end
$$;

-- 4. The trusted level, by hand -------------------------------------------------------------------------------------------------
create or replace function public.may_give_level(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.runs_village(auth.uid())
    or (g is not null and exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.game_id = g and m.appointed_at is not null)))
$$;

create or replace function public.give_level(who uuid, g text, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_why text := nullif(btrim(why), '');
begin
  if not public.may_give_level(g) then
    raise exception '%', case when g is null then 'Only ArchMods and the Admin do this for the whole village.' else 'Only this game''s chosen moderators, ArchMods and the Admin do this.' end using errcode = 'P0001';
  end if;
  if who = me then raise exception 'Someone else has to do this for you.' using errcode = 'P0001'; end if;
  if char_length(v_why) > 300 then raise exception 'Say why in 300 characters or fewer.' using errcode = 'P0001'; end if;
  if g is not null and not exists (select 1 from public.games x where x.id = g and x.status <> 'archived') then
    raise exception 'That game isn''t here.' using errcode = 'P0001';
  end if;
  perform 1 from public.profiles p where p.id = who and not public.is_seed(p.id) for update;  -- one at a time for the same person
  if not found then raise exception 'That villager isn''t here.' using errcode = 'P0001'; end if;
  if public.level_of(who, g) in ('admin', 'archmod', 'mod') then raise exception 'They already moderate here.' using errcode = 'P0001'; end if;
  if public.level_of(who, g) = 'trusted' then raise exception 'They already have it here.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.mutes x where x.profile_id = who and x.lifted_at is null and (x.until is null or x.until > now())
             and (x.game_id is null or g is null or x.game_id = g)) then
    raise exception 'They''re muted there. Lift that first.' using errcode = 'P0001';
  end if;
  if not public.count_write('level', me, 30, interval '1 day') then
    raise exception 'That''s 30 today, the most there is. More tomorrow.' using errcode = 'P0001';
  end if;
  insert into public.level_marks (profile_id, game_id, given_by, given_reason) values (who, g, me, v_why);
  perform public.mod_note('level_given', g, who, p_reason => v_why);
end $$;

create or replace function public.take_level(who uuid, g text, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_why text := nullif(btrim(why), '');
begin
  if not public.may_give_level(g) then
    raise exception '%', case when g is null then 'Only ArchMods and the Admin do this for the whole village.' else 'Only this game''s chosen moderators, ArchMods and the Admin do this.' end using errcode = 'P0001';
  end if;
  if who = me then raise exception 'Someone else has to do this for you.' using errcode = 'P0001'; end if;
  if char_length(v_why) > 300 then raise exception 'Say why in 300 characters or fewer.' using errcode = 'P0001'; end if;
  perform 1 from public.level_marks k where k.profile_id = who and k.game_id is not distinct from g and k.ended_at is null for update;
  if not found then raise exception 'They don''t have it there.' using errcode = 'P0001'; end if;
  if not public.count_write('level', me, 30, interval '1 day') then
    raise exception 'That''s 30 today, the most there is. More tomorrow.' using errcode = 'P0001';
  end if;
  update public.level_marks k set ended_by = me, ended_at = now(), ended_reason = v_why
  where k.profile_id = who and k.game_id is not distinct from g and k.ended_at is null;
  perform public.mod_note('level_taken', g, who, p_reason => v_why);
end $$;

-- 5. Launching a game at 5 votes that count ----------------------------------------------------------------------------------------
create or replace function public.launch_votes(g text) returns table (votes int, counted int)
language sql stable security definer set search_path = public as $$
  select count(*)::int, (count(*) filter (where public.counts_as_voter(v.voter_id)))::int from public.game_votes v where v.game_id = g
$$;

-- The site from before this file reads game_vote_count, adds one for a vote just cast and says "launched" at 5. So it answers the votes that
-- count, and to someone whose own vote wouldn't count yet, 3 at most: they never see a launch that didn't happen. The new site asks launch_votes.
create or replace function public.game_vote_count(g text) returns int
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or public.counts_as_voter(auth.uid())
                or exists (select 1 from public.game_votes v where v.game_id = g and v.voter_id = auth.uid()) then l.counted
              else least(l.counted, 3) end
  from public.launch_votes(g) l
$$;

-- The votes launch it, not whoever happened to be acting, so for that one line nobody is signed in and the log names nobody.
create or replace function public.launch_by_votes(g text) returns void
language plpgsql security definer set search_path = public as $$
declare one text := current_setting('request.jwt.claim.sub', true); all_of text := current_setting('request.jwt.claims', true);
begin
  if not exists (select 1 from public.games x where x.id = g and x.status = 'draft') then return; end if;
  if (select l.counted from public.launch_votes(g) l) < 5 then return; end if;
  perform set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
  update public.games
  set status = case when release_date is not null and release_date > current_date then 'prelaunch' else 'live' end, launched_at = now()
  where id = g and status = 'draft';
  perform set_config('request.jwt.claim.sub', coalesce(one, ''), true), set_config('request.jwt.claims', coalesce(all_of, ''), true);
end $$;

create or replace function public.game_votes_launch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.launch_by_votes(new.game_id);
  exception when others then
    -- Never fail the vote: a moderator can launch it instead.
    raise warning 'Game % not launched by its votes: %', new.game_id, sqlerrm;
  end;
  return new;
end $$;

-- Refusing someone new isn't needed any more: their vote waits until it counts.
drop trigger if exists new_account_limits on public.game_votes;

-- These votes are counted as the others are: the "Votes an hour" amount in Settings, each one cast, so taking one back frees nothing.
drop trigger if exists game_votes_slow_down on public.game_votes;
create trigger game_votes_slow_down before insert on public.game_votes for each row execute function public.votes_slow_down();
update public.limit_kinds set note = 'For suggestions, sheets, communities, videos, posts and games waiting to launch, each counted on its own.' where kind = 'vote';

-- Votes someone has already cast gain force the moment they have it, so any game waiting on them is looked at again. Each game on its own, and
-- a launch that fails says so and stops nothing else: not the change that counts, not the appointment, not the other games.
create or replace function public.launch_waiting(who uuid) returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  for w in select v.game_id from public.game_votes v join public.games g on g.id = v.game_id and g.status = 'draft' where v.voter_id = who loop
    begin
      perform public.launch_by_votes(w.game_id);
    exception when others then
      raise warning 'Game % not launched by its votes: %', w.game_id, sqlerrm;
    end;
  end loop;
end $$;

-- 6. Keeping the list as changes are published -----------------------------------------------------------------------------------------
-- It never stops publishing. Someone's first one gives force to votes they've already cast, so a game waiting on them may launch.
create or replace function public.count_one(d public.drafts) returns void
language plpgsql security definer set search_path = public as $$
declare first_one boolean := false;
begin
  begin
    if not public.change_counts(d) then
      delete from public.counted_changes c where c.draft_id = d.id;
      return;
    end if;
    first_one := not public.counts_as_voter(d.author_id);
    insert into public.counted_changes (draft_id, author_id, game_id, let_in_by, counted_at)
    values (d.id, d.author_id, d.game_id, d.decided_by, coalesce(d.decided_at, now())) on conflict (draft_id) do nothing;
  exception when others then
    raise warning 'Change % not counted: %', d.id, sqlerrm;
    first_one := false;
  end;
  if first_one then perform public.launch_waiting(d.author_id); end if;
end $$;

create or replace function public.count_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.count_one(new);
  return null;
end $$;

-- An entry put back, or brought back after a removal: its changes are looked at again. The same for a Block brought back.
create or replace function public.count_put_back() returns trigger
language plpgsql security definer set search_path = public as $$
declare d public.drafts;
begin
  begin
    if tg_table_name = 'game_blocks' then
      for d in select x.* from public.drafts x where x.game_id = new.game_id and x.block_key = new.block_key and x.action = 'remove_block' and x.status = 'stable' loop
        perform public.count_one(d);
      end loop;
    elsif new.from_revision is null or exists (select 1 from public.card_revisions r where r.id = new.to_revision and r.draft_id is null and r.summary like 'Put back: %') then
      for d in select x.* from public.drafts x where x.status = 'stable'
               and (x.id in (select r.draft_id from public.card_revisions r where r.card_id = new.card_id) or (x.action = 'remove' and x.card_id = new.card_id)) loop
        perform public.count_one(d);
      end loop;
    end if;
  exception when others then
    raise warning 'Changes to % not looked at again: %', case when tg_table_name = 'game_blocks' then 'a Block' else 'an entry' end, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists pointer_events_count_back on public.pointer_events;
create trigger pointer_events_count_back after insert on public.pointer_events
  for each row when (new.channel = 'stable') execute function public.count_put_back();
drop trigger if exists game_blocks_count_back on public.game_blocks;
create trigger game_blocks_count_back after update of page_key on public.game_blocks
  for each row when (old.page_key is null and new.page_key is not null) execute function public.count_put_back();
drop trigger if exists drafts_count_change on public.drafts;
create trigger drafts_count_change after insert or update of status on public.drafts for each row execute function public.count_change();

-- Choosing someone as a moderator gives their votes force too.
create or replace function public.count_appointed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.game_id is null or new.appointed_at is not null then perform public.launch_waiting(new.profile_id); end if;
  exception when others then
    raise warning 'Games waiting on % not looked at: %', new.profile_id, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists moderators_count_appointed on public.moderators;
create trigger moderators_count_appointed after insert or update of appointed_at, game_id on public.moderators
  for each row execute function public.count_appointed();

create or replace function public.uncount_batch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    delete from public.counted_changes c using public.drafts d where d.id = c.draft_id and d.batch_id = new.id;
  exception when others then
    raise warning 'Sheet % still counts after it was undone: %', new.id, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists draft_batches_uncount on public.draft_batches;
create trigger draft_batches_uncount after update of undone_at on public.draft_batches
  for each row when (new.undone_at is not null and old.undone_at is null) execute function public.uncount_batch();

-- 7. The totals, with the votes that count beside them -----------------------------------------------------------------------------------
-- A function's columns can't be added to in place, and the two views read them, so all four are made again.
drop view if exists public.draft_scores;
drop view if exists public.batch_scores;
drop function if exists public.draft_vote_counts();
drop function if exists public.batch_vote_counts();

create function public.draft_vote_counts() returns table (draft_id uuid, ups bigint, downs bigint, counted_ups bigint, counted_downs bigint)
language sql stable security definer set search_path = public as $$
  select v.draft_id, count(*) filter (where v.value = 1), count(*) filter (where v.value = -1),
         count(c.id) filter (where v.value = 1), count(c.id) filter (where v.value = -1)
  from public.draft_votes v left join (select x as id from public.counting_voters() x) c on c.id = v.voter_id group by v.draft_id
$$;
create function public.batch_vote_counts() returns table (batch_id uuid, ups bigint, downs bigint, counted_ups bigint, counted_downs bigint)
language sql stable security definer set search_path = public as $$
  select v.batch_id, count(*) filter (where v.value = 1), count(*) filter (where v.value = -1),
         count(c.id) filter (where v.value = 1), count(c.id) filter (where v.value = -1)
  from public.batch_votes v left join (select x as id from public.counting_voters() x) c on c.id = v.voter_id group by v.batch_id
$$;

create view public.draft_scores with (security_invoker = true) as
select d.id as draft_id,
       d.game_id,
       d.block_key,
       coalesce(v.ups, 0)   as ups,
       coalesce(v.downs, 0) as downs,
       coalesce(w.viewers, 0) as viewers,
       public.wilson_lower(
         greatest(coalesce(v.ups, 0) - coalesce(v.downs, 0), 0),
         greatest(coalesce(w.viewers, 0), coalesce(v.ups, 0) + coalesce(v.downs, 0))
       ) as standout,
       coalesce(v.counted_ups, 0)   as counted_ups,
       coalesce(v.counted_downs, 0) as counted_downs,
       public.wilson_lower(
         greatest(coalesce(v.counted_ups, 0) - coalesce(v.counted_downs, 0), 0),
         greatest(coalesce(w.viewers, 0), coalesce(v.counted_ups, 0) + coalesce(v.counted_downs, 0))
       ) as counted_standout
from public.drafts d
left join public.draft_vote_counts() v on v.draft_id = d.id
left join public.draft_viewer_counts() w on w.draft_id = d.id
where d.status <> 'removed';

create view public.batch_scores with (security_invoker = true) as
select b.id as batch_id,
       b.game_id,
       coalesce(v.ups, 0)   as ups,
       coalesce(v.downs, 0) as downs,
       public.wilson_lower(
         greatest(coalesce(v.ups, 0) - coalesce(v.downs, 0), 0),
         coalesce(v.ups, 0) + coalesce(v.downs, 0)
       ) as standout,
       coalesce(v.counted_ups, 0)   as counted_ups,
       coalesce(v.counted_downs, 0) as counted_downs,
       public.wilson_lower(
         greatest(coalesce(v.counted_ups, 0) - coalesce(v.counted_downs, 0), 0),
         coalesce(v.counted_ups, 0) + coalesce(v.counted_downs, 0)
       ) as counted_standout
from public.draft_batches b
left join public.batch_vote_counts() v on v.batch_id = b.id
where b.status <> 'removed';

revoke all on public.draft_scores from public, anon, authenticated;
revoke all on public.batch_scores from public, anon, authenticated;
grant select on public.draft_scores to anon, authenticated;
grant select on public.batch_scores to anon, authenticated;

-- 8. Concerns: who counts toward a picture blurring by itself -------------------------------------------------------------------------------
-- One condition changed inside raise_concern as it is in the database now, so what 20270125000000 added to it stays. Someone new never counts.
do $$
declare
  fn  constant regprocedure := 'public.raise_concern(text, uuid, bigint, text)';
  was constant text := 'not public.is_new_account(x.reporter_id)';
  def text := replace(pg_get_functiondef(fn), E'\r', '');
begin
  if position('public.counts_as_voter(x.reporter_id)' in def) > 0 then return; end if;  -- done already
  if (length(def) - length(replace(def, was, ''))) / length(was) <> 1 then
    raise exception 'raise_concern isn''t as expected. Nothing was changed: send this message to Claude.';
  end if;
  execute replace(def, was, 'public.counts_as_voter(x.reporter_id)');
end $$;

update public.limit_kinds set note = 'How many different people raise a concern about a picture before it blurs for everyone, by who added it. Only people with a change in an app, and moderators, count. Off or no limit: only staff and the rights form blur it.'
where kind = 'concern_blur';

-- 9. Who may call what ---------------------------------------------------------------------------------------------------------------------
revoke execute on function public.could_let_in(uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.change_counts(public.drafts) from public, anon, authenticated;
revoke execute on function public.rebuild_counted_changes() from public, anon, authenticated;
revoke execute on function public.counting_voters(uuid) from public, anon, authenticated;
revoke execute on function public.counts_as_voter(uuid) from public, anon, authenticated;
revoke execute on function public.is_new_account(uuid) from public, anon, authenticated;
revoke execute on function public.is_new_in(uuid, text) from public, anon, authenticated;
revoke execute on function public.level_of(uuid, text) from public, anon, authenticated;
revoke execute on function public.may_give_level(text) from public, anon, authenticated;
revoke execute on function public.launch_by_votes(text) from public, anon, authenticated;
revoke execute on function public.launch_waiting(uuid) from public, anon, authenticated;
revoke execute on function public.game_votes_launch() from public, anon, authenticated;
revoke execute on function public.count_change() from public, anon, authenticated;
revoke execute on function public.change_stands(public.drafts) from public, anon, authenticated;
revoke execute on function public.count_one(public.drafts) from public, anon, authenticated;
revoke execute on function public.count_put_back() from public, anon, authenticated;
revoke execute on function public.count_appointed() from public, anon, authenticated;
revoke execute on function public.uncount_batch() from public, anon, authenticated;
revoke execute on function public.give_level(uuid, text, text) from public, anon;
revoke execute on function public.take_level(uuid, text, text) from public, anon;
grant execute on function public.give_level(uuid, text, text) to authenticated;
grant execute on function public.take_level(uuid, text, text) to authenticated;
-- Totals only, never who: visitors read these too, as before.
revoke all on function public.launch_votes(text) from public;
revoke all on function public.game_vote_count(text) from public;
grant execute on function public.game_vote_count(text) to anon, authenticated;
revoke all on function public.draft_vote_counts() from public;
revoke all on function public.batch_vote_counts() from public;
grant execute on function public.launch_votes(text) to anon, authenticated;
grant execute on function public.draft_vote_counts() to anon, authenticated;
grant execute on function public.batch_vote_counts() to anon, authenticated;

-- 10. From history ------------------------------------------------------------------------------------------------------------------------
select public.rebuild_counted_changes();

commit;

-- 11. Readout: the first eight should say true. The rest are numbers only. Each person is counted once, at their highest level.
with people as (
  select p.id, case when public.level_of(p.id, null) in ('admin', 'archmod') then public.level_of(p.id, null)
    when exists (select 1 from public.moderators m where m.profile_id = p.id and m.appointed_at is not null) then 'mod'
    when exists (select 1 from public.level_marks k where k.profile_id = p.id and k.ended_at is null) then 'trusted'
    else public.level_of(p.id, null) end as level
  from public.profiles p where not public.is_seed(p.id)
)
select
  not exists (select 1 from unnest(array['public.counted_changes', 'public.level_marks']) t, unnest(array['anon', 'authenticated']) r,
              unnest(array['select', 'insert', 'update', 'delete']) a where has_table_privilege(r, t, a))        as tables_are_closed,
  not has_function_privilege('anon', 'public.give_level(uuid, text, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.level_of(uuid, text)', 'execute')                    as inner_parts_are_private,
  (select count(*) = 5 from pg_trigger where tgname in ('drafts_count_change', 'draft_batches_uncount', 'moderators_count_appointed', 'pointer_events_count_back', 'game_blocks_count_back') and tgenabled = 'O') as new_changes_are_counted,
  (select coalesce(sum(s.ups + s.downs), 0) from public.draft_scores s)
    = (select count(*) from public.draft_votes v join public.drafts d on d.id = v.draft_id where d.status <> 'removed')      as old_totals_unchanged,
  not exists (select 1 from public.draft_scores s where s.counted_ups > s.ups or s.counted_downs > s.downs)      as counted_is_never_more,
  pg_get_functiondef('public.raise_concern(text, uuid, bigint, text)'::regprocedure) like '%counts_as_voter%'
    and pg_get_functiondef('public.raise_concern(text, uuid, bigint, text)'::regprocedure) like '%x.cleared_at is not null%'                 as restored_pictures_still_stay,
  exists (select 1 from pg_trigger where tgname = 'game_votes_slow_down' and tgenabled = 'O')                    as launch_votes_are_limited,
  pg_get_functiondef('public.limit_role(text, uuid, text)'::regprocedure) like '%is_new_in(who, g)%'               as trust_stays_in_its_game,
  (select count(*) from public.drafts d where d.status = 'stable')                                               as changes_in_apps,
  (select count(*) from public.counted_changes)                                                                  as changes_that_count,
  (select count(*) from public.drafts d where d.status = 'stable' and d.decided_by = d.author_id)                as published_by_their_author,
  (select count(*) from public.draft_votes)                                                                      as votes,
  (select count(*) from public.draft_votes v where public.counts_as_voter(v.voter_id))                           as votes_that_count,
  count(*) filter (where level = 'admin')    as admins,
  count(*) filter (where level = 'archmod')  as archmods,
  count(*) filter (where level = 'mod')      as mods,
  count(*) filter (where level = 'trusted')  as trusted,
  count(*) filter (where level = 'builder')  as with_a_change_that_counts,
  count(*) filter (where level = 'villager') as villagers,
  count(*) filter (where level = 'new')      as new_here
from people;
