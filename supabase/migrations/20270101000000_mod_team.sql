-- The mod team (Build 51, 2026-12-26; docs/staff.md). Safe to run twice.
-- Run after 20261231950000_page_names.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- The site as it is keeps working after this. Nobody is appointed, banned or messaged by running it.
-- If 20261227000000, 20261230100000 or 20261231100000 is ever run again, run this one again after it.
--
-- Three roles:
--   Admin      the Founder: everything ArchMods have, and the only one who appoints and removes ArchMods.
--   ArchMod    a Village-wide moderator (a row in moderators without a game, as before): every mod tool, everywhere.
--   Game mod   appointed for one game by an ArchMod or the Admin. Opens the Staff Room, acts only in their own game.
--   Someone who only started a game still moderates it, but isn't in the Staff Room until they're appointed: anyone can start one.
-- What it adds:
--   appoint_moderator, remove_moderator, staff_team
--   <@mods:game> and <@archmods> in a message tag everyone in that group (a game with no mods: the ArchMods). 10 an hour each.
--   ban_villager: 1 hour, by a game's moderator in their game, or an ArchMod anywhere. It's a mute (20261230100000_mutes.sql) that
--     ends by itself and waits for an ArchMod: review_ban extends, keeps or retracts it. Longer mutes are now ArchMods' only.
--   mod_log and staff_log: every mod action, who, what, to whom, when and why. Staff read it; nobody can change it.
--   A message to whoever reports something, asking whether they want an update (answer_report). The answer shows to staff.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.mutes') is null or to_regclass('public.pinned_posts') is null or to_regclass('public.chat_answers') is null
     or to_regprocedure('public.staff_like_name(text, uuid)') is null or to_regprocedure('public.staff_reports()') is null
     or to_regprocedure('public.rename_pages(text, jsonb, jsonb)') is null then
    raise exception 'Run 20261231950000_page_names.sql and everything before it first.';
  end if;
end $$;

-- 1. The log ------------------------------------------------------------------------------------------------------------
-- Written only by the database. Its ids aren't linked to what they name, so nothing deleted elsewhere takes a line with it.
create table if not exists public.mod_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid references public.profiles (id) on delete set null,
  action     text not null check (action ~ '^[a-z_]{2,40}$'),
  game_id    text,
  target     uuid references public.profiles (id) on delete set null,  -- the person it was done to, or whose work it was
  message_id bigint,
  draft_id   uuid,
  flag_id    bigint,
  ref        text,                                                     -- the thing itself, when it's none of those
  subject    text check (char_length(subject) <= 200),                 -- its title; never a message's words
  reason     text check (char_length(reason) <= 300)
);
create index if not exists mod_log_actor_fk_idx  on public.mod_log (actor, at desc);
create index if not exists mod_log_target_fk_idx on public.mod_log (target, at desc);
create index if not exists mod_log_game_idx      on public.mod_log (game_id, id desc);
alter table public.mod_log enable row level security;
revoke all on public.mod_log from public, anon, authenticated;

create or replace function public.mod_note(p_action text, p_game text, p_target uuid, p_message bigint default null, p_draft uuid default null,
  p_flag bigint default null, p_ref text default null, p_subject text default null, p_reason text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.mod_log (actor, action, game_id, target, message_id, draft_id, flag_id, ref, subject, reason)
  values (auth.uid(), p_action, p_game, p_target, p_message, p_draft, p_flag, p_ref, left(p_subject, 200), left(nullif(btrim(p_reason), ''), 300))
$$;
revoke execute on function public.mod_note(text, text, uuid, bigint, uuid, bigint, text, text, text) from public, anon, authenticated;

-- One trigger function for every table a moderator acts on, so an action is logged however it's made. Only a moderator's acts on
-- other people's things, or on the game itself; what players do to their own is not logged. It never stops the action.
create or replace function public.log_mod_action() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me    uuid := auth.uid();
  n     jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  o     jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  r     jsonb := coalesce(n, o);
  g     text;
  act   text;
  whom  uuid;
  thing text;
  say   text;
  msg   public.chat_messages%rowtype;
begin
  if me is null then return null; end if;  -- the SQL Editor, seeds and timed jobs
  begin
    g := case tg_table_name when 'games' then r ->> 'id'
      when 'tier_removed_reasons' then (select c.game_id from public.cards c where c.id = (r ->> 'card_id')::uuid)
      else r ->> 'game_id' end;
    if not public.can_handle_report(g) then return null; end if;

    case tg_table_name
    when 'chat_messages' then
      whom := (r ->> 'author_id')::uuid;
      if tg_op = 'INSERT' then  -- only the note restore_entry leaves
        perform public.mod_note('entry_restored', g, (r #>> '{event,author}')::uuid, null, (r ->> 'linked_draft_id')::uuid, p_subject => r ->> 'body');
        return null;
      end if;
      if whom = me then return null; end if;
      if (o ->> 'removed_at' is null) <> (n ->> 'removed_at' is null) then
        perform public.mod_note(case when n ->> 'removed_at' is null then 'message_restored' else 'message_hidden' end, g, whom, (r ->> 'id')::bigint);
      end if;
      if o ->> 'spoiler' is distinct from n ->> 'spoiler' then
        perform public.mod_note(case when (n ->> 'spoiler')::boolean then 'spoiler_marked' else 'spoiler_cleared' end, g, whom, (r ->> 'id')::bigint);
      end if;
      if o #>> '{poll,ends_at}' is distinct from n #>> '{poll,ends_at}' then
        perform public.mod_note('poll_ended', g, whom, (r ->> 'id')::bigint);
      end if;
      return null;
    when 'drafts' then
      if n ->> 'batch_id' is not null then return null; end if;  -- its batch has one line
      act := case n ->> 'status' when 'stable' then case when n ->> 'action' = 'remove' then 'entry_removed' else 'draft_published' end
        when 'declined' then 'draft_declined' when 'removed' then 'draft_hidden'
        when 'open' then case when o ->> 'status' in ('declined', 'removed') then 'draft_reopened' end end;
      if act is not null then
        perform public.mod_note(act, g, (r ->> 'author_id')::uuid, null, (r ->> 'id')::uuid, p_subject => r ->> 'title',
          p_reason => case when act = 'draft_declined' then r ->> 'decline_reason' end);
      end if;
      return null;
    when 'draft_batches' then
      act := case n ->> 'status' when 'stable' then 'batch_published' when 'declined' then 'batch_declined' when 'removed' then 'batch_hidden' end;
      whom := (r ->> 'author_id')::uuid; say := r ->> 'title';
      thing := r ->> 'id';
      if act = 'batch_declined' then
        perform public.mod_note(act, g, whom, p_ref => thing, p_subject => say, p_reason => r ->> 'decline_reason');
        return null;
      end if;
    when 'flags' then
      if n ->> 'status' = 'open' then return null; end if;
      act := case n ->> 'status' when 'dismissed' then 'report_dismissed' else 'report_handled' end;
      thing := concat_ws('|', n ->> 'message_id', n ->> 'draft_id', n ->> 'question_id', n ->> 'video_id', n ->> 'tier_placement_id', n ->> 'community_id');
      -- Closing one closes every report on the same thing: one line.
      if not exists (select 1 from public.mod_log l where l.at = now() and l.actor = me and l.action = act and l.ref = thing) then
        perform public.mod_note(act, g,
          public.flag_target_author((n ->> 'message_id')::bigint, (n ->> 'draft_id')::uuid, (n ->> 'question_id')::uuid, (n ->> 'video_id')::uuid,
            (n ->> 'tier_placement_id')::uuid, (n ->> 'community_id')::uuid),
          (n ->> 'message_id')::bigint, (n ->> 'draft_id')::uuid, (n ->> 'id')::bigint, thing, n ->> 'reason', n ->> 'handled_note');
      end if;
      return null;
    when 'questions' then
      whom := (r ->> 'asked_by')::uuid; thing := r ->> 'id'; say := r ->> 'body';
      act := case when n ->> 'status' = 'removed' then case when n ->> 'merged_into' is not null then 'question_merged' else 'question_removed' end
        when n ->> 'status' = 'open' and o ->> 'status' = 'answered' and whom is distinct from me then 'question_reopened' end;
      -- Like a message's, the words of one that was taken down aren't kept here.
      if act = 'question_removed' then say := null; end if;
    when 'videos' then
      whom := (r ->> 'added_by')::uuid; thing := r ->> 'id';
      if n ->> 'status' = 'removed' and whom is distinct from me then act := 'video_removed'; end if;
    when 'communities' then
      whom := (r ->> 'listed_by')::uuid; thing := r ->> 'id'; say := r ->> 'name';
      act := case n ->> 'status' when 'live' then 'community_approved' when 'declined' then 'community_declined'
        when 'removed' then case when whom is distinct from me then 'community_removed' end end;
      if act = 'community_declined' then
        perform public.mod_note(act, g, whom, p_ref => thing, p_subject => say, p_reason => r ->> 'decline_reason');
        return null;
      end if;
    when 'tier_removed_reasons' then
      whom := (r ->> 'profile_id')::uuid; thing := r ->> 'card_id';
      if whom <> me then act := 'tier_reason_removed'; end if;
    when 'pinned_posts' then
      select * into msg from public.chat_messages m where m.id = (r ->> 'message_id')::bigint;
      -- Hiding a pinned post unpins it: that's one act, not two.
      if tg_op = 'INSERT' or (o ->> 'unpinned_at' is not null and n ->> 'unpinned_at' is null) then act := 'post_pinned';
      elsif o ->> 'unpinned_at' is null and n ->> 'unpinned_at' is not null and msg.removed_at is null then act := 'post_unpinned'; end if;
      if act is not null then perform public.mod_note(act, g, msg.author_id, msg.id); end if;
      return null;
    when 'chat_answers' then
      select * into msg from public.chat_messages m where m.id = (r ->> 'message_id')::bigint;
      if msg.id is not null and not exists (select 1 from public.chat_messages p where p.id = (r ->> 'post_id')::bigint and p.author_id = me) then
        perform public.mod_note(case when tg_op = 'DELETE' then 'best_answer_cleared' else 'best_answer_marked' end, g, msg.author_id, msg.id);
      end if;
      return null;
    when 'chat_topics' then act := 'topic_added'; thing := r ->> 'id'; say := r ->> 'name';
    when 'games' then
      thing := g;
      if o ->> 'status' is distinct from n ->> 'status' then
        act := case when n ->> 'status' = 'archived' then 'game_taken_down' when o ->> 'status' = 'draft' then 'game_launched' else 'game_status_changed' end;
        say := r ->> 'title';
      else
        select string_agg(k.key, ', ' order by k.key) into say from jsonb_each(n) k where k.value is distinct from o -> k.key;
        if say is not null then act := 'settings_changed'; end if;
      end if;
    when 'app_pages' then
      thing := r ->> 'page_key'; say := r ->> 'title';
      if tg_op = 'UPDATE' then
        if o ->> 'title' is distinct from n ->> 'title' then act := 'page_renamed'; say := (o ->> 'title') || ' to ' || (n ->> 'title'); end if;
      else act := case tg_op when 'INSERT' then 'page_added' else 'page_removed' end; end if;
    when 'game_blocks' then
      thing := r ->> 'block_key'; say := r ->> 'title';
      act := case tg_op when 'INSERT' then 'block_added' else 'block_changed' end;
      -- Arranging saves many times over: one line in ten minutes for the same Block.
      if act = 'block_changed' and (n = o or exists (select 1 from public.mod_log l where l.actor = me and l.game_id = g and l.action = act
           and l.ref = thing and l.at > now() - interval '10 minutes')) then return null; end if;
    when 'discord_hooks' then
      thing := g;
      act := case tg_op when 'INSERT' then 'discord_connected' when 'UPDATE' then 'discord_changed' else 'discord_removed' end;
    when 'creator_notes' then
      thing := r ->> 'channel'; say := thing;
      act := case tg_op when 'INSERT' then 'creator_noted' else 'creator_note_cleared' end;
    when 'staff_messages' then
      whom := (r ->> 'author_id')::uuid; thing := r ->> 'id';
      if whom <> me and o ->> 'removed_at' is null and n ->> 'removed_at' is not null then act := 'staff_message_removed'; end if;
    else return null;
    end case;
    if act is not null then perform public.mod_note(act, g, whom, p_ref => thing, p_subject => say); end if;
  exception when others then
    -- Never stop a moderator over the log: hiding something hurtful matters more.
    raise warning 'Mod log: % on % not logged: %', tg_op, tg_table_name, sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.log_mod_action() from public, anon, authenticated;

do $$
declare t text; what text; only_when text;
begin
  for t, what, only_when in values
    ('chat_messages',        'update of removed_at, spoiler, poll', null),
    ('drafts',               'update of status',                    'old.status is distinct from new.status'),
    ('draft_batches',        'update of status',                    'old.status is distinct from new.status'),
    ('flags',                'update of status',                    'old.status is distinct from new.status'),
    ('questions',            'update of status',                    'old.status is distinct from new.status'),
    ('videos',               'update of status',                    'old.status is distinct from new.status'),
    ('communities',          'update of status',                    'old.status is distinct from new.status'),
    ('tier_removed_reasons', 'insert',                              null),
    ('pinned_posts',         'insert or update of unpinned_at',     null),
    ('chat_answers',         'insert or update or delete',          null),
    ('chat_topics',          'insert',                              null),
    ('creator_notes',        'insert or delete',                    null),
    ('staff_messages',       'update of removed_at',                null),
    ('discord_hooks',        'insert or update of url, kinds or delete', null)
  loop
    execute format('drop trigger if exists zz_mod_log on public.%I', t);
    execute format('create trigger zz_mod_log after %s on public.%I for each row %s execute function public.log_mod_action()',
      what, t, case when only_when is not null then 'when (' || only_when || ')' else '' end);
  end loop;
  -- Bringing an entry back leaves a note in its chat; no other new message is looked at.
  drop trigger if exists zz_mod_log_restored on public.chat_messages;
  create trigger zz_mod_log_restored after insert on public.chat_messages for each row
    when (new.kind = 'system' and new.event ->> 'restored' = 'true') execute function public.log_mod_action();
  -- Setups saved straight from the Workshop. Those that come from a published Draft have that Draft's line.
  drop trigger if exists zz_mod_log on public.games;
  create trigger zz_mod_log after update on public.games for each row
    when (current_user = 'authenticated' or old.status is distinct from new.status) execute function public.log_mod_action();
  drop trigger if exists zz_mod_log on public.game_blocks;
  create trigger zz_mod_log after insert or update on public.game_blocks for each row
    when (current_user = 'authenticated') execute function public.log_mod_action();
  drop trigger if exists zz_mod_log on public.app_pages;
  create trigger zz_mod_log after insert or delete on public.app_pages for each row
    when (current_user = 'authenticated') execute function public.log_mod_action();
  drop trigger if exists zz_mod_log_named on public.app_pages;
  create trigger zz_mod_log_named after update of title on public.app_pages for each row
    when (old.title is distinct from new.title) execute function public.log_mod_action();
end $$;

-- 2. The roles ------------------------------------------------------------------------------------------------------------
-- appointed_at: chosen by hand. Empty for someone who moderates a game because they started it.
alter table public.moderators add column if not exists appointed_by uuid references public.profiles (id) on delete set null;
alter table public.moderators add column if not exists appointed_at timestamptz;
create index if not exists moderators_appointed_by_fk_idx on public.moderators (appointed_by);
-- No rule ever let the browser write here; now it has no right to either.
revoke all on public.moderators from public, anon, authenticated;
grant select (id, profile_id, game_id, created_at, appointed_at) on public.moderators to anon, authenticated;

-- Staff: ArchMods, the Admin, and appointed game mods. Everything staff-only asks this one function. What staff may act on is still
-- can_handle_report's to say, so a game mod reads every report and acts on their own game's.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.runs_village(auth.uid())
    or exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.appointed_at is not null))
$$;
revoke execute on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- g null: an ArchMod, which only the Admin may appoint or remove. Internal.
create or replace function public.may_appoint(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and case when g is null
    then exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder)
    else public.runs_village(auth.uid()) end
$$;
revoke execute on function public.may_appoint(text) from public, anon, authenticated;

create or replace function public.appoint_moderator(who uuid, g text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); had public.moderators%rowtype; game text;
begin
  if not public.may_appoint(g) then
    raise exception '%', case when g is null then 'Only the Admin appoints ArchMods.' else 'Only ArchMods and the Admin appoint game mods.' end using errcode = 'P0001';
  end if;
  if g is not null then
    select coalesce(short_title, title) into game from public.games where id = g and status <> 'archived';
    if game is null then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  end if;
  -- One at a time for the same person: a village-wide row can't be kept single by the table's own rule (its game is empty).
  perform 1 from public.profiles where id = who for update;
  if not found then raise exception 'That villager isn''t here.' using errcode = 'P0001'; end if;
  if public.runs_village(who) then raise exception 'They already look after the whole village.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.mutes x where x.profile_id = who and x.lifted_at is null and (x.until is null or x.until > now())
             and (x.game_id is null or g is null or x.game_id = g)) then
    raise exception 'They''re muted there. Lift that first.' using errcode = 'P0001';
  end if;
  select * into had from public.moderators where profile_id = who and game_id is not distinct from g;
  if had.appointed_at is not null then raise exception 'They''re already a mod there.' using errcode = 'P0001'; end if;
  if not public.count_write('appoint', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 changes to the team an hour at most.' using errcode = 'P0001';
  end if;
  if had.id is not null then
    update public.moderators set appointed_by = me, appointed_at = now() where id = had.id;
  else
    insert into public.moderators (profile_id, game_id, appointed_by, appointed_at) values (who, g, me, now());
  end if;
  perform public.mod_note(case when g is null then 'archmod_added' else 'mod_added' end, g, who);
  insert into public.inbox (profile_id, game_id, type, payload) values (who, g, 'mod_added', jsonb_build_object(
    'title', case when g is null then 'You''re an ArchMod now' else 'You''re a mod of ' || game || ' now' end,
    'body', 'The Staff Room is open to you: reports, the staff chat and the log.', 'href', '/staff'));
end $$;

create or replace function public.remove_moderator(who uuid, g text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not public.may_appoint(g) then
    raise exception '%', case when g is null then 'Only the Admin removes ArchMods.' else 'Only ArchMods and the Admin remove game mods.' end using errcode = 'P0001';
  end if;
  if g is null and exists (select 1 from public.profiles where id = who and is_founder) then
    raise exception 'The Admin stays.' using errcode = 'P0001';
  end if;
  if not public.count_write('appoint', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 changes to the team an hour at most.' using errcode = 'P0001';
  end if;
  delete from public.moderators where profile_id = who and game_id is not distinct from g;
  if not found then raise exception 'They''re not a mod there.' using errcode = 'P0001'; end if;
  perform public.mod_note(case when g is null then 'archmod_removed' else 'mod_removed' end, g, who);
end $$;

-- Who's on the team, for the Staff Room. role: admin, archmod, mod (appointed) or starter (moderates the game they started).
create or replace function public.staff_team()
returns table (profile_id uuid, name text, username text, game_id text, role text, since timestamptz, by_name text, can_remove boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  return query
  select p.id, coalesce(nullif(p.display_name, ''), p.username), p.username, t.game_id, t.role, t.since,
         coalesce(nullif(b.display_name, ''), b.username), t.role <> 'admin' and public.may_appoint(t.game_id)
  from (select f.id as who, null::text as game_id, 'admin' as role, f.created_at as since, null::uuid as by_id from public.profiles f where f.is_founder
        union all
        select m.profile_id, m.game_id, case when m.game_id is null then 'archmod' when m.appointed_at is not null then 'mod' else 'starter' end,
               coalesce(m.appointed_at, m.created_at), m.appointed_by
        from public.moderators m
        where m.game_id is not null or not exists (select 1 from public.profiles f where f.id = m.profile_id and f.is_founder)) t
  join public.profiles p on p.id = t.who left join public.profiles b on b.id = t.by_id
  order by array_position(array['admin', 'archmod', 'mod', 'starter'], t.role), t.game_id, t.since;
end $$;

revoke execute on function public.appoint_moderator(uuid, text) from public, anon;
revoke execute on function public.remove_moderator(uuid, text) from public, anon;
revoke execute on function public.staff_team() from public, anon;
grant execute on function public.appoint_moderator(uuid, text) to authenticated;
grant execute on function public.remove_moderator(uuid, text) to authenticated;
grant execute on function public.staff_team() to authenticated;

-- Names: as in 20261230200000_account_checks.sql, and none that ends like a mod tag ("oot mods") or says ArchMod.
create or replace function public.staff_like_name(t text, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with k as (select regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]', '', 'g') as key)
  select k.key <> '' and (
    k.key ~ '^(the)?village(s)?(staff|team|mod|mods|moderator|moderators|admin|admins|official|support|founder|bot)?$'
    or k.key ~ '^(staff|mod|mods|moderator|moderators|admin|admins|administrator|founder|official|support|system)$'
    or k.key ~ '(mods|moderators|archmod|archmoderator)$'
    or exists (select 1 from public.profiles p where p.id <> who and public.runs_village(p.id)
               and k.key in (regexp_replace(lower(coalesce(p.display_name, '')), '[^a-z0-9]', '', 'g'),
                             regexp_replace(p.username, '[^a-z0-9]', '', 'g'))))
  from k
$$;
revoke execute on function public.staff_like_name(text, uuid) from public, anon, authenticated;

-- 3. Tagging the mods -----------------------------------------------------------------------------------------------------
-- Everyone a mod tag reaches, without whoever wrote it. A game nobody else moderates reaches the ArchMods, so a call for help
-- never goes unheard. Internal.
create or replace function public.mod_group(g text, but uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with own as (select m.profile_id as id from public.moderators m where g is not null and m.game_id = g and m.profile_id is distinct from but)
  select id from own
  union
  select p.id from public.profiles p where not exists (select 1 from own) and p.id is distinct from but
    and (p.is_founder or exists (select 1 from public.moderators m where m.profile_id = p.id and m.game_id is null))
$$;
revoke execute on function public.mod_group(text, uuid) from public, anon, authenticated;

alter table public.chat_mentions drop constraint if exists chat_mentions_why_check;
alter table public.chat_mentions add constraint chat_mentions_why_check check (why in ('tag', 'reply', 'mods'));

create or replace function public.chat_mod_calls() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;  -- the SQL Editor and seeds
  if (select count(distinct m.arr[1]) from regexp_matches(new.body, '<@(archmods|mods:[a-z0-9-]{1,64})>', 'g') as m(arr)) > 3 then
    raise exception 'Tag 3 groups of mods at most in one message.' using errcode = 'P0001';
  end if;
  if not public.is_staff() and not public.count_write('mod_call', auth.uid(), 10, interval '1 hour') then
    raise exception 'You''ve tagged the mods 10 times this hour. To point out a message, use Report in its menu.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.chat_mod_calls() from public, anon, authenticated;
drop trigger if exists zy_mod_calls on public.chat_messages;
create trigger zy_mod_calls before insert on public.chat_messages for each row
  when (new.kind = 'chat' and new.body ~ '<@(archmods|mods:[a-z0-9-]{1,64})>') execute function public.chat_mod_calls();

-- As in 20261222000000_chat_data.sql, plus the mod tags (last, so someone tagged by name or replied to keeps that).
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

    if new.body ~ '<@(archmods|mods:[a-z0-9-]{1,64})>' then
      insert into public.chat_mentions (message_id, profile_id, why, scope, game_id, thread_key)
      select distinct new.id, who.id, 'mods', new.scope, new.game_id, k
      from regexp_matches(new.body, '<@(?:archmods|mods:([a-z0-9-]{1,64}))>', 'g') as m(arr)
      cross join lateral public.mod_group(m.arr[1], new.author_id) as who(id)
      on conflict do nothing;
    end if;
  exception when others then
    -- Never fail a message over its follow, read mark or mentions.
    raise warning 'Chat follow, read mark or mentions skipped for message %: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.chat_thread_news() from public, anon, authenticated;

-- 4. 1-hour bans, and their review -----------------------------------------------------------------------------------------
-- review: open until an ArchMod decides; empty for a mute that needs no review.
alter table public.mutes add column if not exists review text;
alter table public.mutes add column if not exists reviewed_by uuid references public.profiles (id) on delete set null;
alter table public.mutes add column if not exists reviewed_at timestamptz;
alter table public.mutes add column if not exists review_note text;
alter table public.mutes drop constraint if exists mutes_review_ok;
alter table public.mutes add constraint mutes_review_ok
  check ((review is null or review in ('open', 'kept', 'extended', 'retracted')) and (review_note is null or char_length(review_note) <= 300));
create index if not exists mutes_reviewed_by_fk_idx on public.mutes (reviewed_by);
create index if not exists mutes_review_idx on public.mutes (created_at desc) where review = 'open';

-- What every mute and ban checks, then does. Internal: the functions below say who may ask for what.
create or replace function public.place_mute(who uuid, g text, p_until timestamptz, why text, p_review text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  me      uuid := auth.uid();
  words   text := btrim(coalesce(why, ''));
  village boolean;
  made    bigint;
begin
  if me is null or not public.can_handle_report(g) then
    raise exception 'Only a moderator can mute someone here.' using errcode = 'P0001';
  end if;
  if g is not null and not exists (select 1 from public.games where id = g) then
    raise exception 'That game isn''t here.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = who) then
    raise exception 'That villager isn''t here.' using errcode = 'P0001';
  end if;
  if who = me then raise exception 'You can''t mute yourself.' using errcode = 'P0001'; end if;
  village := public.runs_village(me);
  if public.runs_village(who) or (not village and exists (select 1 from public.moderators m where m.profile_id = who and m.game_id = g)) then
    raise exception 'You can''t mute another moderator.' using errcode = 'P0001';
  end if;
  if char_length(words) not between 3 and 300 then
    raise exception 'Say why, in 3 to 300 characters. They''ll see it.' using errcode = 'P0001';
  end if;
  -- One at a time: two moderators acting on the same person at once wait for each other.
  perform 1 from public.profiles where id = who for update;
  if p_review is not null then
    if exists (select 1 from public.mutes x where x.profile_id = who and (x.game_id is null or x.game_id = g)
               and x.lifted_at is null and (x.until is null or x.until > now())) then
      raise exception 'They''re already banned or muted here.' using errcode = 'P0001';
    end if;
    if not village and exists (select 1 from public.mutes x where x.profile_id = who and x.game_id = g and x.review = 'retracted'
                               and x.reviewed_at > now() - interval '1 day') then
      raise exception 'An ArchMod took back a ban on them here today. Ask in the Staff Room first.' using errcode = 'P0001';
    end if;
  end if;
  if not public.count_write('mute', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 mutes an hour at most.' using errcode = 'P0001';
  end if;
  -- A new one takes the place of the one before it.
  update public.mutes x set lifted_at = now(), lifted_by = me
  where x.profile_id = who and x.game_id is not distinct from g and x.lifted_at is null and (x.until is null or x.until > now());
  insert into public.mutes (profile_id, game_id, until, reason, muted_by, by_village, review)
  values (who, g, p_until, words, me, village, p_review) returning id into made;
  return made;
end $$;
revoke execute on function public.place_mute(uuid, text, timestamptz, text, text) from public, anon, authenticated;

create or replace function public.mute_villager(who uuid, g text, days int, why text) returns bigint
language plpgsql security definer set search_path = public as $$
declare made bigint;
begin
  if auth.uid() is null or not public.can_handle_report(g) then
    raise exception 'Only a moderator can mute someone here.' using errcode = 'P0001';
  end if;
  if not public.runs_village(auth.uid()) then
    raise exception 'A game''s mod can ban for 1 hour. Anything longer is up to the ArchMods.' using errcode = 'P0001';
  end if;
  if days is not null and days not in (1, 7, 30) then
    raise exception 'Pick 1, 7 or 30 days, or until it''s lifted.' using errcode = 'P0001';
  end if;
  made := public.place_mute(who, g, now() + make_interval(days => days), why, null);
  perform public.mod_note('muted', g, who, p_ref => made::text, p_subject => coalesce(days || case days when 1 then ' day' else ' days' end, 'until lifted'), p_reason => why);
  return made;
end $$;

create or replace function public.ban_villager(who uuid, g text, why text) returns bigint
language plpgsql security definer set search_path = public as $$
declare made bigint; me uuid := auth.uid();
begin
  made := public.place_mute(who, g, now() + interval '1 hour', why, 'open');
  perform public.mod_note('banned', g, who, p_ref => made::text, p_subject => '1 hour', p_reason => why);
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, g, 'ban_review', jsonb_build_object('ban', made, 'who', who, 'title', 'A 1-hour ban to review',
    'body', (select coalesce(nullif(p.display_name, ''), p.username) from public.profiles p where p.id = who) || ': ' || btrim(why), 'href', '/staff')
  from public.mod_group(null, me) as s(id);
  return made;
end $$;

-- An ArchMod or the Admin: extend (1, 7 or 30 days from now, or until lifted), keep (the hour stands) or retract (over now).
create or replace function public.review_ban(p_ban bigint, p_decision text, p_days int default null, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.mutes%rowtype; made bigint; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if me is null or not public.runs_village(me) then
    raise exception 'Only ArchMods and the Admin review bans.' using errcode = 'P0001';
  end if;
  if p_decision is null or p_decision not in ('extend', 'keep', 'retract') then
    raise exception 'Extend it, keep it or retract it.' using errcode = 'P0001';
  end if;
  if p_decision = 'extend' and p_days is not null and p_days not in (1, 7, 30) then
    raise exception 'Pick 1, 7 or 30 days, or until it''s lifted.' using errcode = 'P0001';
  end if;
  if char_length(note) > 300 then raise exception '300 characters at most.' using errcode = 'P0001'; end if;
  -- The person first, then the ban: the order place_mute takes them in.
  perform 1 from public.profiles where id = (select m.profile_id from public.mutes m where m.id = p_ban) for update;
  select * into x from public.mutes where id = p_ban for update;
  if x.id is null or x.review is null then raise exception 'That ban isn''t here.' using errcode = 'P0001'; end if;
  if x.review <> 'open' then raise exception 'Someone already decided this one.' using errcode = 'P0001'; end if;
  if p_decision = 'extend' then
    made := public.place_mute(x.profile_id, x.game_id, now() + make_interval(days => p_days), x.reason, null);
  elsif p_decision = 'retract' then
    update public.mutes set lifted_at = now(), lifted_by = me where id = p_ban and lifted_at is null and until > now();
  end if;
  update public.mutes set review = case p_decision when 'extend' then 'extended' when 'keep' then 'kept' else 'retracted' end,
    reviewed_by = me, reviewed_at = now(), review_note = note where id = p_ban;
  update public.inbox set read_at = now() where type = 'ban_review' and payload ->> 'ban' = p_ban::text and read_at is null;
  perform public.mod_note(case p_decision when 'extend' then 'ban_extended' when 'keep' then 'ban_kept' else 'ban_retracted' end, x.game_id, x.profile_id,
    p_ref => coalesce(made, p_ban)::text,
    p_subject => case when p_decision = 'extend' then coalesce(p_days || case p_days when 1 then ' day' else ' days' end, 'until lifted') end, p_reason => note);
end $$;
create index if not exists inbox_ban_idx on public.inbox ((payload ->> 'ban')) where type = 'ban_review';

-- As before, plus the log; an ArchMod lifting a ban that waits for review has decided it.
create or replace function public.unmute_villager(p_mute bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.mutes%rowtype;
begin
  select * into x from public.mutes where id = p_mute for update;
  if me is null or x.id is null or x.profile_id = me or not public.can_handle_report(x.game_id) then
    raise exception 'That mute isn''t yours to lift.' using errcode = 'P0001';
  end if;
  if x.by_village and not public.runs_village(me) then
    raise exception 'A Village moderator has to lift this one.' using errcode = 'P0001';
  end if;
  if x.lifted_at is not null or x.until <= now() then return; end if;
  update public.mutes set lifted_at = now(), lifted_by = me where id = p_mute;
  if x.review = 'open' and public.runs_village(me) then
    update public.mutes set review = 'retracted', reviewed_by = me, reviewed_at = now() where id = p_mute;
    update public.inbox set read_at = now() where type = 'ban_review' and payload ->> 'ban' = p_mute::text and read_at is null;
    perform public.mod_note('ban_retracted', x.game_id, x.profile_id, p_ref => p_mute::text);
  else
    perform public.mod_note('mute_lifted', x.game_id, x.profile_id, p_ref => p_mute::text);
  end if;
end $$;

-- Bans waiting for a decision, for the Staff Room. earlier: how many times they were banned or muted before.
create or replace function public.staff_bans()
returns table (id bigint, at timestamptz, who uuid, who_name text, game_id text, reason text, until timestamptz, in_force boolean,
               lifted_at timestamptz, by_name text, earlier int, can_review boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  return query
  select x.id, x.created_at, x.profile_id, coalesce(nullif(p.display_name, ''), p.username), x.game_id, x.reason, x.until,
         x.lifted_at is null and x.until > now(), x.lifted_at, coalesce(nullif(b.display_name, ''), b.username),
         (select count(*)::int from public.mutes e where e.profile_id = x.profile_id and e.id < x.id), public.runs_village(auth.uid())
  from public.mutes x join public.profiles p on p.id = x.profile_id left join public.profiles b on b.id = x.muted_by
  where x.review = 'open' and x.profile_id <> auth.uid() order by x.created_at desc limit 200;
end $$;

revoke execute on function public.mute_villager(uuid, text, int, text) from public, anon;
revoke execute on function public.ban_villager(uuid, text, text) from public, anon;
revoke execute on function public.review_ban(bigint, text, int, text) from public, anon;
revoke execute on function public.unmute_villager(bigint) from public, anon;
revoke execute on function public.staff_bans() from public, anon;
grant execute on function public.mute_villager(uuid, text, int, text) to authenticated;
grant execute on function public.ban_villager(uuid, text, text) to authenticated;
grant execute on function public.review_ban(bigint, text, int, text) to authenticated;
grant execute on function public.unmute_villager(bigint) to authenticated;
grant execute on function public.staff_bans() to authenticated;

-- 5. The message to the reporter -------------------------------------------------------------------------------------------
alter table public.flags add column if not exists wants_update boolean;  -- empty: hasn't said. Read through the staff functions.

-- Where the reported thing is, in words: "Ocarina of Time › Help". Internal.
create or replace function public.report_place(f public.flags) returns text
language sql stable security definer set search_path = public as $$
  select concat_ws(' › ',
    coalesce((select coalesce(g.short_title, g.title) from public.games g where g.id = f.game_id),
             case (select m.scope from public.chat_messages m where m.id = f.message_id) when 'site' then 'the site forum' when 'talk' then 'Village talk' else 'Village' end),
    case when f.message_id is not null then (select t.name from public.chat_messages m
           join public.chat_messages p on m.thread_key = 'post:' || p.id join public.chat_topics t on t.id = p.topic_id where m.id = f.message_id)
         when f.draft_id is not null then (select d.title from public.drafts d where d.id = f.draft_id)
         when f.question_id is not null then 'a question' when f.video_id is not null then 'a video'
         when f.tier_placement_id is not null then 'a tier list' when f.community_id is not null then 'a community link' end)
$$;
revoke execute on function public.report_place(public.flags) from public, anon, authenticated;

create or replace function public.report_news() returns trigger
language plpgsql security definer set search_path = public as $$
declare place text;
begin
  begin
    if tg_op = 'INSERT' then
      perform public.report_notify(new);
    elsif tg_op = 'UPDATE' then
      update public.inbox set read_at = now() where type = 'report_new' and payload ->> 'flag' = new.id::text and read_at is null;
    else
      delete from public.inbox where type in ('report_new', 'report_sent') and payload ->> 'flag' = old.id::text;
    end if;
  exception when others then
    -- Never lose a report, or block handling one, over its notices.
    raise warning 'Notices for report % not updated: %', coalesce(new.id, old.id), sqlerrm;
  end;
  if tg_op = 'INSERT' then
    -- Apart from the staff's, so neither can stop the other. It names nobody.
    begin
      place := public.report_place(new);
      insert into public.inbox (profile_id, game_id, type, payload) values (new.reporter_id, new.game_id, 'report_sent', jsonb_build_object(
        'flag', new.id, 'reason', new.reason, 'where', place, 'title', 'Your report was sent',
        'body', 'Your report of ''' || case new.reason when 'spam' then 'Spam' when 'rude' then 'Rude or hurtful' when 'spoiler' then 'Unmarked spoiler'
          when 'wrong' then 'Wrong or made up' else 'Something else' end || ''' on ' || place
          || ' was sent to the Village Staff. They will review it and follow up when able.'));
    exception when others then
      raise warning 'Message to the reporter of % not sent: %', new.id, sqlerrm;
    end;
  end if;
  return null;
end $$;
revoke execute on function public.report_news() from public, anon, authenticated;
create index if not exists inbox_report_sent_idx on public.inbox ((payload ->> 'flag')) where type = 'report_sent';

-- The reporter's Yes or No, which they can change.
create or replace function public.answer_report(p_flag bigint, p_wants boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_wants is null then raise exception 'Say yes or no.' using errcode = 'P0001'; end if;
  if not public.count_write('report_answer', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 answers an hour at most.' using errcode = 'P0001';
  end if;
  update public.flags set wants_update = p_wants where id = p_flag and reporter_id = me;
  if not found then raise exception 'That report isn''t yours.' using errcode = 'P0001'; end if;
  update public.inbox set payload = payload || jsonb_build_object('answer', p_wants), read_at = coalesce(read_at, now())
  where profile_id = me and type = 'report_sent' and payload ->> 'flag' = p_flag::text;
end $$;
revoke execute on function public.answer_report(bigint, boolean) from public, anon;
grant execute on function public.answer_report(bigint, boolean) to authenticated;

-- As in 20261227000000_reports_reach_staff.sql, plus the answer (a new column, so it's dropped and made again).
drop function if exists public.staff_reports();
create function public.staff_reports()
returns table (id bigint, at timestamptz, reason text, note text, game_id text, reporter_id uuid, reporter_name text, can_act boolean,
               message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid,
               body text, spoiler boolean, hidden boolean, attachments jsonb, author_id uuid, author_name text, wants_update boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return query
  select f.id, f.created_at, f.reason, case when ok.act then f.note end, f.game_id, r.id, coalesce(nullif(r.display_name, ''), r.username),
         ok.act,
         f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id,
         case when ok.act or m.removed_at is null then left(coalesce(m.body, d.title, q.body, t.reason, c.name, c.pitch), 500) end,
         coalesce(m.spoiler, q.spoiler, false), m.removed_at is not null,
         case when ok.act or m.removed_at is null then coalesce(m.attachments, '[]'::jsonb) else '[]'::jsonb end,
         a.id, coalesce(nullif(a.display_name, ''), a.username), f.wants_update
  from public.flags f
  cross join lateral (select public.can_handle_report(f.game_id) as act) ok
  left join public.profiles r on r.id = f.reporter_id and ok.act
  left join public.chat_messages m on m.id = f.message_id
  left join public.drafts d on d.id = f.draft_id
  left join public.questions q on q.id = f.question_id
  left join public.tier_placements t on t.id = f.tier_placement_id
  left join public.communities c on c.id = f.community_id
  left join public.profiles a on a.id = public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
  where f.status = 'open' and a.id is distinct from auth.uid()
  order by f.created_at desc
  limit 200;
end $$;
revoke execute on function public.staff_reports() from public, anon;
grant execute on function public.staff_reports() to authenticated;

-- 6. Reading the log ---------------------------------------------------------------------------------------------------------
-- Newest first, before a line's id. A report about whoever is looking isn't in it, as everywhere else, nor who banned them; why one was handled goes to
-- those who can act on it. wants_update: someone who reported it asked for an update.
create or replace function public.staff_log(p_before bigint default null, p_limit int default 50, p_game text default null, p_about uuid default null)
returns table (id bigint, at timestamptz, actor uuid, actor_name text, action text, game_id text, target uuid, target_name text,
               message_id bigint, draft_id uuid, subject text, reason text, wants_update boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  return query
  select l.id, l.at, l.actor, coalesce(nullif(a.display_name, ''), a.username), l.action, l.game_id, l.target, coalesce(nullif(t.display_name, ''), t.username),
         l.message_id, l.draft_id, l.subject,
         case when l.flag_id is null or public.can_handle_report(l.game_id) then l.reason end,
         case when l.flag_id is not null then (select bool_or(f.wants_update) from public.flags f join public.flags one on one.id = l.flag_id
           where (f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
             is not distinct from (one.message_id, one.draft_id, one.question_id, one.video_id, one.tier_placement_id, one.community_id)) end
  from public.mod_log l left join public.profiles a on a.id = l.actor left join public.profiles t on t.id = l.target
  where (p_before is null or l.id < p_before) and (p_game is null or l.game_id = p_game)
    and (p_about is null or l.actor = p_about or l.target = p_about)
    and not (l.target is not distinct from auth.uid() and (l.flag_id is not null or l.action ~ '^(ban|mute)'))
  order by l.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;
revoke execute on function public.staff_log(bigint, int, text, uuid) from public, anon;
grant execute on function public.staff_log(bigint, int, text, uuid) to authenticated;

-- 7. Readout (every column should say true) ------------------------------------------------------------------------------------
select
  not has_table_privilege('authenticated', 'public.mod_log', 'select') and not has_table_privilege('authenticated', 'public.mod_log', 'insert')
    and not has_table_privilege('authenticated', 'public.mod_log', 'delete')
    and (select relrowsecurity from pg_class where oid = 'public.mod_log'::regclass)                                   as log_is_private,
  (select count(*) = 19 from pg_trigger where tgname in ('zz_mod_log', 'zz_mod_log_restored', 'zz_mod_log_named') and tgenabled = 'O') as every_action_is_logged,
  not has_table_privilege('authenticated', 'public.moderators', 'insert') and not has_table_privilege('authenticated', 'public.moderators', 'update')
    and not has_table_privilege('authenticated', 'public.moderators', 'delete')                                        as nobody_appoints_by_hand,
  (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
     from unnest(array['appoint_moderator(uuid, text)', 'remove_moderator(uuid, text)', 'staff_team()', 'ban_villager(uuid, text, text)',
       'review_ban(bigint, text, int, text)', 'staff_bans()', 'staff_log(bigint, int, text, uuid)', 'staff_reports()',
       'answer_report(bigint, boolean)', 'mute_villager(uuid, text, int, text)', 'unmute_villager(bigint)']) f)          as signed_in_only,
  (select not bool_or(has_function_privilege('authenticated', f, 'execute'))
     from unnest(array['mod_note(text, text, uuid, bigint, uuid, bigint, text, text, text)', 'log_mod_action()', 'may_appoint(text)',
       'mod_group(text, uuid)', 'chat_mod_calls()', 'place_mute(uuid, text, timestamptz, text, text)', 'report_place(public.flags)']) f) as inner_parts_are_private,
  exists (select 1 from pg_trigger where tgname = 'zy_mod_calls' and tgenabled = 'O')                                   as mod_tags_are_limited,
  public.staff_like_name('OoT Mods', gen_random_uuid()) and not public.staff_like_name('Lena', gen_random_uuid())       as tag_names_are_kept,
  not has_column_privilege('authenticated', 'public.flags', 'wants_update', 'select')                                   as answers_are_staff_only;
