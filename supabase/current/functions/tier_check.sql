-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.tier_check(g text, b text, pieces jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare setup jsonb; bad int;
begin
  select tier_setup into setup from public.game_blocks where game_id = g and block_key = b and type = 'tierlist';
  if setup is null then raise exception 'That tier list isn''t in the app.' using errcode = 'P0001'; end if;
  if jsonb_typeof(pieces) is distinct from 'array' then raise exception 'That isn''t a list.' using errcode = 'P0001'; end if;
  if jsonb_array_length(pieces) > 500 then raise exception 'That list is too long.' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(pieces) p
             where coalesce(p->>'card', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'Something in that list isn''t in this tier list.' using errcode = 'P0001';
  end if;
  select count(*) into bad
  from jsonb_array_elements(pieces) p
  left join public.cards c on c.id = (p->>'card')::uuid and c.game_id = g and c.block_key = setup->>'ranks'
  where c.id is null
     or not exists (select 1 from jsonb_array_elements(setup->'tiers') t where t->>'key' = p->>'tier')
     or char_length(coalesce(p->>'reason', '')) > 140;
  if bad > 0 then raise exception 'Something in that list isn''t in this tier list.' using errcode = 'P0001'; end if;
  if (select count(distinct p->>'card') from jsonb_array_elements(pieces) p) <> jsonb_array_length(pieces) then
    raise exception 'A piece is in that list twice.' using errcode = 'P0001';
  end if;
  return setup;
end $function$;
