-- Pins and Save (Build 40; docs/forums.md). Safe to run twice.
-- Run after 20261231300000_safety_gaps.sql, in the SQL Editor as usual. The site works before and after it: nothing shows
-- until the new code is live. The six starter threads stay pinned as they are. Whenever you rerun
-- 20261231000000_starter_threads.sql for a new game, run this again after it.
--
--   forum_pin_rules()  the numbers, in one place: 3 pins a forum; the top 5 builders of a game, with at least 10 things live.
--   pinned_posts       (from Build 37b) gains its forum, who pinned it, and when it was unpinned. An unpinned starter keeps its
--                      row, so the starter script never posts it again.
--   chat_saves         what you saved: one row per person per message. You can read only your own; nobody else can, moderators
--                      included. (chat_thread_marks holds one row per chat, so it can't say which message.)
--   can_pin, pin_post, save_message   what the site calls. Nobody writes either table directly.

do $$
begin
  if to_regclass('public.pinned_posts') is null or to_regclass('public.chat_answers') is null
     or to_regprocedure('public.can_signal()') is null then
    raise exception 'Run 20261231300000_safety_gaps.sql and everything before it first.';
  end if;
end $$;

-- 1. The rules --------------------------------------------------------------------------------------------------------
create or replace function public.forum_pin_rules() returns table (max_pins int, top_builders int, min_live int)
language sql immutable set search_path = public as $$ select 3, 5, 10 $$;
revoke execute on function public.forum_pin_rules() from public, anon, authenticated;

-- 2. Pins -------------------------------------------------------------------------------------------------------------
alter table public.pinned_posts alter column key drop not null;  -- only starters have one
alter table public.pinned_posts add column if not exists scope text;
alter table public.pinned_posts add column if not exists game_id text references public.games (id) on delete cascade;
alter table public.pinned_posts add column if not exists pinned_by uuid references public.profiles (id) on delete set null;
alter table public.pinned_posts add column if not exists unpinned_at timestamptz;
update public.pinned_posts p set scope = m.scope, game_id = m.game_id
from public.chat_messages m where m.id = p.message_id and p.scope is null;
alter table public.pinned_posts alter column scope set not null;
create index if not exists pinned_posts_game_id_fk_idx on public.pinned_posts (game_id);
create index if not exists pinned_posts_pinned_by_fk_idx on public.pinned_posts (pinned_by);

-- Everyone reads what's pinned now, but not who pinned it. "Restrictive" adds to the rule already there.
drop policy if exists "only what is pinned now" on public.pinned_posts;
create policy "only what is pinned now" on public.pinned_posts as restrictive for select to anon, authenticated
  using (unpinned_at is null);
revoke all on public.pinned_posts from public, anon, authenticated;
grant select (message_id, key, scope, game_id, created_at, unpinned_at) on public.pinned_posts to anon, authenticated;

-- A pin's forum is its post's. A starter that would be a fourth pin (a game that already has its own) arrives unpinned.
create or replace function public.pinned_posts_place() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select m.scope, m.game_id into new.scope, new.game_id from public.chat_messages m where m.id = new.message_id;
  if new.key is not null and new.unpinned_at is null
     and (select count(*) from public.pinned_posts p where p.scope = new.scope and p.game_id is not distinct from new.game_id
            and p.unpinned_at is null) >= (select r.max_pins from public.forum_pin_rules() r) then
    new.unpinned_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.pinned_posts_place() from public, anon, authenticated;
drop trigger if exists pinned_posts_place on public.pinned_posts;
create trigger pinned_posts_place before insert on public.pinned_posts for each row execute function public.pinned_posts_place();

-- Someone muted can't pin. (Only for pins going up: a muted player can still take down their own pinned post.)
drop trigger if exists zz_not_muted on public.pinned_posts;
create trigger zz_not_muted before insert or update on public.pinned_posts
  for each row when (new.unpinned_at is null) execute function public.not_muted();

-- A post that's hidden or taken down loses its pin, so it doesn't hold one of the three places.
create or replace function public.unpin_hidden_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.pinned_posts set unpinned_at = now() where message_id = new.id and unpinned_at is null;
  return new;
end $$;
revoke execute on function public.unpin_hidden_post() from public, anon, authenticated;
drop trigger if exists unpin_hidden_post on public.chat_messages;
create trigger unpin_hidden_post after update of removed_at on public.chat_messages
  for each row when (old.removed_at is null and new.removed_at is not null and new.topic_id is not null)
  execute function public.unpin_hidden_post();

-- May I pin here? A moderator of the game, a Village moderator or the Founder; and in a game's forum, someone in the top 5 of
-- its Builders page (the same credit, in the same order: src/lib/live-credit.ts) with at least 10 entries and fixes live.
create or replace function public.can_pin(p_scope text, p_game text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r  record;
begin
  if me is null or not coalesce(public.chat_place_ok(p_scope, p_game), false) then return false; end if;
  if public.runs_village(me) or public.is_moderator(p_game) then return true; end if;
  if p_scope <> 'game' then return false; end if;
  select * into r from public.forum_pin_rules();
  return exists (
    select 1 from (
      select b.profile_id, b.entries + b.fixes as live,
             rank() over (order by b.entries + b.fixes + 2 * (b.confirmed + b.answers + b.helpful) desc, b.entries + b.fixes desc) as place
      from public.builder_credit(p_game) b
    ) t where t.profile_id = me and t.live >= r.min_live and t.place <= r.top_builders);
end $$;
revoke execute on function public.can_pin(text, text) from public, anon;
grant execute on function public.can_pin(text, text) to authenticated;

-- Pin a post (p_on) or unpin it. With 3 already up, p_replace names the one that makes room. One at a time per forum, so two
-- people pinning at once can't make four.
create or replace function public.pin_post(p_message bigint, p_on boolean default true, p_replace bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  me   uuid := auth.uid();
  post public.chat_messages%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'Say whether to pin it.' using errcode = 'P0001'; end if;
  select * into post from public.chat_messages m where m.id = p_message;
  if post.id is null or post.removed_at is not null or post.kind <> 'chat' or post.topic_id is null then
    raise exception 'That post isn''t here any more.' using errcode = 'P0001';
  end if;
  if not public.can_pin(post.scope, post.game_id) then
    raise exception 'Only moderators and the game''s top builders can pin posts.' using errcode = 'P0001';
  end if;
  if public.is_seed(post.author_id) then
    raise exception 'That''s a made-up post, so it can''t take one of the forum''s pins.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('village-pins:' || post.scope || ':' || coalesce(post.game_id, ''), 0));
  if p_on = exists (select 1 from public.pinned_posts p where p.message_id = post.id and p.unpinned_at is null) then return; end if;
  if not public.count_write('pin', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 pins an hour at most.' using errcode = 'P0001';
  end if;
  if not p_on then
    update public.pinned_posts set unpinned_at = now() where message_id = post.id;
    return;
  end if;
  update public.pinned_posts p set unpinned_at = now()
  where p.message_id = p_replace and p.scope = post.scope and p.game_id is not distinct from post.game_id and p.unpinned_at is null;
  if (select count(*) from public.pinned_posts p where p.scope = post.scope and p.game_id is not distinct from post.game_id
        and p.unpinned_at is null) >= (select r.max_pins from public.forum_pin_rules() r) then
    raise exception 'This forum has all its pins. Pick one to replace.' using errcode = 'P0001';
  end if;
  insert into public.pinned_posts (message_id, pinned_by) values (post.id, me)
  on conflict (message_id) do update set pinned_by = excluded.pinned_by, created_at = now(), unpinned_at = null;
end $$;
revoke execute on function public.pin_post(bigint, boolean, bigint) from public, anon;
grant execute on function public.pin_post(bigint, boolean, bigint) to authenticated;

-- 3. Saves ------------------------------------------------------------------------------------------------------------
create table if not exists public.chat_saves (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  message_id bigint not null references public.chat_messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, message_id)
);
create index if not exists chat_saves_message_id_fk_idx on public.chat_saves (message_id);
create index if not exists chat_saves_newest_idx on public.chat_saves (profile_id, created_at desc);
alter table public.chat_saves enable row level security;
drop policy if exists "read my saves" on public.chat_saves;
create policy "read my saves" on public.chat_saves for select to authenticated using (profile_id = (select auth.uid()));
revoke all on public.chat_saves from public, anon, authenticated;
grant select on public.chat_saves to authenticated;

-- Save a message or post (p_on), or take it back. 1000 at most; 120 changes an hour. Being muted doesn't stop it: it's private.
create or replace function public.save_message(p_message bigint, p_on boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'Say whether to save it.' using errcode = 'P0001'; end if;
  if p_on = exists (select 1 from public.chat_saves s where s.profile_id = me and s.message_id = p_message) then return; end if;
  -- Only what you can read: not hidden, and made-up messages only for staff.
  if p_on and not exists (select 1 from public.chat_messages m where m.id = p_message and m.removed_at is null and m.kind = 'chat'
                            and (not public.is_seed(m.author_id) or public.is_staff())) then
    raise exception 'That message isn''t here any more.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_save', me, 120, interval '1 hour') then
    raise exception 'Slow down a little: 120 saves an hour at most.' using errcode = 'P0001';
  end if;
  if not p_on then
    delete from public.chat_saves s where s.profile_id = me and s.message_id = p_message;
    return;
  end if;
  if (select count(*) from public.chat_saves s where s.profile_id = me) >= 1000 then
    raise exception 'You have 1000 saved messages, the most there can be. Take one off first.' using errcode = 'P0001';
  end if;
  insert into public.chat_saves (profile_id, message_id) values (me, p_message) on conflict do nothing;
end $$;
revoke execute on function public.save_message(bigint, boolean) from public, anon;
grant execute on function public.save_message(bigint, boolean) to authenticated;

-- 4. Seed: nothing to change. A save on a made-up message goes with the message (seed_remove), and made-up posts can't be pinned.

-- 5. Readout (every column should say true) ------------------------------------------------------------------------------
select
  not exists (select 1 from public.pinned_posts where unpinned_at is null group by scope, game_id having count(*) > 3) as three_pins_at_most,
  exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'pinned_posts' and permissive = 'RESTRICTIVE') as unpinned_stay_out,
  not has_column_privilege('anon', 'public.pinned_posts', 'pinned_by', 'select')
    and not has_column_privilege('authenticated', 'public.pinned_posts', 'pinned_by', 'select')                   as who_pinned_is_private,
  (select relrowsecurity from pg_class where oid = 'public.chat_saves'::regclass)
    and not has_table_privilege('anon', 'public.chat_saves', 'select')                                            as saves_are_private,
  not has_table_privilege('authenticated', 'public.pinned_posts', 'insert, update, delete')
    and not has_table_privilege('authenticated', 'public.chat_saves', 'insert, update, delete')                   as nobody_writes_directly,
  has_function_privilege('authenticated', 'public.pin_post(bigint, boolean, bigint)', 'execute')
    and has_function_privilege('authenticated', 'public.save_message(bigint, boolean)', 'execute')
    and has_function_privilege('authenticated', 'public.can_pin(text, text)', 'execute')                          as players_can_use_them,
  not has_function_privilege('anon', 'public.pin_post(bigint, boolean, bigint)', 'execute')
    and not has_function_privilege('anon', 'public.save_message(bigint, boolean)', 'execute')
    and not has_function_privilege('anon', 'public.can_pin(text, text)', 'execute')                               as visitors_cannot;
