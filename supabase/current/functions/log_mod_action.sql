-- Last changed by 20270128000000_serious_reports.sql
-- Before that: 20270101000000_mod_team.sql, 20270112000000_sheets.sql, 20270122000000_take_a_game_down.sql
CREATE OR REPLACE FUNCTION public.log_mod_action()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      if o ->> 'held_at' is distinct from n ->> 'held_at' then
        if n ->> 'held_at' is null and n ->> 'removed_at' is not null and n ->> 'removed_by' = me::text and o ->> 'removed_by' is null then
          perform public.mod_note('message_hidden', g, whom, (r ->> 'id')::bigint);
        end if;
      elsif (o ->> 'removed_at' is null) <> (n ->> 'removed_at' is null) then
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
      thing := concat_ws('|', n ->> 'message_id', n ->> 'draft_id', n ->> 'question_id', n ->> 'video_id', n ->> 'tier_placement_id', n ->> 'community_id', n ->> 'sheet_id', n ->> 'profile_id');
      -- Closing one closes every report on the same thing: one line.
      if not exists (select 1 from public.mod_log l where l.at = now() and l.actor = me and l.action = act and l.ref = thing
          and l.serious = public.serious_reason(n ->> 'reason')) then
        perform public.mod_note(act, g,
          coalesce((n ->> 'profile_id')::uuid, (select s.profile_id from public.player_sheets s where s.id = (n ->> 'sheet_id')::uuid), public.flag_target_author((n ->> 'message_id')::bigint, (n ->> 'draft_id')::uuid, (n ->> 'question_id')::uuid, (n ->> 'video_id')::uuid,
            (n ->> 'tier_placement_id')::uuid, (n ->> 'community_id')::uuid)),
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
      -- Taking a game down and putting it back write their own line, with why.
      if o ->> 'status' is distinct from n ->> 'status' and 'archived' in (o ->> 'status', n ->> 'status') then return null; end if;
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
end $function$;
