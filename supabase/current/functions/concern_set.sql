-- Last changed by 20270125000000_rights_form.sql
-- Before that: 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_set(p_ref text, p_state text, by_who uuid, p_card uuid, p_message bigint, act text, say text, why text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare x public.concern_pictures%rowtype; spot text;
begin
  select * into x from public.concern_pictures where ref = p_ref for update;
  update public.concern_pictures set state = p_state, changed_at = now(), changed_by = by_who,
    -- Only staff clear a picture, and only staff take that back.
    cleared_at = case when by_who is null then cleared_at when p_state = 'shown' then now() end where ref = p_ref;
  spot := public.concern_where(p_card, p_message, x.game_id);
  perform public.concern_log(by_who, act, x.game_id, x.owner, p_message, p_ref, coalesce(say, spot), why);
  if x.owner is null or x.state = p_state then return; end if;
  begin
    insert into public.inbox (profile_id, game_id, type, payload) values (x.owner, x.game_id, case p_state when 'blurred' then 'concern_blurred' else 'concern_decided' end,
      jsonb_strip_nulls(jsonb_build_object('ref', p_ref, 'state', p_state, 'card', p_card, 'message', p_message, 'where', spot,
        'title', case p_state when 'blurred' then 'A picture you added is being looked at' when 'shown' then 'A picture you added is back' else 'A picture you added was taken out of sight' end,
        'body', case p_state
          when 'blurred' then 'Someone raised a concern about it (' || spot || '). It''s blurred while staff look. Nothing is deleted, and you don''t need to do anything.'
          when 'shown' then 'Staff looked at it (' || spot || ') and it shows again as before.'
          when 'removed' then 'Staff looked at the concern (' || spot || ') and it no longer shows. The file is kept, not deleted.'
          else 'Staff looked at the concern (' || spot || '). A placeholder icon shows instead. The file is kept, not deleted.' end)));
  exception when others then
    raise warning 'Whoever added % not told: %', p_ref, sqlerrm;
  end;
end $function$;
