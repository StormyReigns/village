-- Last changed by 20261220100000_limits.sql
-- Before that: 20261112000000_draft_batches.sql
CREATE OR REPLACE FUNCTION public.set_aside_row(draft uuid, note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d public.drafts; b public.draft_batches; who text;
begin
  if auth.uid() is null then raise exception 'Sign in to set a row aside.' using errcode = 'P0001'; end if;
  select * into d from public.drafts where id = draft for update;
  if d.id is null or d.batch_id is null then raise exception 'That row isn''t in a batch.' using errcode = 'P0001'; end if;
  select * into b from public.draft_batches where id = d.batch_id;
  if b.status <> 'open' then raise exception 'This batch has already been decided.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(note, ''))) < 3 then
    raise exception 'Say in a few words what''s off, so it can be fixed.' using errcode = 'P0001';
  end if;
  -- Filed as a report, which also keeps the reports' own limit (20 an hour) and one per person.
  insert into public.flags (draft_id, reason, note, reporter_id) values (d.id, 'wrong', left(trim(note), 500), auth.uid());
  update public.drafts set batch_id = null where id = d.id;
  if auth.uid() is distinct from b.author_id then
    select coalesce(nullif(pr.display_name, ''), pr.username) into who from public.profiles pr where pr.id = auth.uid();
    begin
      insert into public.inbox (profile_id, game_id, type, payload)
      values (b.author_id, b.game_id, 'batch_row_aside', jsonb_build_object('batch', b.id, 'draft', d.id,
        'title', coalesce(who, 'Someone') || ' set aside ' || d.title || ' from ' || b.title,
        'body', left(trim(note), 300), 'href', '/g/' || b.game_id || '/workshop'));
    exception when others then
      raise warning 'Inbox note for set-aside row % skipped: %', d.id, sqlerrm;
    end;
  end if;
end $function$;
