-- Pictures, live signals and new accounts (review 2026-12-24, findings 1.6, 1.8 and 2.4; docs/staff.md). Safe to run twice.
-- Run after 20261231100000_staff_village_wide.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- The site as it is keeps working after this.
--
--   Pictures      a message can only list pictures its author uploaded, in the folder of the place it's posted in. Hiding a
--                 message deletes the files it lists, so it could be made to delete someone else's.
--   Live signals  "refresh", "votes" and "typing" move to private lines (signals:...). Everyone may listen, as they can read the
--                 chats; only someone signed in, and not muted everywhere, may send.
--   New accounts  new = joined under 2 days ago, and with a Discord account under 30 days old (or none). Someone who has had
--                 Discord for a while is never "new", so friends a Builder invites can vote at once. While new: 5 messages a
--                 minute and 60 an hour (10 a minute otherwise), 60 Drafts a day (300 otherwise; no change in a game they
--                 moderate), and no vote to launch a game.

do $$
begin
  if to_regprocedure('public.runs_village(uuid)') is null or to_regclass('public.mutes') is null then
    raise exception 'Run the 20261230 files first.';
  end if;
end $$;

-- 1. A message's pictures are its author's own ------------------------------------------------------------------------------------
create or replace function public.chat_pictures_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  folder text := coalesce(new.game_id, '_' || new.scope);  -- the game's, or _site or _talk (pictureFolder in src/lib/forum.ts)
  pic    jsonb;
  pth    text;
begin
  if new.attachments is null or auth.uid() is null then return new; end if;
  for pic in select value from jsonb_array_elements(new.attachments) loop
    pth := pic ->> 'path';
    if pth is null or char_length(pth) > 200 or split_part(pth, '/', 1) is distinct from folder
       or split_part(pth, '/', 2) is distinct from new.author_id::text
       or split_part(pth, '/', 3) !~ '^[0-9a-f-]{36}\.(webp|jpg|png|gif)$' or split_part(pth, '/', 4) <> '' then
      raise exception 'A picture has to be one you uploaded here.' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.chat_pictures_check() from public, anon, authenticated;
drop trigger if exists chat_pictures_check on public.chat_messages;
create trigger chat_pictures_check before insert or update of attachments on public.chat_messages
  for each row execute function public.chat_pictures_check();

-- 2. Live signals ------------------------------------------------------------------------------------------------------------------
create or replace function public.can_signal() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and not exists (
    select 1 from public.mutes m where m.profile_id = auth.uid() and m.game_id is null and m.lifted_at is null
      and (m.until is null or m.until > now()))
$$;
revoke execute on function public.can_signal() from public, anon;
grant execute on function public.can_signal() to authenticated;

-- Guarded, because the test database has no realtime.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists "hear signals" on realtime.messages';
    execute $p$create policy "hear signals" on realtime.messages for select to anon, authenticated
      using (extension = 'broadcast' and (select realtime.topic()) like 'signals:%')$p$;
    execute 'drop policy if exists "send signals" on realtime.messages';
    execute $p$create policy "send signals" on realtime.messages for insert to authenticated
      with check (extension = 'broadcast' and (select realtime.topic()) like 'signals:%' and (select public.can_signal()))$p$;
  end if;
end $$;

-- 3. New accounts ------------------------------------------------------------------------------------------------------------------
-- When a Discord account was made is written in its number (Discord calls it a snowflake: milliseconds since 2015 in the top bits).
-- It comes from the sign-in itself (auth.identities), not from anything the player can change.
create or replace function public.is_new_account(who uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('auth.identities') is null then return false; end if;  -- the test database
  return exists (select 1 from public.profiles p where p.id = who and p.created_at > now() - interval '2 days')
    and not public.runs_village(who)
    and not exists (select 1 from auth.identities i
      where i.user_id = who and i.provider = 'discord'
        and case when i.provider_id ~ '^[0-9]{15,20}$'
              then to_timestamp((trunc(i.provider_id::numeric / 4194304) + 1420070400000) / 1000.0) < now() - interval '30 days'
              else false end);
end $$;
revoke execute on function public.is_new_account(uuid) from public, anon, authenticated;

create or replace function public.new_account_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); joined timestamptz;
begin
  if me is null then return new; end if;  -- the SQL Editor and seeds
  if tg_table_name = 'chat_messages' then
    if new.kind <> 'chat' or not public.is_new_account(me) then return new; end if;
    if (select count(*) from public.chat_messages where author_id = me and kind = 'chat' and created_at > now() - interval '1 minute') >= 5 then
      raise exception 'New accounts can send 5 messages a minute. Give it a moment.' using errcode = 'P0001';
    end if;
    if (select count(*) from public.chat_messages where author_id = me and kind = 'chat' and created_at > now() - interval '1 hour') >= 60 then
      raise exception 'New accounts can send 60 messages an hour. You can send more soon.' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'drafts' then
    -- Batches keep their own limits.
    if new.batch_id is not null or public.is_moderator(new.game_id) or not public.is_new_account(me) then return new; end if;
    if (select count(*) from public.drafts where author_id = me and batch_id is null and created_at > now() - interval '1 day') >= 60 then
      raise exception 'New accounts can send 60 changes a day. You can send more tomorrow.' using errcode = 'P0001';
    end if;
  elsif public.is_new_account(me) then
    select created_at into joined from public.profiles where id = me;
    raise exception 'Your account is new, so you can vote for a game from % UTC.',
      to_char((joined + interval '2 days') at time zone 'UTC', 'FMDD Mon, HH24:MI') using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.new_account_limits() from public, anon, authenticated;
drop trigger if exists new_account_limits on public.chat_messages;
create trigger new_account_limits before insert on public.chat_messages for each row execute function public.new_account_limits();
drop trigger if exists new_account_limits on public.drafts;
create trigger new_account_limits before insert on public.drafts for each row execute function public.new_account_limits();
drop trigger if exists new_account_limits on public.game_votes;
create trigger new_account_limits before insert on public.game_votes for each row execute function public.new_account_limits();

-- 4. Readout (every column should say true) ------------------------------------------------------------------------------------------
select
  exists (select 1 from pg_trigger where tgname = 'chat_pictures_check' and tgenabled = 'O')            as pictures_checked,
  (select count(*) = 2 from pg_policies where schemaname = 'realtime' and tablename = 'messages'
     and policyname in ('hear signals', 'send signals'))                                                as signals_have_rules,
  not has_function_privilege('anon', 'public.can_signal()', 'execute')                                  as visitors_cannot_send,
  (select count(*) = 3 from pg_trigger where tgname = 'new_account_limits' and tgenabled = 'O')         as new_accounts_limited,
  not has_function_privilege('authenticated', 'public.is_new_account(uuid)', 'execute')                 as inner_part_is_private,
  not exists (select 1 from public.profiles p where p.is_founder and public.is_new_account(p.id))       as founder_is_not_new;
