-- "Your fix is live" (docs/inbox.md, docs/rewards.md): the trigger that sends it.
-- Run after 20270118000000_my_play_links.sql. Safe to run twice, and whether or not the trigger is already there. The site works
-- before and after it.
--
-- What it does: when someone else decides an update of yours, a note goes to your inbox: "Your fix to Iron Sword is live", or that it
-- wasn't added, with the reason. The function that writes the note, inbox_draft_decided, is here already (20270114000000_delete_blocks.sql
-- has its newest words) and isn't changed. This only sets it to run.
--
-- What it doesn't do: send anything about updates decided before today, or about your own decisions. Rows sent together get the one
-- note they already had (batch_notes), so they're left out here. A note that fails is skipped and never stops a publish.
--
-- To take it back: drop trigger drafts_inbox_decided on public.drafts;

create or replace trigger drafts_inbox_decided after update of status on public.drafts
  for each row when (new.batch_id is null) execute function public.inbox_draft_decided();

-- What to read: both true. The trigger is there, once and switched on; and players still can't call its function themselves.
select
  (select count(*) = 1 and bool_and(tgenabled = 'O') from pg_trigger
    where tgrelid = 'public.drafts'::regclass and tgfoid = 'public.inbox_draft_decided()'::regprocedure) as trigger_in_place,
  not has_function_privilege('anon', 'public.inbox_draft_decided()', 'execute')
    and not has_function_privilege('authenticated', 'public.inbox_draft_decided()', 'execute') as players_cannot_call_it;
