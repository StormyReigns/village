-- Last changed by 20270114000000_delete_blocks.sql
-- Before that: 20261212000000_rewards.sql, 20261220100000_limits.sql
CREATE OR REPLACE FUNCTION public.inbox_draft_decided()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  ename text; bkey text; btype text; slug text; pkey text;
  gone boolean := (to_jsonb(new) ->> 'action') in ('remove', 'remove_block');
begin
  if new.status is not distinct from old.status or new.status not in ('stable', 'declined') then return new; end if;
  -- Deciding your own Draft isn't news to you.
  if new.decided_by is not distinct from new.author_id then return new; end if;
  begin
    if new.status = 'stable' and new.card_id is not null and not gone then
      select cd.block_key, cd.slug, b.page_key, b.type, rev.content ->> 'name' into bkey, slug, pkey, btype, ename
      from public.cards cd
      left join public.game_blocks b on b.game_id = cd.game_id and b.block_key = cd.block_key
      left join public.card_pointers p on p.card_id = cd.id and p.channel = 'stable'
      left join public.card_revisions rev on rev.id = p.revision_id
      where cd.id = new.card_id;
    end if;
    insert into public.inbox (profile_id, game_id, type, payload)
    values (new.author_id, new.game_id,
      case when new.status = 'stable' then 'draft_published' else 'draft_declined' end,
      jsonb_strip_nulls(jsonb_build_object(
        'draft', new.id, 'title', left(new.title, 120), 'by', new.decided_by,
        'removed', case when gone then true end,
        'fresh', case when new.status = 'stable' and not gone and old.card_id is null and new.card_id is not null then true end,
        'reason', case when new.status = 'declined' then left(trim(new.decline_reason), 300) end,
        'card', new.card_id, 'entry', left(ename, 80), 'block', bkey, 'blockType', btype, 'slug', slug, 'page', pkey)));
  exception when others then
    raise warning 'Inbox note for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
