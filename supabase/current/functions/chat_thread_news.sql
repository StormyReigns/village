-- Last changed by 20270101000000_mod_team.sql
-- Before that: 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_thread_news()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
