-- Village Rewards, the first four (docs/rewards.md, from the "Village Rewards" doc). Safe to run twice.
-- Run it on its own: nothing in seed-app.sql depends on it, and it depends only on migrations already run.
--
--   1. badges and badge_awards: a general table of village badges, so later ones (Launch Crew,
--      expansion week) are one row each. Everyone can read them; only the database awards them.
--   2. Founding Builder, numbered #1 to #100: the first 100 villagers whose change reached an app,
--      in the order they reached it. Villagers who are Builders already are numbered here, by their
--      first change in the app, without news. The Founder isn't counted: he has his own mark.
--   3. Market Day thanks: each Monday at 04:00 UTC (Sunday evening in the Americas), the builders whose
--      changes reached each app that week are kept in market_day_builders (the front page shows them),
--      and posted to the game's Discord if its moderators tick "Market Day thanks" (on by default,
--      for channels already connected too). The last finished week is filled in below, without a post.
--   4. creator_notes: which featured creators a moderator has sent a thank-you note to (the credits
--      page, /g/<game>/credits), so nobody sends two. Moderators only.
--   5. Inbox: "Your fix is live" news now says whether the entry was new ('fresh'), and a badge
--      brings news of its own ('badge_new').
--   6. A Page called "Credits" gets the key credits-page, so it can't hide the credits page.
--
-- Every trigger here gives up quietly: a badge or a note that fails never blocks a publish.
-- To stop the weekly thanks: select cron.unschedule('village-market-day');

-- 1. Badges ---------------------------------------------------------------------------------------
create table if not exists public.badges (
  key        text primary key check (key ~ '^[a-z0-9-]{2,48}$'),
  name       text not null check (char_length(name) between 2 and 40),
  note       text not null check (char_length(note) <= 200),          -- what it's for, in a line
  game_id    text references public.games (id) on delete cascade,     -- null: village-wide
  numbered   boolean not null default false,                          -- awards carry #1, #2...
  max_awards int check (max_awards > 0),                              -- null: no cap
  starts_at  timestamptz,                                             -- an event's window, or null
  ends_at    timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.badge_awards (
  badge_key  text not null references public.badges (key) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  number     int check (number > 0),
  draft_id   uuid references public.drafts (id) on delete set null,   -- what earned it, when a Draft did
  awarded_at timestamptz not null default now(),
  primary key (badge_key, profile_id),
  unique (badge_key, number)
);
create index if not exists badge_awards_profile_idx on public.badge_awards (profile_id);

alter table public.badges       enable row level security;
alter table public.badge_awards enable row level security;
drop policy if exists "badges are public" on public.badges;
create policy "badges are public" on public.badges for select using (true);
drop policy if exists "badge awards are public" on public.badge_awards;
create policy "badge awards are public" on public.badge_awards for select using (true);
revoke insert, update, delete on public.badges, public.badge_awards from anon, authenticated;

insert into public.badges (key, name, note, numbered, max_awards)
values ('founding-builder', 'Founding Builder', 'One of the first 100 villagers whose work reached a game''s app.', true, 100)
on conflict (key) do nothing;

-- Gives a badge, once per villager. Numbered badges take the next number; a cap or an event's window
-- turns it away (returns null). quiet = no inbox news (used to fill in past awards). at = when it was
-- earned. Badges are taken one at a time, so two at once can't share a number or pass the cap.
create or replace function public.award_badge(badge text, who uuid, why uuid default null, quiet boolean default false, at timestamptz default now())
returns int
language plpgsql security definer set search_path = public as $$
declare
  b   public.badges;
  num int;
  n   int;
begin
  if who is null or exists (select 1 from public.badge_awards where badge_key = badge and profile_id = who) then return null; end if;
  select * into b from public.badges where key = badge for update;
  if b.key is null then return null; end if;
  if (b.starts_at is not null and at < b.starts_at) or (b.ends_at is not null and at >= b.ends_at) then return null; end if;
  -- Checked again under the lock: someone else may have just taken it.
  if exists (select 1 from public.badge_awards where badge_key = badge and profile_id = who) then return null; end if;
  select count(*), coalesce(max(number), 0) + 1 into n, num from public.badge_awards where badge_key = badge;
  if b.max_awards is not null and n >= b.max_awards then return null; end if;
  if not b.numbered then num := null; end if;
  insert into public.badge_awards (badge_key, profile_id, number, draft_id, awarded_at) values (badge, who, num, why, at);
  if not quiet then
    insert into public.inbox (profile_id, game_id, type, payload)
    values (who, b.game_id, 'badge_new', jsonb_strip_nulls(jsonb_build_object(
      'badge', badge, 'name', b.name, 'number', num, 'of', b.max_awards)));
  end if;
  return coalesce(num, 0);
end $$;
revoke execute on function public.award_badge(text, uuid, uuid, boolean, timestamptz) from public, anon, authenticated;

-- 2. Founding Builder: a villager's first change reaching an app (batch rows included) ---------------
create or replace function public.founding_builder_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if not exists (select 1 from public.badge_awards where badge_key = 'founding-builder' and profile_id = new.author_id)
       and not exists (select 1 from public.profiles where id = new.author_id and is_founder)
       and (select count(*) from public.badge_awards where badge_key = 'founding-builder')
           < coalesce((select max_awards from public.badges where key = 'founding-builder'), 0) then
      perform public.award_badge('founding-builder', new.author_id, new.id);
    end if;
  exception when others then
    null;
  end;
  return new;
end $$;
revoke execute on function public.founding_builder_check() from public, anon, authenticated;

drop trigger if exists drafts_founding_builder on public.drafts;
create trigger drafts_founding_builder after update of status on public.drafts
  for each row when (new.status = 'stable' and old.status is distinct from 'stable')
  execute function public.founding_builder_check();

-- Builders from before today, numbered by their first change in the app. No news: it isn't new to them.
do $$
declare p record;
begin
  for p in
    select d.author_id,
           min(coalesce(d.decided_at, d.created_at)) as first_at,
           (array_agg(d.id order by coalesce(d.decided_at, d.created_at), d.id))[1] as first_draft
    from public.drafts d join public.profiles pr on pr.id = d.author_id
    where d.status = 'stable' and not pr.is_founder
      and not exists (select 1 from public.badge_awards a where a.badge_key = 'founding-builder' and a.profile_id = d.author_id)
    group by d.author_id
    order by 2, 1
    limit 100
  loop
    perform public.award_badge('founding-builder', p.author_id, p.first_draft, true, p.first_at);
  end loop;
end $$;

-- 3. Market Day thanks -----------------------------------------------------------------------------
-- One row per builder per game per Market Day: how many of their changes reached the app that week.
create table if not exists public.market_day_builders (
  game_id    text not null references public.games (id) on delete cascade,
  market_day date not null,                 -- the Sunday that ends the week
  profile_id uuid not null references public.profiles (id) on delete cascade,
  changes    int  not null check (changes > 0),
  place      int  not null check (place > 0),   -- 1 = the most changes that week
  primary key (game_id, market_day, profile_id)
);
create index if not exists market_day_builders_day_idx on public.market_day_builders (market_day desc);

alter table public.market_day_builders enable row level security;
drop policy if exists "market day thanks are public" on public.market_day_builders;
create policy "market day thanks are public" on public.market_day_builders for select using (true);
revoke insert, update, delete on public.market_day_builders from anon, authenticated;

-- Posts one game's thanks to its Discord channel, if it's connected and "Market Day thanks" is ticked.
-- Discord's answer is read by discord_flush, like any other post. Returns 1 when it posted.
create or replace function public.market_day_post(g text, mday date) returns int
language plpgsql security definer set search_path = public as $$
declare
  h     record;
  title text;
  home  text;
  lines text[];
  total int;
  body  jsonb;
  rid   bigint;
begin
  if to_regproc('net.http_post') is null then return 0; end if;
  select k.* into h from public.discord_hooks k where k.game_id = g and k.status = 'ok' and 'spotlight' = any(k.kinds);
  if h.game_id is null then return 0; end if;
  select gm.title into title from public.games gm where gm.id = g;
  home := public.village_url() || '/g/' || g;
  select array_agg(x.line order by x.place), count(*)::int into lines, total
  from (select m.place,
               '• [' || public.discord_safe(coalesce(nullif(p.display_name, ''), p.username), 40) || '](' ||
               public.village_url() || '/u/' || p.username || ') · ' ||
               m.changes || case when m.changes = 1 then ' change' else ' changes' end as line
        from public.market_day_builders m join public.profiles p on p.id = m.profile_id
        where m.game_id = g and m.market_day = mday) x;
  if coalesce(total, 0) = 0 then return 0; end if;
  body := jsonb_build_object(
    'username', 'Village',
    'avatar_url', public.village_url() || '/village/logo.png',
    'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb),
    'embeds', jsonb_build_array(jsonb_build_object(
      'title', left('Market Day thanks · ' || title, 256),
      'url', home || '/credits',
      'description', 'These players built the ' || public.discord_safe(title, 100) || ' app this week:' || E'\n' ||
                     array_to_string(lines[1:10], E'\n') ||
                     case when total > 10 then E'\nand ' || (total - 10) || ' more' else '' end ||
                     E'\n\n[See what''s new](' || home || ')',
      'color', 16762173,
      'footer', jsonb_build_object('text', 'Built by players · Village'))));
  execute 'select net.http_post(url := $1, body := $2, headers := $3)' into rid
    using h.url, body, '{"Content-Type": "application/json"}'::jsonb;
  insert into public.discord_sends (request_id, game_id) values (rid, g) on conflict do nothing;
  return 1;
exception when others then
  raise warning 'Market Day thanks not posted for %: %', g, sqlerrm;
  return 0;
end $$;
revoke execute on function public.market_day_post(text, date) from public, anon, authenticated;

-- Keeps a week's thanks for every game that had changes reach its app, and posts them. The week runs
-- from Monday 04:00 UTC to the next; its Market Day is the Sunday in between. A week already kept is
-- left alone, so running it twice posts once. post = false keeps without posting.
create or replace function public.market_day_thanks(at timestamptz default now(), post boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare
  fin    timestamptz := (date_trunc('week', at at time zone 'UTC') + interval '4 hours') at time zone 'UTC';
  start  timestamptz;
  mday   date;
  g      record;
  posted int := 0;
begin
  if at < fin then fin := fin - interval '7 days'; end if;
  start := fin - interval '7 days';
  mday := (fin at time zone 'UTC')::date - 1;
  for g in
    select distinct d.game_id from public.drafts d
    where d.status = 'stable' and coalesce(d.decided_at, d.created_at) >= start and coalesce(d.decided_at, d.created_at) < fin
      and not exists (select 1 from public.market_day_builders m where m.game_id = d.game_id and m.market_day = mday)
  loop
    insert into public.market_day_builders (game_id, market_day, profile_id, changes, place)
    select g.game_id, mday, x.author_id, x.changes, row_number() over (order by x.changes desc, x.first_at)
    from (select d.author_id, count(*)::int as changes, min(coalesce(d.decided_at, d.created_at)) as first_at
          from public.drafts d
          where d.game_id = g.game_id and d.status = 'stable'
            and coalesce(d.decided_at, d.created_at) >= start and coalesce(d.decided_at, d.created_at) < fin
          group by d.author_id) x
    on conflict do nothing;
    if post then posted := posted + public.market_day_post(g.game_id, mday); end if;
  end loop;
  return posted;
end $$;
revoke execute on function public.market_day_thanks(timestamptz, boolean) from public, anon, authenticated;

-- The last finished week, kept now so the front page has thanks to show. No post.
select public.market_day_thanks(now(), false);

-- The timer: Mondays at 04:00 UTC.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('village-market-day', '0 4 * * 1', 'select public.market_day_thanks()') $c$;
  end if;
end $$;

-- 4. Discord: "Market Day thanks" as a kind of post -------------------------------------------------
-- On for new channels, and (only the first time this runs) for channels already connected, so a
-- moderator who unticks it later keeps it off.
do $$
begin
  if coalesce((select column_default from information_schema.columns
               where table_schema = 'public' and table_name = 'discord_hooks' and column_name = 'kinds'), '') not like '%spotlight%' then
    update public.discord_hooks set kinds = kinds || '{spotlight}'::text[] where not ('spotlight' = any(kinds));
    alter table public.discord_hooks alter column kinds set default '{published,spotlight}';
  end if;
end $$;

create or replace function public.set_discord_kinds(g text, k text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_moderator(g) then
    raise exception 'Only this game''s moderators can change Discord posts.' using errcode = 'P0001';
  end if;
  if not (coalesce(k, '{}') <@ array['published', 'spotlight']) then
    raise exception 'Unknown kind of post.' using errcode = 'P0001';
  end if;
  update public.discord_hooks set kinds = coalesce(k, '{}'), updated_at = now() where game_id = g;
  if not found then raise exception 'Connect a Discord channel first.' using errcode = 'P0001'; end if;
  -- Lines of a kind no longer posted won't go out.
  delete from public.discord_outbox o where o.game_id = g and o.sent_at is null and o.kind <> 'test' and not (o.kind = any(coalesce(k, '{}')));
end $$;

-- 5. Thank-you notes to featured creators -----------------------------------------------------------
-- A creator is their YouTube channel's address, as YouTube gives it. Moderators of the game only.
create table if not exists public.creator_notes (
  game_id  text not null references public.games (id) on delete cascade,
  channel  text not null check (channel ~ '^https://(www\.|m\.)?youtube\.com/' and char_length(channel) <= 200),
  noted_by uuid references public.profiles (id) on delete set null default auth.uid(),
  noted_at timestamptz not null default now(),
  primary key (game_id, channel)
);
alter table public.creator_notes enable row level security;
drop policy if exists "moderators see creator notes" on public.creator_notes;
create policy "moderators see creator notes" on public.creator_notes for select using (public.is_moderator(game_id));
drop policy if exists "moderators mark creator notes" on public.creator_notes;
create policy "moderators mark creator notes" on public.creator_notes for insert
  with check (public.is_moderator(game_id) and noted_by = auth.uid() and noted_at > now() - interval '1 minute');
drop policy if exists "moderators unmark creator notes" on public.creator_notes;
create policy "moderators unmark creator notes" on public.creator_notes for delete using (public.is_moderator(game_id));
revoke update on public.creator_notes from anon, authenticated;

-- 6. "Your fix is live": whether the entry was new ------------------------------------------------
-- The same as 20261124000000, plus 'fresh' when the Draft made a new entry.
create or replace function public.inbox_draft_decided() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ename text; bkey text; btype text; slug text; pkey text;
  gone boolean := (to_jsonb(new) ->> 'action') = 'remove';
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
    null;
  end;
  return new;
end $$;
revoke execute on function public.inbox_draft_decided() from public, anon, authenticated;

-- 7. The credits page lives at /g/<game>/credits, so a Page called "Credits" gets the key credits-page --
-- (like Workshop, Plans and Tiers in ship_structure; RESERVED_PAGE_KEYS in src/lib/block-types.ts).
-- The same as 20261122000000 otherwise. Page keys are the only ones made with the 'new-page' fallback.
create or replace function public.key_from(name text, fallback text) returns text
language sql immutable set search_path = public as $$
  select case when length(k) < 2 then fallback
              when fallback = 'new-page' and k = 'credits' then 'credits-page'
              else k end
  from (select left(trim(both '-' from regexp_replace(lower(coalesce(name, '')), '[^a-z0-9]+', '-', 'g')), 40) as k) s
$$;

-- What to read: the badge and its holders, the weekly thanks kept, and the timer.
select
  (select count(*) from public.badge_awards where badge_key = 'founding-builder') as founding_builders_numbered,
  (select count(*) from pg_trigger where tgname = 'drafts_founding_builder') as founding_trigger_in_place,
  (select max(market_day) from public.market_day_builders) as last_market_day_kept,
  (select count(*) from public.market_day_builders) as builders_thanked,
  (select count(*) from public.discord_hooks where 'spotlight' = any(kinds)) as discord_channels_with_thanks,
  (select count(*) from pg_extension where extname = 'pg_cron') as timer_available;
