-- Database speed (Build 11, launch audit batch E: audit/2026-12-20-report.md, Part B point 7). Safe to run twice.
-- Run after 20261227000000_reports_reach_staff.sql, in the SQL Editor as usual. The site works before and after it.
--
-- Nobody gains or loses a right, and no words, votes or entries change:
--   1. Rules that ask "who is this?" (auth.uid()) for every row now ask once per query. Each rule is rewritten from what is
--      live now, only that one call changes, and the file stops, changing nothing, if anything else in a rule would differ.
--   2. tier_placements had two read rules, "yours or shared" and "you moderate the game". They become one with an "or".
--   3. Every link between tables gets an index, so following or deleting one doesn't read the whole table.
--   4. moderators, tier_list_saves and party_plan_saves get a primary key. It stops first if any row is there twice.
-- Not touched: rules on Supabase's own storage tables (pictures), the 5 indexes the advisor calls unused, and
-- chat_thread_marks (newer than the audit: no primary key, but its unique index does the job).
-- If an older migration is ever rerun it puts its own rules back the old way: rerun this one after it.

-- 0. Run order, and rows that are there twice ----------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.can_handle_report(text)') is null or to_regclass('public.forum_lines') is null
     or to_regclass('public.chat_message_edits') is null or to_regclass('public.game_asks') is null then
    raise exception 'Run 20261227000000_reports_reach_staff.sql and everything before it first.';
  end if;
  if exists (select 1 from public.moderators group by profile_id, game_id having count(*) > 1) then
    raise exception 'Nothing was changed: someone is listed twice in moderators for the same game (or twice Village-wide).';
  end if;
  if exists (select 1 from public.tier_list_saves group by profile_id, saved_at having count(*) > 1) then
    raise exception 'Nothing was changed: tier_list_saves has the same save twice.';
  end if;
  if exists (select 1 from public.party_plan_saves group by profile_id, saved_at having count(*) > 1) then
    raise exception 'Nothing was changed: party_plan_saves has the same save twice.';
  end if;
end $$;

-- 1. Two read rules on tier_placements become one ------------------------------------------------------------------------
-- Rules of this kind already add up with "or", so the one rule lets through exactly the same rows.
drop policy if exists "read own or shared placements" on public.tier_placements;
drop policy if exists "moderators read placements" on public.tier_placements;
drop policy if exists "read own, shared or moderated placements" on public.tier_placements;
create policy "read own, shared or moderated placements" on public.tier_placements for select
  using (exists (select 1 from public.tier_lists l where l.id = list_id
    and (l.profile_id = (select auth.uid()) or l.shared or public.is_moderator(l.game_id))));

-- 2. auth.uid() once per query -------------------------------------------------------------------------------------------
do $$
declare
  old_path text := current_setting('search_path');
  bare     constant text := '(?<!SELECT )auth\.uid\(\)';             -- not wrapped yet
  wrapped  constant text := '\(\s*SELECT auth\.uid\(\) AS uid\)';    -- how Postgres prints a wrapped one
  pol      record;
  now_is   record;
  n        int := 0;
begin
  perform set_config('search_path', '', true);   -- so every name in a rule is printed in full
  for pol in
    select p.oid, p.polname, p.polrelid, p.polcmd, p.polpermissive, p.polroles, c.relname,
           pg_catalog.pg_get_expr(p.polqual, p.polrelid) as u, pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) as w
    from pg_catalog.pg_policy p join pg_catalog.pg_class c on c.oid = p.polrelid
    where c.relnamespace = 'public'::regnamespace
    order by c.relname, p.polname
  loop
    continue when coalesce(pol.u, '') !~ bare and coalesce(pol.w, '') !~ bare;
    execute format('alter policy %I on public.%I', pol.polname, pol.relname)
      || coalesce(' using (' || regexp_replace(pol.u, bare, '(select auth.uid())', 'g') || ')', '')
      || coalesce(' with check (' || regexp_replace(pol.w, bare, '(select auth.uid())', 'g') || ')', '');

    -- Read it back: apart from the wrapping (and spaces), it must be the rule it was.
    select p.polcmd, p.polpermissive, p.polroles,
           pg_catalog.pg_get_expr(p.polqual, p.polrelid) as u, pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) as w
      into now_is from pg_catalog.pg_policy p where p.oid = pol.oid;
    if (now_is.polcmd, now_is.polpermissive, now_is.polroles) is distinct from (pol.polcmd, pol.polpermissive, pol.polroles)
       or regexp_replace(regexp_replace(now_is.u, wrapped, 'auth.uid()', 'g'), '\s+', ' ', 'g')
          is distinct from regexp_replace(regexp_replace(pol.u, wrapped, 'auth.uid()', 'g'), '\s+', ' ', 'g')
       or regexp_replace(regexp_replace(now_is.w, wrapped, 'auth.uid()', 'g'), '\s+', ' ', 'g')
          is distinct from regexp_replace(regexp_replace(pol.w, wrapped, 'auth.uid()', 'g'), '\s+', ' ', 'g') then
      raise exception 'Nothing was changed: the rule "%" on % would not have stayed the same.', pol.polname, pol.relname;
    end if;
    n := n + 1;
  end loop;
  perform set_config('search_path', old_path, true);
  raise notice '% rules now ask who you are once per query.', n;
end $$;

-- 3. An index for every link between tables ------------------------------------------------------------------------------
-- These two are from 20261124000000_inbox_news.sql, which was never run. Same names, so running it later adds no copies.
create index if not exists chat_author_idx on public.chat_messages (author_id, created_at);
create index if not exists votes_voter_idx on public.draft_votes (voter_id, created_at);
create index if not exists badge_awards_draft_id_fk_idx                 on public.badge_awards (draft_id);
create index if not exists badges_game_id_fk_idx                        on public.badges (game_id);
create index if not exists batch_votes_voter_id_fk_idx                  on public.batch_votes (voter_id);
create index if not exists card_pointers_revision_id_fk_idx             on public.card_pointers (revision_id);
create index if not exists card_pointers_updated_by_fk_idx              on public.card_pointers (updated_by);
create index if not exists card_revisions_created_by_fk_idx             on public.card_revisions (created_by);
create index if not exists chat_message_edits_replaced_by_fk_idx        on public.chat_message_edits (replaced_by);
create index if not exists chat_messages_linked_draft_id_fk_idx         on public.chat_messages (linked_draft_id);
create index if not exists chat_messages_removed_by_fk_idx              on public.chat_messages (removed_by);
create index if not exists chat_messages_reply_to_fk_idx                on public.chat_messages (reply_to);
create index if not exists chat_messages_topic_id_fk_idx                on public.chat_messages (topic_id);
create index if not exists chat_poll_votes_profile_id_fk_idx            on public.chat_poll_votes (profile_id);
create index if not exists chat_reactions_profile_id_fk_idx             on public.chat_reactions (profile_id);
create index if not exists chat_thread_marks_game_id_fk_idx             on public.chat_thread_marks (game_id);
create index if not exists chat_topics_created_by_fk_idx                on public.chat_topics (created_by);
create index if not exists chat_topics_game_id_fk_idx                   on public.chat_topics (game_id);
create index if not exists communities_decided_by_fk_idx                on public.communities (decided_by);
create index if not exists communities_listed_by_fk_idx                 on public.communities (listed_by);
create index if not exists community_votes_voter_id_fk_idx              on public.community_votes (voter_id);
create index if not exists creator_notes_noted_by_fk_idx                on public.creator_notes (noted_by);
create index if not exists discord_hooks_set_by_fk_idx                  on public.discord_hooks (set_by);
create index if not exists discord_outbox_game_id_fk_idx                on public.discord_outbox (game_id);
create index if not exists discord_sends_game_id_fk_idx                 on public.discord_sends (game_id);
create index if not exists draft_batches_decided_by_fk_idx              on public.draft_batches (decided_by);
create index if not exists draft_credits_profile_id_fk_idx              on public.draft_credits (profile_id);
create index if not exists drafts_base_revision_id_fk_idx               on public.drafts (base_revision_id);
create index if not exists drafts_card_id_fk_idx                        on public.drafts (card_id);
create index if not exists drafts_decided_by_fk_idx                     on public.drafts (decided_by);
create index if not exists flags_community_id_fk_idx                    on public.flags (community_id);
create index if not exists flags_draft_id_fk_idx                        on public.flags (draft_id);
create index if not exists flags_handled_by_fk_idx                      on public.flags (handled_by);
create index if not exists flags_message_id_fk_idx                      on public.flags (message_id);
create index if not exists flags_question_id_fk_idx                     on public.flags (question_id);
create index if not exists flags_tier_placement_id_fk_idx               on public.flags (tier_placement_id);
create index if not exists flags_video_id_fk_idx                        on public.flags (video_id);
create index if not exists forum_lines_author_id_fk_idx                 on public.forum_lines (author_id);
create index if not exists game_asks_game_id_fk_idx                     on public.game_asks (game_id);
create index if not exists game_blocks_game_id_page_key_fk_idx          on public.game_blocks (game_id, page_key);
create index if not exists game_votes_voter_id_fk_idx                   on public.game_votes (voter_id);
create index if not exists games_created_by_fk_idx                      on public.games (created_by);
create index if not exists inbox_game_id_fk_idx                         on public.inbox (game_id);
create index if not exists market_day_builders_profile_id_fk_idx        on public.market_day_builders (profile_id);
create index if not exists party_plans_profile_id_fk_idx                on public.party_plans (profile_id);
create index if not exists player_marks_game_id_fk_idx                  on public.player_marks (game_id);
create index if not exists pointer_events_actor_fk_idx                  on public.pointer_events (actor);
create index if not exists pointer_events_card_id_fk_idx                on public.pointer_events (card_id);
create index if not exists pointer_events_from_revision_fk_idx          on public.pointer_events (from_revision);
create index if not exists pointer_events_to_revision_fk_idx            on public.pointer_events (to_revision);
create index if not exists question_askers_profile_id_fk_idx            on public.question_askers (profile_id);
create index if not exists questions_answer_card_id_fk_idx              on public.questions (answer_card_id);
create index if not exists questions_answer_draft_id_fk_idx             on public.questions (answer_draft_id);
create index if not exists questions_answered_by_fk_idx                 on public.questions (answered_by);
create index if not exists questions_asked_by_fk_idx                    on public.questions (asked_by);
create index if not exists questions_card_id_fk_idx                     on public.questions (card_id);
create index if not exists questions_merged_into_fk_idx                 on public.questions (merged_into);
create index if not exists reports_card_id_fk_idx                       on public.reports (card_id);
create index if not exists reports_draft_id_fk_idx                      on public.reports (draft_id);
create index if not exists reports_game_id_fk_idx                       on public.reports (game_id);
create index if not exists reports_revision_id_fk_idx                   on public.reports (revision_id);
create index if not exists staff_messages_author_id_fk_idx              on public.staff_messages (author_id);
create index if not exists staff_messages_removed_by_fk_idx             on public.staff_messages (removed_by);
create index if not exists staff_messages_reply_to_fk_idx               on public.staff_messages (reply_to);
create index if not exists tier_lists_profile_id_fk_idx                 on public.tier_lists (profile_id);
create index if not exists video_votes_voter_id_fk_idx                  on public.video_votes (voter_id);
create index if not exists videos_removed_by_fk_idx                     on public.videos (removed_by);
-- This table is in 20261109120000_tier_lists_submit.sql but wasn't live on 2026-12-24, so only where it exists.
do $$
begin
  if to_regclass('public.tier_removed_reasons') is not null then
    create index if not exists tier_removed_reasons_card_id_fk_idx on public.tier_removed_reasons (card_id);
  end if;
end $$;

-- 4. Primary keys --------------------------------------------------------------------------------------------------------
-- moderators: an empty game_id means Village-wide, and a primary key can't hold an empty column, so it gets a plain
-- number. The rule against listing someone twice for a game stays.
-- The two save logs: who and when, which their old index already sorted by, so the key takes that index's place.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.moderators'::regclass and contype = 'p') then
    alter table public.moderators add column id bigint generated always as identity primary key;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.tier_list_saves'::regclass and contype = 'p') then
    alter table public.tier_list_saves add primary key (profile_id, saved_at);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.party_plan_saves'::regclass and contype = 'p') then
    alter table public.party_plan_saves add primary key (profile_id, saved_at);
  end if;
end $$;
drop index if exists public.tier_list_saves_idx;
drop index if exists public.party_plan_saves_idx;

-- 5. Readout (the first four say true, links_without_one is empty, tables_without_a_key names only chat_thread_marks) --------
with links as (
  select c.conrelid, c.conkey, c.conrelid::regclass::text || ' (' || (select string_agg(a.attname, ', ' order by k.o)
           from unnest(c.conkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n) || ')' as name
  from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace
), bare_links as (
  select l.name from links l where not exists (
    select 1 from pg_index i where i.indrelid = l.conrelid and i.indisvalid
      and (string_to_array(i.indkey::text, ' ')::smallint[])[1:cardinality(l.conkey)] = l.conkey
      -- An index over only some rows counts only when it leaves out nothing but the empty ones.
      and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) ~ '^\(\w+ IS NOT NULL\)$'))
)
select
  not exists (select 1 from pg_policies where schemaname = 'public'
    and (coalesce(qual, '') ~ '(?<!SELECT )auth\.uid\(\)' or coalesce(with_check, '') ~ '(?<!SELECT )auth\.uid\(\)'))  as rules_ask_once,
  not exists (select 1 from pg_policies a join pg_policies b
    on a.schemaname = 'public' and b.schemaname = 'public' and a.tablename = b.tablename and a.policyname < b.policyname
    and a.permissive = 'PERMISSIVE' and b.permissive = 'PERMISSIVE' and (a.cmd = b.cmd or 'ALL' in (a.cmd, b.cmd))
    and (a.roles && b.roles or 'public' = any (a.roles) or 'public' = any (b.roles)))                                 as no_overlapping_rules,
  not exists (select 1 from bare_links)                                                                              as every_link_has_an_index,
  (select count(*) = 3 from pg_constraint where contype = 'p'
    and conrelid in ('public.moderators'::regclass, 'public.tier_list_saves'::regclass, 'public.party_plan_saves'::regclass))  as the_three_have_keys,
  (select string_agg(name, ', ') from bare_links)                                                                    as links_without_one,
  (select string_agg(c.relname, ', ' order by c.relname) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p'))                      as tables_without_a_key;
