-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.undo_concern(p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); c public.concerns%rowtype; x public.concern_pictures%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into c from public.concerns where id = p_id and reporter_id = me and kind = 'quick';
  if c.id is null then raise exception 'That concern isn''t yours.' using errcode = 'P0001'; end if;
  if not public.count_write('concern_undo', me, 60, interval '1 hour') then raise exception 'Slow down a little.' using errcode = 'P0001'; end if;
  select * into x from public.concern_pictures where ref = c.ref for update;
  update public.concerns set blur_mine = false where id = p_id;
  update public.concerns set status = 'withdrawn' where id = p_id and status = 'open';
  if not found then return; end if;
  perform public.concern_log(null, 'concern_withdrawn', c.game_id, x.owner, c.message_id, c.ref, public.concern_where(c.card_id, c.message_id, c.game_id));
  if c.ref is null or not exists (select 1 from public.concerns o where o.ref = c.ref and o.status = 'open') then
    update public.inbox set read_at = now() where type = 'concern_new' and payload ->> 'key' = coalesce(c.ref, 'concern:' || c.id) and read_at is null;
    if x.state = 'blurred' then
      perform public.concern_set(c.ref, 'shown', null, c.card_id, c.message_id, 'concern_restored', 'every concern was taken back');
    end if;
  end if;
end $function$;
