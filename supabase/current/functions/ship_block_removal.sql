-- Last changed by 20270114000000_delete_blocks.sql
CREATE OR REPLACE FUNCTION public.ship_block_removal(d drafts)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b     public.game_blocks;
  used  text;
  batch uuid;
begin
  select * into b from public.game_blocks where game_id = d.game_id and block_key = d.block_key for update;
  if b.block_key is null or b.page_key is null then raise exception 'That Block isn''t in the app any more.'; end if;

  select coalesce(o.title, o.block_key) into used from public.game_blocks o
  where o.game_id = d.game_id and o.block_key <> d.block_key and o.page_key is not null
    and (o.tier_setup ->> 'ranks' = d.block_key or o.plan_setup ->> 'roster' = d.block_key or o.plan_setup ->> 'classes' = d.block_key
         or coalesce(o.plan_setup -> 'slots', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('from', d.block_key)))
  order by o.position limit 1;
  if used is not null then raise exception '% uses this Block, so it can''t be deleted. Delete % first.', used, used; end if;

  -- What still waits on it has nothing left to change. A suggested new Block's key is only a suggestion, so those stay.
  update public.drafts
  set status = 'declined', decided_by = auth.uid(), decided_at = now(), decline_reason = 'The Block was deleted from the app.'
  where game_id = d.game_id and block_key = d.block_key and id <> d.id and batch_id is null
    and action in ('edit', 'remove', 'setup', 'remove_block') and status in ('checking', 'open', 'approved', 'preview');
  for batch in select id from public.draft_batches where game_id = d.game_id and block_key = d.block_key and status = 'open' loop
    perform public.decline_batch(batch, 'The Block was deleted from the app.');
  end loop;

  update public.game_blocks set page_key = null where game_id = d.game_id and block_key = d.block_key;

  -- Where it was is written here, from the Block itself, never from what the player sent.
  update public.drafts
  set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null,
      content = content || jsonb_build_object('name', coalesce(b.title, b.block_key), 'was', jsonb_build_object('page', b.page_key))
  where id = d.id;

end $function$;
