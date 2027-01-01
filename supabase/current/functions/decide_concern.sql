-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.decide_concern(p_id bigint, p_decision text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); c public.concerns%rowtype; x public.concern_pictures%rowtype; note text := nullif(btrim(coalesce(p_note, '')), ''); want text; n int;
begin
  if me is null or not public.is_staff() then raise exception 'Only a mod can decide this.' using errcode = 'P0001'; end if;
  select * into c from public.concerns where id = p_id;
  if c.ref is not null then select * into x from public.concern_pictures where ref = c.ref for update; end if;
  -- The same words for "not there" and "not yours", so nothing is learned.
  if c.id is null or not public.may_decide_concern(c.game_id, x.owner) then raise exception 'That concern isn''t yours to decide.' using errcode = 'P0001'; end if;
  if char_length(note) > 300 then raise exception '300 characters at most.' using errcode = 'P0001'; end if;
  if p_decision is null or p_decision not in ('restore', 'remove', 'swap', 'close') or (p_decision = 'close') <> (c.ref is null) then
    raise exception '%', case when c.ref is null then 'There is no picture here: close it instead.' else 'Restore it, remove it or swap it.' end using errcode = 'P0001';
  end if;
  if not public.count_write('concern_staff', me, 300, interval '1 hour') then raise exception 'Slow down a little: 300 an hour at most.' using errcode = 'P0001'; end if;
  update public.concerns o set status = 'closed', decision = p_decision, decided_by = me, decided_at = now(), decision_note = note
  where o.status = 'open' and (o.id = c.id or o.ref = c.ref);
  get diagnostics n = row_count;
  if c.ref is null then
    if n = 0 then raise exception 'Someone already closed this one.' using errcode = 'P0001'; end if;
    perform public.concern_log(me, 'concern_closed', c.game_id, null, null, null, coalesce(left(c.place, 200), public.concern_where(c.card_id, c.message_id, c.game_id)), note);
  else
    want := case p_decision when 'restore' then 'shown' when 'remove' then 'removed' else 'swapped' end;
    if n = 0 and x.state = want then raise exception 'Someone already decided this one.' using errcode = 'P0001'; end if;
    perform public.concern_set(c.ref, want, me, c.card_id, c.message_id, case p_decision when 'restore' then 'concern_restored' when 'remove' then 'concern_removed' else 'concern_swapped' end, null, note);
  end if;
  update public.inbox set read_at = now() where type = 'concern_new' and payload ->> 'key' = coalesce(c.ref, 'concern:' || c.id) and read_at is null;
end $function$;
