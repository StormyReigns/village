-- Last changed by 20261111000000_discord_posts.sql
CREATE OR REPLACE FUNCTION public.discord_queue_published()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b    record;
  slug text;
  who  text;
  href text;
  line text;
begin
  if new.status <> 'stable' or old.status = 'stable' or new.card_id is null then return new; end if;
  if not exists (select 1 from public.discord_hooks h where h.game_id = new.game_id and h.status = 'ok' and 'published' = any(h.kinds)) then
    return new;
  end if;
  select gb.page_key, gb.type, p.title as page_title into b
  from public.game_blocks gb left join public.app_pages p on p.game_id = gb.game_id and p.page_key = gb.page_key
  where gb.game_id = new.game_id and gb.block_key = new.block_key;
  select c.slug into slug from public.cards c where c.id = new.card_id;
  select coalesce(nullif(pr.display_name, ''), pr.username) into who from public.profiles pr where pr.id = new.author_id;

  -- The same addresses the app uses (answerHref in src/lib/questions.ts).
  href := public.village_url() || '/g/' || new.game_id;
  if b.page_key is not null then
    href := href || '/' || b.page_key ||
      case when b.type in ('guide', 'timeline') then '#' || new.block_key || '-' || slug
           else '?e=' || new.block_key || '.' || slug end;
  end if;

  if new.content ->> 'spoiler' = 'true' then
    line := '[A spoiler](' || href || ')';
  else
    line := '[' || public.discord_safe(coalesce(nullif(new.content ->> 'name', ''), new.title)) || '](' || href || ')';
  end if;
  if b.page_title is not null then line := line || ' · ' || public.discord_safe(b.page_title, 40); end if;
  line := line || case when old.card_id is null then ' (new)' else ' (updated)' end;
  line := '• ' || line || ' · found by ' || public.discord_safe(coalesce(who, 'a villager'), 40);

  insert into public.discord_outbox (game_id, kind, line, ref_id)
  values (new.game_id, 'published', line, new.id)
  on conflict do nothing;
  return new;
-- This runs inside publishing: whatever goes wrong here, the Draft still ships.
exception when others then
  raise warning 'Discord line not queued for Draft %: %', new.id, sqlerrm;
  return new;
end $function$;
