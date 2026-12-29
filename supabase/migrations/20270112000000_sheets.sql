-- Sheets (Build 59, 2026-12-29; docs/blocks/planner.md, "Sheets"): a player picks entries of one Block, the columns fill
-- themselves from the entries, and they add columns of their own (names and chips they tap).
-- Run after 20270109000000_youtube_details.sql, BEFORE the site that goes with it is pushed. Safe to run twice.
-- Running it changes nothing anyone sees, and no party plan. 20270112100000_pokopia_planner.sql gives Pokopia its Planner
-- Page, and runs after the site is live.
--
-- What it changes:
-- 1. player_sheets: the sheets. Only the owner can read the table, shared or not. Nobody writes to it directly; the owner may
--    delete their own. A sheet keeps which entries are in it, never what they say, so a fixed entry shows its fix.
-- 2. save_sheet: makes or saves your own sheet. Everything is checked and rebuilt. 50 sheets a game, 500 rows, 12 columns of
--    your own with 40 chips each, 600 saves an hour. A save from a device with an old copy is stopped, never written over the
--    newer one.
-- 3. share_sheet: turns your own link on or off. 60 an hour. Someone who's muted can't share; saving stays open.
-- 4. shared_sheet: what anyone with a link sees, signed out too: the rows, the columns and the maker's name. It answers nothing
--    for a private sheet, one a moderator took down, or one whose maker is muted there right now.
-- 5. Reports. Unlike a shared map, a shared sheet shows a player's own words (its title, columns and chips), since without them
--    it says nothing. So it can be reported like a message, and a moderator can take its link down. The owner keeps the sheet.
--
-- 5 changes a few lines inside flag_game, handle_report, report_notify, report_place, staff_reports and log_mod_action as they
-- are in the database now, and two rules on flags. If an older migration that makes one of those is ever run again, run this
-- after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.stop_if_muted(text)') is null or to_regprocedure('public.count_write(text, uuid, int, interval)') is null
     or to_regprocedure('public.report_place(public.flags)') is null or to_regprocedure('public.shared_map(uuid)') is null then
    raise exception 'Run the migrations before this one first (up to 20270109000000).';
  end if;
end $$;

-- 1. The sheets -------------------------------------------------------------------------------------------------------
-- sheet: {
--   "rows":    [{ "card": "<entry's id>", "set": { "<own column's key>": ["<chip's key>", ...] } }],   in the player's order
--   "own":     [{ "key": "a1", "name": "Which farm", "chips": [{ "key": "b2", "name": "North farm" }] }],
--   "columns": ["own:a1", "field:Favorites", "stat:hp", ...],   the ones that show, in order; missing: the site's pick
--   "group":   "own:a1",   "sort": { "by": "name" or a column, "down": true } }   group and sort only when set
create table if not exists public.player_sheets (
  id         uuid primary key,                              -- made by the player's device, so a save sent twice makes one sheet
  profile_id uuid not null references public.profiles (id) on delete cascade,
  game_id    text not null,
  block_key  text not null,                                 -- the Block its rows come from
  title      text not null check (char_length(title) between 1 and 60),
  sheet      jsonb not null,
  version    int not null default 1,                        -- goes up by one with every save
  shared     boolean not null default false,
  hidden_at  timestamptz,                                   -- a moderator took its link down
  hidden_by  uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (game_id, block_key) references public.game_blocks (game_id, block_key) on delete cascade
);
create index if not exists player_sheets_owner_idx on public.player_sheets (profile_id, game_id);
create index if not exists player_sheets_block_fk_idx on public.player_sheets (game_id, block_key);
create index if not exists player_sheets_hidden_by_fk_idx on public.player_sheets (hidden_by);

alter table public.player_sheets enable row level security;
revoke all on public.player_sheets from public, anon, authenticated;
-- Everything but who took it down.
grant select (id, profile_id, game_id, block_key, title, sheet, version, shared, hidden_at, created_at, updated_at) on public.player_sheets to authenticated;
grant delete on public.player_sheets to authenticated;
drop policy if exists "read own sheets" on public.player_sheets;
create policy "read own sheets" on public.player_sheets for select to authenticated using (profile_id = (select auth.uid()));
drop policy if exists "delete own sheets" on public.player_sheets;
create policy "delete own sheets" on public.player_sheets for delete to authenticated using (profile_id = (select auth.uid()));

-- Only the functions below write here, but if that ever changes, the date can't be made up (20261111130000).
drop trigger if exists a0_created_at_now on public.player_sheets;
create trigger a0_created_at_now before insert or update on public.player_sheets
  for each row execute function public.created_at_now();

-- 2. Saving: the whole sheet at once. Returns its new version. --------------------------------------------------------
-- p: { "title", "rows", "own", "columns", "group", "sort" } as above. p_version: the version this device last saw, or null for a
-- new sheet. A sheet stays on its own game and Block, whatever g and b say later.
create or replace function public.save_sheet(p_id uuid, g text, b text, p jsonb, p_version int default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  me     uuid := auth.uid();
  had    public.player_sheets%rowtype;
  c      jsonb;
  h      jsonb;
  words  text;
  name   text;
  seen   text[] := '{}';
  chips  text[];
  chip   jsonb;
  own    jsonb := '[]'::jsonb;
  shown  jsonb;
  lines  jsonb;
  built  jsonb;
  bys    text[];
  made   int;
begin
  if me is null then raise exception 'Sign in to save your sheet.' using errcode = 'P0001'; end if;
  if p_id is null or jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'rows') is distinct from 'array'
     or jsonb_typeof(coalesce(p -> 'own', '[]'::jsonb)) <> 'array' or octet_length(p::text) > 300000 then
    raise exception 'That isn''t a sheet.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p -> 'rows') > 500 then raise exception 'Your sheet is full: 500 rows at most.' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(p -> 'own', '[]'::jsonb)) > 12 then
    raise exception 'A sheet has 12 columns of your own at most.' using errcode = 'P0001';
  end if;
  -- Counted before the sheet is looked at, so checking it can't be made to run without end.
  if not public.count_write('sheet', me, 600, interval '1 hour') then
    raise exception 'Slow down a little: your sheet will save in a while.' using errcode = 'P0001';
  end if;

  -- One player's saves wait for each other, so two at once can't both make the last sheet allowed, or both be the newest.
  perform pg_advisory_xact_lock(hashtextextended('sheet:' || me::text, 0));
  select * into had from public.player_sheets s where s.id = p_id;
  if had.id is not null and had.profile_id <> me then raise exception 'That sheet isn''t yours.' using errcode = 'P0001'; end if;
  if had.id is not null then
    g := had.game_id; b := had.block_key;
    if p_version is distinct from had.version then
      raise exception 'This sheet was changed on another device.' using errcode = 'P0001';
    end if;
  elsif p_version is not null then
    raise exception 'That sheet isn''t there any more.' using errcode = 'P0001';
  elsif (select count(*) from public.player_sheets s where s.profile_id = me and s.game_id = g) >= 50 then
    raise exception '50 sheets a game at most: delete one first.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.game_blocks x join public.games y on y.id = x.game_id
                 where x.game_id = g and x.block_key = b and x.type not in ('planner', 'tierlist') and y.status <> 'archived') then
    raise exception 'That Block isn''t in this game.' using errcode = 'P0001';
  end if;

  words := btrim(regexp_replace(coalesce(p ->> 'title', ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
  if words = '' then words := 'My sheet'; end if;
  if char_length(words) > 60 then raise exception 'A sheet''s name is 60 characters at most.' using errcode = 'P0001'; end if;

  -- The player's own columns and their chips: a key and a name each, nothing else.
  for c in select x from jsonb_array_elements(coalesce(p -> 'own', '[]'::jsonb)) with ordinality t(x, o) order by o loop
    name := case when jsonb_typeof(c -> 'name') = 'string' then btrim(regexp_replace(c ->> 'name', '[[:space:][:cntrl:]]+', ' ', 'g')) end;
    if coalesce(c ->> 'key', '') !~ '^[a-z0-9]{1,12}$' or c ->> 'key' = any (seen) or char_length(coalesce(name, '')) not between 1 and 40 then
      raise exception 'Each of your columns needs a name of 40 characters or fewer.' using errcode = 'P0001';
    end if;
    seen := seen || (c ->> 'key');
    if jsonb_typeof(coalesce(c -> 'chips', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(c -> 'chips', '[]'::jsonb)) > 40 then
      raise exception 'A column has 40 chips at most.' using errcode = 'P0001';
    end if;
    chips := '{}'; chip := '[]'::jsonb;
    c := c || jsonb_build_object('name', name);
    for h in select x from jsonb_array_elements(coalesce(c -> 'chips', '[]'::jsonb)) with ordinality t(x, o) order by o loop
      name := case when jsonb_typeof(h -> 'name') = 'string' then btrim(regexp_replace(h ->> 'name', '[[:space:][:cntrl:]]+', ' ', 'g')) end;
      if coalesce(h ->> 'key', '') !~ '^[a-z0-9]{1,12}$' or h ->> 'key' = any (chips) or char_length(coalesce(name, '')) not between 1 and 30 then
        raise exception 'Each chip needs a name of 30 characters or fewer.' using errcode = 'P0001';
      end if;
      chips := chips || (h ->> 'key');
      chip := chip || jsonb_build_array(jsonb_build_object('key', h ->> 'key', 'name', name));
    end loop;
    own := own || jsonb_build_array(jsonb_build_object('key', c ->> 'key', 'name', c ->> 'name', 'chips', chip));
  end loop;

  -- The rows: every one an entry's id before anything reads it as one, each entry once.
  if exists (select 1 from jsonb_array_elements(p -> 'rows') r
             where coalesce(r ->> 'card', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'One of those rows isn''t in this game.' using errcode = 'P0001';
  end if;
  if (select count(distinct lower(r ->> 'card')) from jsonb_array_elements(p -> 'rows') r) <> jsonb_array_length(p -> 'rows') then
    raise exception 'Something is in that sheet twice.' using errcode = 'P0001';
  end if;
  -- Rebuilt in the player's order. A chip or column that was deleted leaves its ticks behind, and an entry that isn't in this
  -- game (any more) leaves its row: neither ever stops a player from saving.
  with r as (
    select x, o from jsonb_array_elements(p -> 'rows') with ordinality t(x, o)
  ), known as (
    select k ->> 'key' as col, n ->> 'key' as chip, i from jsonb_array_elements(own) k, jsonb_array_elements(k -> 'chips') with ordinality t(n, i)
  ), ticks as (
    select distinct r.o, e.key as col, v.chip from r
    cross join lateral jsonb_each(case when jsonb_typeof(r.x -> 'set') = 'object' then r.x -> 'set' else '{}'::jsonb end) e
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) v(chip)
  ), cells as (
    select t.o, t.col, jsonb_agg(t.chip order by k.i) as on_it from ticks t join known k on k.col = t.col and k.chip = t.chip group by t.o, t.col
  ), sets as (
    select o, jsonb_object_agg(col, on_it) as s from cells group by o
  )
  select coalesce(jsonb_agg(jsonb_build_object('card', a.id) || case when sets.s is null then '{}'::jsonb else jsonb_build_object('set', sets.s) end order by r.o), '[]'::jsonb)
  into lines
  from r join public.cards a on a.id = (r.x ->> 'card')::uuid and a.game_id = g left join sets on sets.o = r.o;

  -- Which columns show: the player's own, and the Block's by their keys. The site shows only ones the Block still has.
  bys := array(select 'own:' || (k ->> 'key') from jsonb_array_elements(own) k);
  if jsonb_typeof(p -> 'columns') = 'array' then
    if jsonb_array_length(p -> 'columns') > 120 then raise exception 'That''s too many columns.' using errcode = 'P0001'; end if;
    select coalesce(jsonb_agg(v.x order by v.i), '[]'::jsonb) into shown
    from (select x, min(i) as i from jsonb_array_elements_text(p -> 'columns') with ordinality t(x, i)
          where x = any (bys) or x ~ '^(field|stat):[^[:cntrl:]]{1,160}$' group by x) v;
  end if;
  built := jsonb_build_object('rows', lines, 'own', own) || case when shown is null then '{}'::jsonb else jsonb_build_object('columns', shown) end;
  if p ->> 'group' = any (bys) or p ->> 'group' ~ '^(field|stat):[^[:cntrl:]]{1,160}$' then
    built := built || jsonb_build_object('group', p ->> 'group');
  end if;
  if p #>> '{sort,by}' = any (bys || 'name'::text) or p #>> '{sort,by}' ~ '^(field|stat):[^[:cntrl:]]{1,160}$' then
    built := built || jsonb_build_object('sort', jsonb_build_object('by', p #>> '{sort,by}', 'down', (p #> '{sort,down}') is not distinct from 'true'::jsonb));
  end if;

  -- Saving keeps the sheet shared or private, as it was: a link shows the newest.
  if had.id is null then
    insert into public.player_sheets (id, profile_id, game_id, block_key, title, sheet) values (p_id, me, g, b, words, built) returning version into made;
  else
    update public.player_sheets s set title = words, sheet = built, version = s.version + 1, updated_at = now() where s.id = p_id returning s.version into made;
  end if;
  return made;
end $$;
revoke all on function public.save_sheet(uuid, text, text, jsonb, int) from public, anon;
grant execute on function public.save_sheet(uuid, text, text, jsonb, int) to authenticated;

-- 3. Sharing your own, or stopping ------------------------------------------------------------------------------------
create or replace function public.share_sheet(p_id uuid, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s public.player_sheets%rowtype;
begin
  if me is null then raise exception 'Sign in to share your sheet.' using errcode = 'P0001'; end if;
  select * into s from public.player_sheets x where x.id = p_id and x.profile_id = me for update;
  if s.id is null then raise exception 'Save your sheet first.' using errcode = 'P0001'; end if;
  if coalesce(on_off, false) then
    if s.hidden_at is not null then raise exception 'A moderator took this sheet''s link down, so it can''t be shared.' using errcode = 'P0001'; end if;
    perform public.stop_if_muted(s.game_id);
    -- Only turning it on is counted, so nobody is ever kept from making theirs private.
    if not public.count_write('sheet_share', me, 60, interval '1 hour') then
      raise exception 'Slow down a little: try sharing again in a while.' using errcode = 'P0001';
    end if;
  end if;
  update public.player_sheets x set shared = coalesce(on_off, false) where x.id = p_id;
end $$;
revoke all on function public.share_sheet(uuid, boolean) from public, anon;
grant execute on function public.share_sheet(uuid, boolean) to authenticated;

-- 4. Someone else's shared sheet, by its link. Nothing at all for one that can't be seen, so a link never tells why. --
create or replace function public.shared_sheet(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', s.id, 'game', s.game_id, 'block', s.block_key, 'title', s.title, 'sheet', s.sheet, 'updated_at', s.updated_at,
    'maker', coalesce(nullif(btrim(p.display_name), ''), p.username))
  from public.player_sheets s
  join public.games g on g.id = s.game_id and g.status <> 'archived'
  join public.profiles p on p.id = s.profile_id
  where s.id = p_id and s.shared and s.hidden_at is null
    and not exists (select 1 from public.mutes m where m.profile_id = s.profile_id and m.lifted_at is null
                    and (m.until is null or m.until > now()) and (m.game_id is null or m.game_id = s.game_id))
$$;
revoke all on function public.shared_sheet(uuid) from public;
-- Signed out too: that's the point of a link.
grant execute on function public.shared_sheet(uuid) to anon, authenticated;

-- 5. Reports ----------------------------------------------------------------------------------------------------------
alter table public.flags add column if not exists sheet_id uuid references public.player_sheets (id) on delete cascade;
create unique index if not exists flags_reporter_sheet_key on public.flags (reporter_id, sheet_id);
create index if not exists flags_sheet_id_fk_idx on public.flags (sheet_id);
alter table public.flags drop constraint if exists flags_one_target;
alter table public.flags add constraint flags_one_target
  check (num_nonnulls(message_id, draft_id, question_id, video_id, tier_placement_id, community_id, sheet_id) = 1);

-- Whether a sheet is the asker's own: nobody handles a report about themselves. It only ever tells you about yours.
create or replace function public.sheet_is_mine(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.player_sheets s where s.id = p_id and s.profile_id = auth.uid())
$$;
revoke all on function public.sheet_is_mine(uuid) from public, anon;
grant execute on function public.sheet_is_mine(uuid) to authenticated;

-- The two rules as they were, and not your own sheet's either.
alter policy "read flags" on public.flags using (
  reporter_id = (select auth.uid())
  or (public.can_handle_report(game_id) and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id)
      and not public.sheet_is_mine(sheet_id)));
alter policy "mods handle flags" on public.flags using (
  public.can_handle_report(game_id) and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id)
  and not public.sheet_is_mine(sheet_id))
with check (
  public.can_handle_report(game_id) and handled_by = (select auth.uid()) and status in ('resolved', 'dismissed')
  and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id)
  and not public.sheet_is_mine(sheet_id));

do $patch$
declare
  c     record;
  def   text;
  times int;
begin
  for c in select * from (values
    -- Its game comes from the sheet, and only a sheet that's shared can be reported.
    (1, 'public.flag_game()', $a$  new.game_id := coalesce($a$,
$b$  if new.sheet_id is not null and not exists (select 1 from public.player_sheets s where s.id = new.sheet_id and s.shared and s.hidden_at is null) then
    raise exception 'That sheet isn''t shared any more.' using errcode = 'P0001';
  end if;
  new.game_id := coalesce(
    (select s.game_id from public.player_sheets s where s.id = new.sheet_id),$b$),
    -- Handling one: not your own, the link can be taken down, and closing it closes the others about the same sheet only.
    (2, 'public.handle_report(bigint, boolean, text)', $a$f.tier_placement_id, f.community_id) then$a$, $b$f.tier_placement_id, f.community_id) or public.sheet_is_mine(f.sheet_id) then$b$),
    (3, 'public.handle_report(bigint, boolean, text)', $a$if p_hide and f.message_id is null then raise exception 'Only a message can be hidden here.'$a$,
      $b$if p_hide and f.message_id is null and f.sheet_id is null then raise exception 'Only a message or a sheet can be hidden here.'$b$),
    (4, 'public.handle_report(bigint, boolean, text)', $a$    update public.chat_messages set removed_at = now(), removed_by = me where id = f.message_id and removed_at is null;$a$,
$b$    update public.chat_messages set removed_at = now(), removed_by = me where id = f.message_id and removed_at is null;
    update public.player_sheets s set hidden_at = now(), hidden_by = me where s.id = f.sheet_id and s.hidden_at is null;
    if f.sheet_id is not null and found then
      perform public.mod_note('sheet_hidden', f.game_id, (select s.profile_id from public.player_sheets s where s.id = f.sheet_id), p_flag => f.id, p_ref => f.sheet_id::text, p_reason => why);
    end if;$b$),
    (5, 'public.handle_report(bigint, boolean, text)', $a$f.tier_placement_id, f.community_id);$a$, $b$f.tier_placement_id, f.community_id)
    and x.sheet_id is not distinct from f.sheet_id;$b$),
    -- Staff are told, but not the one it's about.
    (6, 'public.report_notify(public.flags)', $a$f.tier_placement_id, f.community_id)$a$, $b$f.tier_placement_id, f.community_id)
    and s.id is distinct from (select x.profile_id from public.player_sheets x where x.id = f.sheet_id)$b$),
    (7, 'public.report_place(public.flags)', $a$when f.community_id is not null then 'a community link' end)$a$,
      $b$when f.community_id is not null then 'a community link' when f.sheet_id is not null then 'a shared sheet' end)$b$),
    -- The moderators' log.
    (8, 'public.log_mod_action()', $a$n ->> 'tier_placement_id', n ->> 'community_id');$a$, $b$n ->> 'tier_placement_id', n ->> 'community_id', n ->> 'sheet_id');$b$),
    (9, 'public.log_mod_action()', $a$          public.flag_target_author((n ->> 'message_id')::bigint, (n ->> 'draft_id')::uuid, (n ->> 'question_id')::uuid, (n ->> 'video_id')::uuid,
            (n ->> 'tier_placement_id')::uuid, (n ->> 'community_id')::uuid),$a$,
$b$          coalesce((select s.profile_id from public.player_sheets s where s.id = (n ->> 'sheet_id')::uuid), public.flag_target_author((n ->> 'message_id')::bigint, (n ->> 'draft_id')::uuid, (n ->> 'question_id')::uuid, (n ->> 'video_id')::uuid,
            (n ->> 'tier_placement_id')::uuid, (n ->> 'community_id')::uuid)),$b$),
    -- What staff see: a sheet's own words, whose it is, and whether its link is already down.
    (10, 'public.staff_reports()', $a$author_name text, wants_update boolean)$a$, $b$author_name text, wants_update boolean, sheet_id uuid)$b$),
    (11, 'public.staff_reports()', $a$c.name, c.pitch), 500) end,$a$, $b$c.name, c.pitch,
           s.title || coalesce(': ' || (select string_agg((k ->> 'name') || coalesce(' (' || (select string_agg(n ->> 'name', ', ') from jsonb_array_elements(k -> 'chips') n) || ')', ''), ' · ')
                                        from jsonb_array_elements(s.sheet -> 'own') k), '')), 500) end,$b$),
    (12, 'public.staff_reports()', $a$m.removed_at is not null,$a$, $b$m.removed_at is not null or s.hidden_at is not null,$b$),
    (13, 'public.staff_reports()', $a$a.username), f.wants_update$a$, $b$a.username), f.wants_update, f.sheet_id$b$),
    (14, 'public.staff_reports()', $a$  left join public.communities c on c.id = f.community_id$a$, $b$  left join public.communities c on c.id = f.community_id
  left join public.player_sheets s on s.id = f.sheet_id$b$),
    (15, 'public.staff_reports()', $a$on a.id = public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)$a$,
      $b$on a.id = coalesce(s.profile_id, public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id))$b$)
  ) as v (n, fn, was, now) order by n loop
    -- What was read or changed last, without the line endings Windows adds.
    def := replace(pg_get_functiondef(c.fn::regprocedure), E'\r', '');
    c.was := replace(c.was, E'\r', ''); c.now := replace(c.now, E'\r', '');
    -- Already changed (this ran before).
    continue when strpos(def, c.now) > 0;
    times := (length(def) - length(replace(def, c.was, ''))) / length(c.was);
    if times <> 1 then
      raise exception 'Change % to % didn''t find its line (found % times). Nothing was changed.', c.n, c.fn, times;
    end if;
    -- One more column to answer with means making it anew.
    if c.n = 10 then drop function public.staff_reports(); end if;
    execute replace(def, c.was, c.now);
  end loop;
end $patch$;
revoke all on function public.staff_reports() from public, anon;
grant execute on function public.staff_reports() to authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------
select
  (select relrowsecurity from pg_class where oid = 'public.player_sheets'::regclass)
    and (select count(*) = 2 and bool_and(cmd in ('SELECT', 'DELETE') and qual like '%profile_id =%') from pg_policies where schemaname = 'public' and tablename = 'player_sheets')
                                                                                                                as only_the_owner_reads,
  not has_any_column_privilege('anon', 'public.player_sheets', 'select')
    and not has_any_column_privilege('authenticated', 'public.player_sheets', 'insert')
    and not has_any_column_privilege('authenticated', 'public.player_sheets', 'update')                         as nobody_writes_directly,
  has_function_privilege('authenticated', 'public.save_sheet(uuid, text, text, jsonb, int)', 'execute')
    and has_function_privilege('authenticated', 'public.share_sheet(uuid, boolean)', 'execute')
    and not has_function_privilege('anon', 'public.save_sheet(uuid, text, text, jsonb, int)', 'execute')
    and not has_function_privilege('anon', 'public.share_sheet(uuid, boolean)', 'execute')                      as saving_is_signed_in_only,
  has_function_privilege('anon', 'public.shared_sheet(uuid)', 'execute')                                        as links_open_signed_out,
  position('player_sheets' in pg_get_functiondef('public.flag_game()'::regprocedure)) > 0
    and position('sheet_hidden' in pg_get_functiondef('public.handle_report(bigint, boolean, text)'::regprocedure)) > 0 as sheets_can_be_reported,
  not has_function_privilege('anon', 'public.staff_reports()', 'execute')
    and position('sheet_id uuid' in pg_get_functiondef('public.staff_reports()'::regprocedure)) > 0             as staff_see_them,
  (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'flags'
     and policyname in ('read flags', 'mods handle flags') and qual like '%sheet_is_mine%')                     as nobody_handles_their_own,
  position('sheet' in pg_get_functiondef('public.save_party_plan(text, text, text, jsonb)'::regprocedure)) = 0  as party_plans_untouched;
