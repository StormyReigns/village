-- Confirm updates, keep them in your own view, and manage your own update (Build 15, 2026-12-20;
-- docs/blocks/ghosts.md). Safe to run twice. Run after 20261220100000_limits.sql, in the SQL Editor as usual. Nothing
-- else needs to run with it. Run the other way round, limits.sql's count_write is missing and this stops at the start.
--
-- The site works before and after: until this runs, "Show in my app" keeps its ticks on the device only, and an author
-- sees no Withdraw.
--
--   draft_shows    "Show in my app": a row means this player keeps this waiting update in their own view of the app.
--                  A player reads, adds and takes away only their own rows; nobody else sees them. Only on an update
--                  that's still waiting. 200 ticks an hour per player (counted in write_log, so ticking on and off
--                  counts every time). No update: a row is there or it isn't.
--   withdrawn      a new Draft status: its author took it back. It leaves the queue, stays readable in the Workshop with
--                  its talk, can't be published, and a moderator can only remove it (not reopen it).
--   own_draft(d, what, content)
--                  what = 'withdraw': the author takes back their own open Draft.
--                  what = 'replace':  the author sends a new version of their own open fix or new entry: the same Draft
--                                     and talk, the version it was written on kept, its votes cleared (and other
--                                     players' "Show in my app" ticks with them). 300 a day, like Drafts, 20 KB.
--                                     The version it replaces is kept in the talk's note ('was').
--                  Only the author, only while it waits (checking or open) and no moderator has decided it, never a
--                  batch row. Each writes a one-line note in the Draft's talk.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.count_write(text, uuid, integer, interval)') is null then
    raise exception 'Run 20261220100000_limits.sql first: this uses its count_write.';
  end if;
end $$;

-- 1. A new status: withdrawn ------------------------------------------------------------------------------------------
alter table public.drafts drop constraint if exists drafts_status_check;
alter table public.drafts add constraint drafts_status_check
  check (status in ('checking', 'open', 'approved', 'preview', 'stable', 'declined', 'removed', 'withdrawn'));

-- The browser's own Draft changes (20261220000000), plus: a withdrawn Draft stays withdrawn. A moderator may still
-- remove it (to hide it), never reopen or decline it. Publishing goes through ship_draft, which only takes a waiting one.
create or replace function public.drafts_client_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  -- The publishing functions run as their owner, so this only checks the browser.
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if old.status = 'stable' then
    raise exception 'That Draft is already in the app.' using errcode = 'P0001';
  end if;
  if old.status = 'withdrawn' and new.status is distinct from old.status and new.status <> 'removed' then
    raise exception 'Its author withdrew this update.' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status and new.status not in ('declined', 'removed', 'open') then
    raise exception 'Publish a Draft with the Publish button.' using errcode = 'P0001';
  end if;
  if new.decided_by is not null and new.decided_by is distinct from auth.uid() then
    raise exception 'A decision is signed by whoever makes it.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.drafts_client_guard() from public, anon, authenticated;

-- 2. "Show in my app" -------------------------------------------------------------------------------------------------
create table if not exists public.draft_shows (
  draft_id   uuid not null references public.drafts (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (draft_id, player_id)
);
create index if not exists draft_shows_player_idx on public.draft_shows (player_id, created_at);
alter table public.draft_shows enable row level security;

drop policy if exists "read my shows" on public.draft_shows;
create policy "read my shows" on public.draft_shows for select to authenticated
  using (player_id = auth.uid());
drop policy if exists "show in my app" on public.draft_shows;
create policy "show in my app" on public.draft_shows for insert to authenticated
  with check (player_id = auth.uid()
    and exists (select 1 from public.drafts d where d.id = draft_id and d.status in ('checking', 'open')));
drop policy if exists "stop showing" on public.draft_shows;
create policy "stop showing" on public.draft_shows for delete to authenticated
  using (player_id = auth.uid());

revoke all on public.draft_shows from public, anon, authenticated;
grant select, insert, delete on public.draft_shows to authenticated;

-- The date is the moment a row arrives (20261111130000), then 200 ticks an hour.
drop trigger if exists a0_created_at_now on public.draft_shows;
create trigger a0_created_at_now before insert or update on public.draft_shows
  for each row execute function public.created_at_now();

create or replace function public.draft_shows_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if not public.count_write('draft_shows', new.player_id, 200, interval '1 hour') then
    raise exception 'Slow down a little: 200 an hour at most.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.draft_shows_slow_down() from public, anon, authenticated;
drop trigger if exists draft_shows_slow_down on public.draft_shows;
create trigger draft_shows_slow_down before insert on public.draft_shows
  for each row execute function public.draft_shows_slow_down();

-- 3. The author's own waiting update: replace or withdraw --------------------------------------------------------------
create or replace function public.own_draft(d uuid, what text, new_content jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  dr public.drafts%rowtype;
  nm text;
  page text;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into dr from public.drafts where id = d for update;
  if dr.id is null then raise exception 'That update no longer exists.' using errcode = 'P0001'; end if;
  if dr.author_id is distinct from me then
    raise exception 'Only the player who sent this update can change it.' using errcode = 'P0001';
  end if;
  if dr.status not in ('checking', 'open') or dr.decided_by is not null then
    raise exception 'This update has already been decided.' using errcode = 'P0001';
  end if;
  if dr.batch_id is not null then
    raise exception 'This update came in a sheet. Change the sheet instead.' using errcode = 'P0001';
  end if;
  select page_key into page from public.game_blocks where game_id = dr.game_id and block_key = dr.block_key;

  if what = 'withdraw' then
    update public.drafts set status = 'withdrawn', decided_by = me, decided_at = now(), decline_reason = null where id = d;
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (dr.game_id, me, left(dr.title || ' was withdrawn by its author.', 4000), page, d,
      case when dr.card_id is null then 'draft:' || d else 'card:' || dr.card_id end, 'system',
      jsonb_build_object('type', 'withdrawn', 'draft', d, 'author', me));

  elsif what = 'replace' then
    if dr.action <> 'edit' then
      raise exception 'Only a fix or a new entry can be replaced.' using errcode = 'P0001';
    end if;
    if new_content is null or jsonb_typeof(new_content) <> 'object' then
      raise exception 'Send the new version.' using errcode = 'P0001';
    end if;
    nm := btrim(coalesce(new_content ->> 'name', ''));
    if char_length(nm) not between 1 and 120 then
      raise exception 'Names can be 1 to 120 characters.' using errcode = 'P0001';
    end if;
    if octet_length(new_content::text) > 20000 then
      raise exception 'That''s too long to send. Split it into smaller changes.' using errcode = 'P0001';
    end if;
    if not public.is_village_moderator() and not public.count_write('draft_replace', me, 300, interval '1 day') then
      raise exception 'That''s a lot of changes for one day. You can send more tomorrow.' using errcode = 'P0001';
    end if;
    -- The same Draft and talk, on the version it was written on (base_revision_id is left as it is).
    update public.drafts set content = new_content, title = nm, theory = coalesce(new_content ->> 'flag', '') = 'unconfirmed' where id = d;
    -- Votes were on the old version.
    delete from public.draft_votes where draft_id = d;
    delete from public.draft_shows where draft_id = d and player_id <> me;
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (dr.game_id, me, left(nm || ': its author sent a new version. Checks so far were cleared.', 4000), page, d,
      case when dr.card_id is null then 'draft:' || d else 'card:' || dr.card_id end, 'system',
      -- The version it replaces stays in the talk, so what was said about it still makes sense.
      jsonb_build_object('type', 'replaced', 'draft', d, 'author', me, 'was', dr.content));

  else
    raise exception 'Say withdraw or replace.' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function public.own_draft(uuid, text, jsonb) from public, anon;
grant execute on function public.own_draft(uuid, text, jsonb) to authenticated;

-- 4. Readout: every line should say true ------------------------------------------------------------------------------
select
  (select pg_get_constraintdef(oid) like '%withdrawn%' from pg_constraint where conname = 'drafts_status_check') as status_withdrawn,
  (select relrowsecurity from pg_class where oid = 'public.draft_shows'::regclass)                                  as shows_rls_on,
  (select count(*) = 3 from pg_policies where schemaname = 'public' and tablename = 'draft_shows')                    as shows_three_policies,
  not has_table_privilege('anon', 'public.draft_shows', 'select')                                                    as shows_hidden_from_anon,
  not has_table_privilege('authenticated', 'public.draft_shows', 'update')                                           as shows_no_update,
  (select count(*) = 2 from pg_trigger where tgrelid = 'public.draft_shows'::regclass and not tgisinternal)           as shows_two_triggers,
  has_function_privilege('authenticated', 'public.own_draft(uuid, text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.own_draft(uuid, text, jsonb)', 'execute')                         as own_draft_signed_in_only,
  (select prosecdef and proconfig::text like '%search_path=public%' from pg_proc where oid = 'public.own_draft(uuid, text, jsonb)'::regprocedure) as own_draft_definer_with_path,
  (select prosrc like '%withdrawn%' from pg_proc where oid = 'public.drafts_client_guard()'::regprocedure)          as guard_keeps_withdrawn;
