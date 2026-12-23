-- Editing and removing your own chat messages (Build 30, 2026-12-22; docs/chat.md, "Press and hold"). Safe to run twice.
-- Run after 20261222000000_chat_data.sql, in the SQL Editor. The site works before and after: until it runs, choosing
-- Edit or Remove on your own message says it isn't ready yet.
--
--   edit_message(id, words)   the author changes the words of their own message, never anything else about it. Not once
--                             it's removed, and not a poll's question once someone has voted. 60 edits an hour.
--   remove_message(id)        the author hides their own message, as a moderator's removal does: gone for everyone, still
--                             seen by moderators. Not a forum post others have replied to. 60 an hour. There is no way
--                             back for the author; a moderator can restore it.
--   chat_messages.edited_at   when the words last changed, stamped by the database only.
--   chat_message_edits        the words before each change, and who changed them, so nobody can post something rude and
--                             quietly rewrite it after a report. Moderators of the place read it; nobody writes or deletes
--                             it. Kept by a trigger, so a moderator changing a message directly is recorded too.
--
-- No policy on chat_messages changes: players still can't update the table, only call these two functions.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.count_write(text, uuid, integer, interval)') is null
     or not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'chat_messages' and column_name = 'scope') then
    raise exception 'Run 20261222000000_chat_data.sql first: this uses its scope.';
  end if;
end $$;

-- 1. The words before each change --------------------------------------------------------------------------------------
alter table public.chat_messages add column if not exists edited_at timestamptz;

create table if not exists public.chat_message_edits (
  id          bigint generated always as identity primary key,
  message_id  bigint not null references public.chat_messages (id) on delete cascade,  -- no client can delete a message
  body        text not null,
  replaced_at timestamptz not null default now(),
  replaced_by uuid references public.profiles (id) on delete set null
);
create index if not exists chat_message_edits_idx on public.chat_message_edits (message_id, id);
alter table public.chat_message_edits enable row level security;
drop policy if exists "moderators read earlier words" on public.chat_message_edits;
create policy "moderators read earlier words" on public.chat_message_edits for select to authenticated
  using (exists (select 1 from public.chat_messages m where m.id = message_id and public.is_moderator(m.game_id)));
revoke all on public.chat_message_edits from public, anon, authenticated;
grant select on public.chat_message_edits to authenticated;

-- edited_at is the database's to say: nothing on a new message, now when the words change, else as it was.
create or replace function public.chat_keep_edits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.edited_at := null;
  elsif new.body is distinct from old.body then
    insert into public.chat_message_edits (message_id, body, replaced_by) values (old.id, old.body, auth.uid());
    new.edited_at := now();
  else
    new.edited_at := old.edited_at;
  end if;
  return new;
end $$;
revoke execute on function public.chat_keep_edits() from public, anon, authenticated;
drop trigger if exists chat_keep_edits on public.chat_messages;
create trigger chat_keep_edits before insert or update on public.chat_messages
  for each row execute function public.chat_keep_edits();

-- 2. Edit your own ----------------------------------------------------------------------------------------------------
create or replace function public.edit_message(mid bigint, words text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me    uuid := auth.uid();
  msg   public.chat_messages%rowtype;
  tidy  text := btrim(coalesce(words, ''), E' \t\r\n');
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into msg from public.chat_messages where id = mid for update;
  -- The same words for "not there" and "removed", so nothing is learned about a hidden message.
  if msg.id is null or msg.removed_at is not null then
    raise exception 'That message isn''t here any more.' using errcode = 'P0001';
  end if;
  if msg.author_id is distinct from me or msg.kind <> 'chat' then
    raise exception 'You can only edit your own messages.' using errcode = 'P0001';
  end if;
  if tidy = msg.body then return; end if;
  if tidy = '' and (msg.poll is not null or msg.topic_id is not null or jsonb_array_length(coalesce(msg.attachments, '[]'::jsonb)) = 0) then
    raise exception 'A message needs some words. To take it away, remove it.' using errcode = 'P0001';
  end if;
  if char_length(tidy) > 4000 then raise exception '4000 characters at most.' using errcode = 'P0001'; end if;
  if msg.poll is not null and exists (select 1 from public.chat_poll_votes v where v.message_id = mid) then
    raise exception 'People have voted in this poll, so its question stays as it is.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_edit', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 edits an hour at most.' using errcode = 'P0001';
  end if;
  update public.chat_messages set body = tidy where id = mid;
end $$;
revoke execute on function public.edit_message(bigint, text) from public, anon;
grant execute on function public.edit_message(bigint, text) to authenticated;

-- 3. Remove your own --------------------------------------------------------------------------------------------------
create or replace function public.remove_message(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  me  uuid := auth.uid();
  msg public.chat_messages%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into msg from public.chat_messages where id = mid for update;
  if msg.id is null or msg.removed_at is not null then
    raise exception 'That message isn''t here any more.' using errcode = 'P0001';
  end if;
  if msg.author_id is distinct from me or msg.kind <> 'chat' then
    raise exception 'You can only remove your own messages.' using errcode = 'P0001';
  end if;
  if msg.topic_id is not null and exists (
    select 1 from public.chat_messages r
    where r.thread_key = 'post:' || mid and r.id <> mid and r.author_id is distinct from me and r.removed_at is null) then
    raise exception 'Others have replied, so this post stays. You can still edit it.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_remove', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 removals an hour at most.' using errcode = 'P0001';
  end if;
  update public.chat_messages set removed_at = now(), removed_by = me where id = mid;
end $$;
revoke execute on function public.remove_message(bigint) from public, anon;
grant execute on function public.remove_message(bigint) to authenticated;

-- 4. Readout (every column should say true) ---------------------------------------------------------------------------
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'chat_messages'
          and column_name = 'edited_at')                                                          as edited_time_there,
  (select relrowsecurity from pg_class where oid = 'public.chat_message_edits'::regclass)         as earlier_words_guarded,
  exists (select 1 from pg_trigger where tgname = 'chat_keep_edits' and not tgisinternal)         as earlier_words_kept,
  not has_table_privilege('anon', 'public.chat_message_edits', 'select')                          as visitors_cannot_read_them,
  not has_table_privilege('authenticated', 'public.chat_message_edits', 'insert')
    and not has_table_privilege('authenticated', 'public.chat_message_edits', 'update')
    and not has_table_privilege('authenticated', 'public.chat_message_edits', 'delete')           as nobody_changes_them,
  has_function_privilege('authenticated', 'public.edit_message(bigint, text)', 'execute')
    and has_function_privilege('authenticated', 'public.remove_message(bigint)', 'execute')       as players_can_use_them,
  not has_function_privilege('anon', 'public.edit_message(bigint, text)', 'execute')
    and not has_function_privilege('anon', 'public.remove_message(bigint)', 'execute')            as visitors_cannot,
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'chat_messages'
              and cmd = 'UPDATE' and policyname <> 'mods moderate chat')                          as table_rules_unchanged;
