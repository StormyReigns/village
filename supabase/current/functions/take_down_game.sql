-- Last changed by 20270122000000_take_a_game_down.sql
CREATE OR REPLACE FUNCTION public.take_down_game(gid text, why text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g public.games; v_why text := nullif(btrim(why), '');
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'Only ArchMods and the Admin can take a game down.' using errcode = 'P0001';
  end if;
  select * into g from public.games where id = gid for update;
  if g.id is null then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  if g.status = 'archived' then raise exception 'That game is already down.' using errcode = 'P0001'; end if;
  if char_length(v_why) not between 3 and 300 or (v_why is null and g.status <> 'draft') then
    raise exception 'Say why, in 3 to 300 characters.' using errcode = 'P0001';
  end if;
  update public.games set status = 'archived', status_before = g.status where id = gid;
  perform public.mod_note('game_taken_down', gid, null, p_ref => gid, p_subject => g.title, p_reason => v_why);
end $function$;
