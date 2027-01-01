-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.rename_unique_tier_list(l uuid, t text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare name text := btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g'));
begin
  if char_length(name) not between 1 and 40 then raise exception 'Give it a title of up to 40 characters.' using errcode = 'P0001'; end if;
  update public.tier_lists set title = name, updated_at = now() where id = l and profile_id = auth.uid() and kind = 'unique';
  if not found then raise exception 'That list isn''t yours.' using errcode = 'P0001'; end if;
end $function$;
