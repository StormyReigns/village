-- Moderator powers and votes (launch audit 2026-12-20, batch B: findings 1, 4 and 15; audit/2026-12-20-report.md).
-- Safe to run twice. Run after 20261219300000_builder_credit.sql.
--
-- Anyone signed in can start a game and moderate it (start_game). Until now a moderator could also write the
-- game's tables straight from the browser, past every check in the publishing functions: launch without the 5 votes,
-- move the game to the top of the front page, delete entries (and with them their history and the audit trail), or
-- mark their own Draft published (which also handed out a Founding Builder number). After this:
--
--   entries (cards, card_revisions, card_pointers)   no writes from the browser at all. Only the publishing
--                                                    functions (ship_draft, ship_batch, restore_entry...) write them.
--   games         moderators update only what Game settings and the wiki check edit (name, platform, release date,
--                 genre, look, cover, routes, symbols, wiki). Status, launch time, popularity and who started it
--                 change only through launch_game / take_down_game / ship_game or the SQL editor. No inserts or
--                 deletes from the browser (start_game makes games).
--   game_blocks   moderators add and change Blocks as before (Add a Block, Set up, Type, planner, arranging), but
--                 can't delete one: deleting a Block deleted every entry in it, history included.
--   app_pages     moderators add and change Pages as before; one can be deleted only while no Block is on it (Add a
--                 Block takes back a Page it just made when the Block fails).
--   drafts        moderators may only decline, remove or reopen a Draft (status, decided_by, decided_at,
--                 decline_reason). Publishing goes through ship_draft / ship_batch; a published Draft can't be
--                 changed from the browser.
--   draft_votes, batch_votes   a vote can change its value, never move to another Draft or batch (moving one onto
--                 your own Draft was a self-vote that Standouts counted).
--   draft_credits a villager can only credit themself as the author of their own Draft.
--   Founding Builder   numbers go to changes that reach a launched game's app, so starting a game of your own and
--                 publishing into it doesn't hand one out.

-- Entries: the publishing functions only ------------------------------------------------------------------------
drop policy if exists "mods edit cards" on public.cards;
drop policy if exists "mods add revisions" on public.card_revisions;
drop policy if exists "mods move pointers" on public.card_pointers;
revoke insert, update, delete, truncate on public.cards, public.card_revisions, public.card_pointers, public.pointer_events
  from anon, authenticated;

-- Games: settings only ------------------------------------------------------------------------------------------
drop policy if exists "mods edit games" on public.games;
drop policy if exists "mods change game settings" on public.games;
create policy "mods change game settings" on public.games for update
  using (public.is_moderator(id)) with check (public.is_moderator(id));
revoke insert, update, delete, truncate on public.games from anon, authenticated;
grant update (title, short_title, platform, release_date, genre, shade, cover, paths, symbols, wiki)
  on public.games to authenticated;

-- Blocks: add and change, never delete --------------------------------------------------------------------------
drop policy if exists "mods edit blocks" on public.game_blocks;
drop policy if exists "mods add blocks" on public.game_blocks;
drop policy if exists "mods change blocks" on public.game_blocks;
create policy "mods add blocks" on public.game_blocks for insert
  with check (public.is_moderator(game_id));
create policy "mods change blocks" on public.game_blocks for update
  using (public.is_moderator(game_id)) with check (public.is_moderator(game_id));
revoke delete, truncate on public.game_blocks from anon, authenticated;

-- Pages: add and change; delete only an empty one ---------------------------------------------------------------
drop policy if exists "mods edit pages" on public.app_pages;
drop policy if exists "mods add pages" on public.app_pages;
drop policy if exists "mods change pages" on public.app_pages;
drop policy if exists "mods take back empty pages" on public.app_pages;
create policy "mods add pages" on public.app_pages for insert
  with check (public.is_moderator(game_id));
create policy "mods change pages" on public.app_pages for update
  using (public.is_moderator(game_id)) with check (public.is_moderator(game_id));
create policy "mods take back empty pages" on public.app_pages for delete
  using (public.is_moderator(game_id) and not exists (
    select 1 from public.game_blocks b where b.game_id = app_pages.game_id and b.page_key = app_pages.page_key));
revoke truncate on public.app_pages from anon, authenticated;

-- Drafts: decline, remove or reopen only ------------------------------------------------------------------------
revoke update, delete, truncate on public.drafts from anon, authenticated;
grant update (status, decided_by, decided_at, decline_reason) on public.drafts to authenticated;

create or replace function public.drafts_client_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  -- The publishing functions run as their owner, so this only checks the browser.
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if old.status = 'stable' then
    raise exception 'That Draft is already in the app.' using errcode = 'P0001';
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

drop trigger if exists drafts_client_guard on public.drafts;
create trigger drafts_client_guard before update on public.drafts
  for each row execute function public.drafts_client_guard();

-- Votes: a vote changes its value, never where it is -------------------------------------------------------------
-- One function per table: PL/pgSQL can't name a column the other table doesn't have.
create or replace function public.draft_vote_stays_put() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.draft_id is distinct from old.draft_id or new.voter_id is distinct from old.voter_id then
    raise exception 'A vote can only change its value.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.draft_vote_stays_put() from public, anon, authenticated;

create or replace function public.batch_vote_stays_put() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.batch_id is distinct from old.batch_id or new.voter_id is distinct from old.voter_id then
    raise exception 'A vote can only change its value.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.batch_vote_stays_put() from public, anon, authenticated;

drop trigger if exists draft_votes_stay_put on public.draft_votes;
create trigger draft_votes_stay_put before update on public.draft_votes
  for each row execute function public.draft_vote_stays_put();
drop trigger if exists batch_votes_stay_put on public.batch_votes;
create trigger batch_votes_stay_put before update on public.batch_votes
  for each row execute function public.batch_vote_stays_put();

-- The same rule as casting the vote: never on your own Draft or batch.
drop policy if exists "change vote" on public.draft_votes;
create policy "change vote" on public.draft_votes for update
  using (voter_id = auth.uid())
  with check (voter_id = auth.uid() and voter_id <> (select d.author_id from public.drafts d where d.id = draft_votes.draft_id));
drop policy if exists "change batch vote" on public.batch_votes;
create policy "change batch vote" on public.batch_votes for update
  using (voter_id = auth.uid())
  with check (voter_id = auth.uid() and voter_id <> (select b.author_id from public.draft_batches b where b.id = batch_votes.batch_id));

-- Credits: only yourself, as the author of your own Draft ---------------------------------------------------------
drop policy if exists "own credits" on public.draft_credits;
create policy "own credits" on public.draft_credits for insert
  with check (profile_id = auth.uid() and role = 'author'
              and exists (select 1 from public.drafts d where d.id = draft_credits.draft_id and d.author_id = auth.uid()));

-- Founding Builder: a change reaching a launched game's app ------------------------------------------------------
-- As 20261212000000_rewards.sql, plus the game's status. Removals and Page or setup changes still count
-- (docs/rewards.md, Decisions). Never blocks a publish; a failure is logged, not lost.
create or replace function public.founding_builder_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if exists (select 1 from public.games g where g.id = new.game_id and g.status in ('prelaunch', 'launch', 'live'))
       and not exists (select 1 from public.badge_awards where badge_key = 'founding-builder' and profile_id = new.author_id)
       and not exists (select 1 from public.profiles where id = new.author_id and is_founder)
       and (select count(*) from public.badge_awards where badge_key = 'founding-builder')
           < coalesce((select max_awards from public.badges where key = 'founding-builder'), 0) then
      perform public.award_badge('founding-builder', new.author_id, new.id);
    end if;
  exception when others then
    raise warning 'Founding Builder not checked for Draft %: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.founding_builder_check() from public, anon, authenticated;
