-- Report a concern: blur, review, log (Build 52, 2026-12-28; docs/staff.md, "Concerns"). Safe to run twice.
-- Run after 20270104000000_limit_settings.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- The site as it is keeps working after this, and nothing is blurred, sent or logged by running it.
-- If 20270101000000_mod_team.sql is ever run again, run this one again after it (staff_log).
--
-- Rights and legal concerns about a picture or an entry, apart from normal reports (flags), which don't change.
--   concerns          every concern raised, kept for good: a quick one (signed in), the full form (anyone), or a mod's Blur.
--   concern_pictures  one row per picture a concern was raised about: shown, blurred, removed or swapped (a placeholder icon).
--   Neither can be read or written from the browser; the functions below are the way in.
-- A picture blurs for everyone when the full form names it, a mod taps Blur, or enough different people raise a concern: 3, a normal
-- amount in Settings ("People to blur a picture"). New accounts reach staff but don't count toward it.
-- Staff restore, remove or swap it, and can change their mind later. Removing never deletes: the file moves to a private place
-- (held-pictures) that only the staff who may decide can open. While a concern is open, or a picture is out of sight, nobody can delete its file.
-- Who decides: ArchMods and the Admin everywhere, a game's appointed mods in their game. Never about a picture they added themselves, except
-- the Admin (somebody has to be able to answer a rights holder). Someone who only started a game doesn't decide.
-- A rights holder's name and email are shown to ArchMods and the Admin only. An uploader never learns who raised it.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.limit_kinds') is null or to_regclass('public.mod_log') is null or to_regprocedure('public.runs_village(uuid)') is null then
    raise exception 'Run 20270104000000_limit_settings.sql and everything before it first.';
  end if;
end $$;

-- 1. The tables ---------------------------------------------------------------------------------------------------------
-- ref: where a picture is kept, "guide-pictures/<game>/<person>/<file>", or "/games/<game>/<file>" for one that came with the site.
create table if not exists public.concern_pictures (
  ref        text primary key check (char_length(ref) <= 300),
  game_id    text,                                                     -- not linked, so nothing deleted elsewhere takes this with it
  owner      uuid references public.profiles (id) on delete set null,  -- who added it
  state      text not null default 'shown' check (state in ('shown', 'blurred', 'removed', 'swapped')),
  changed_at timestamptz not null default now(),
  changed_by uuid references public.profiles (id) on delete set null   -- empty: it blurred by itself
);
create index if not exists concern_pictures_owner_fk_idx on public.concern_pictures (owner);
create index if not exists concern_pictures_changed_by_fk_idx on public.concern_pictures (changed_by);
create index if not exists concern_pictures_out_idx on public.concern_pictures (ref) where state <> 'shown';

create table if not exists public.concerns (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  kind          text not null check (kind in ('quick', 'form', 'staff')),
  ref           text references public.concern_pictures (ref),         -- empty: about an entry's words, or a place the form describes
  card_id       uuid references public.cards (id) on delete set null,  -- where it was seen
  message_id    bigint references public.chat_messages (id) on delete set null,
  game_id       text,
  page          text check (char_length(page) <= 300),                 -- the address it was raised from
  reporter_id   uuid references public.profiles (id) on delete set null,
  reason        text check (reason in ('mine', 'copyright', 'personal', 'other')),
  -- The full form
  contact_name  text check (char_length(contact_name) <= 120),
  contact_email text check (char_length(contact_email) <= 200),
  work          text check (char_length(work) <= 1000),
  place         text check (char_length(place) <= 1000),
  statement     text check (char_length(statement) <= 3000),           -- the words they agreed to, as the page had them
  -- What came of it
  status        text not null default 'open' check (status in ('open', 'withdrawn', 'closed')),
  decision      text check (decision in ('restore', 'remove', 'swap', 'close')),
  decided_by    uuid references public.profiles (id) on delete set null,
  decided_at    timestamptz,
  decision_note text check (char_length(decision_note) <= 300),
  blur_mine     boolean not null default true,                         -- a quick one: still blurred for whoever raised it
  constraint concerns_form_complete check (kind <> 'form' or (contact_name is not null and contact_email is not null and work is not null and statement is not null))
);
create index if not exists concerns_ref_idx on public.concerns (ref, status);
create index if not exists concerns_open_idx on public.concerns (created_at desc) where status = 'open';
create index if not exists concerns_reporter_fk_idx on public.concerns (reporter_id, created_at desc);
create index if not exists concerns_card_fk_idx on public.concerns (card_id);
create index if not exists concerns_message_fk_idx on public.concerns (message_id);
create index if not exists concerns_decided_by_fk_idx on public.concerns (decided_by);
-- One open quick concern each about the same thing, so a double tap is one.
create unique index if not exists concerns_quick_once on public.concerns (reporter_id, coalesce(ref, ''), coalesce(case when ref is null then card_id end, '00000000-0000-0000-0000-000000000000'))
  where kind = 'quick' and status = 'open';

-- Mixed into what counts signed-out forms, so the count can't be turned back into someone's address on the internet.
create table if not exists public.concern_salt (
  only_one boolean primary key default true check (only_one),
  salt     uuid not null default gen_random_uuid()
);
insert into public.concern_salt default values on conflict do nothing;

alter table public.concern_pictures enable row level security;
alter table public.concerns enable row level security;
alter table public.concern_salt enable row level security;
revoke all on public.concern_pictures from public, anon, authenticated;
revoke all on public.concerns from public, anon, authenticated;
revoke all on public.concern_salt from public, anon, authenticated;

-- How many people it takes. By who added the picture, like every amount in Settings: the same for all, until staff change it.
insert into public.limit_kinds (kind, position, section, title, one, many, verb, doing, per, per_game, normal, note)
values ('concern_blur', 140, 'Concerns', 'People to blur a picture', 'concern', 'concerns', 'raise', 'Blurring by count', '1 day', true,
  '{"new":3,"villager":3,"starter":3,"mod":3,"archmod":3,"admin":3}',
  'How many different people raise a concern about a picture before it blurs for everyone, by who added it. Off or no limit: only staff and the rights form blur it.')
on conflict (kind) do update set position = excluded.position, section = excluded.section, title = excluded.title, normal = excluded.normal, note = excluded.note;

-- 2. Inner parts. None can be called from the browser. ------------------------------------------------------------------------
-- May the person asking decide about this picture or entry?
create or replace function public.may_decide_concern(g text, p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and (public.runs_village(auth.uid()) or exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.game_id = g and m.appointed_at is not null))
    and (p_owner is distinct from auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder))
$$;

-- Checks what a concern is about: the picture is one of ours and is really there, and the entry or message really has it. Where it was
-- seen is only a help to staff, so one that doesn't fit is left out instead of refused.
create or replace function public.concern_target(p_ref text, p_card uuid, p_message bigint, out ref text, out card uuid, out msg bigint, out game text, out owner uuid)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare part text[]; there boolean := true; inside text; words text;
begin
  if p_card is not null then
    select c.id, c.game_id, r.content::text into card, game, words from public.cards c
    left join public.card_pointers p on p.card_id = c.id and p.channel = 'stable' left join public.card_revisions r on r.id = p.revision_id where c.id = p_card;
  end if;
  if p_ref is null then
    if card is null then raise exception 'That isn''t here any more.' using errcode = 'P0001'; end if;
    return;
  end if;
  if char_length(p_ref) > 300 or p_ref like '%..%' then raise exception 'That picture isn''t one of Village''s.' using errcode = 'P0001'; end if;
  part := string_to_array(p_ref, '/');
  if p_ref ~ '^(chat-images|guide-pictures|map-pictures)/[a-z0-9_-]{1,64}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,100}$' then
    select g.id into game from public.games g where g.id = part[2];  -- empty for the site forum and Village talk
    owner := part[3]::uuid;
  elsif p_ref ~ '^avatars/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,100}$' then
    game := null; owner := part[2]::uuid;
  elsif p_ref ~ '^/games/[a-z0-9-]{1,64}/[A-Za-z0-9._/-]{1,200}$' then
    select g.id into game from public.games g where g.id = part[3];
    if game is null then raise exception 'That picture isn''t one of Village''s.' using errcode = 'P0001'; end if;
  else
    raise exception 'That picture isn''t one of Village''s.' using errcode = 'P0001';
  end if;
  inside := case when p_ref like '/%' then p_ref else substr(p_ref, strpos(p_ref, '/') + 1) end;  -- as entries and messages write it
  if owner is not null then
    if to_regclass('storage.objects') is not null then
      there := exists (select 1 from storage.objects o where (o.bucket_id = part[1] and o.name = inside) or (o.bucket_id = 'held-pictures' and o.name = p_ref));
    end if;
    if not there then raise exception 'That picture isn''t here any more.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.profiles p where p.id = owner) then owner := null; end if;
  end if;
  ref := p_ref;
  if card is not null and coalesce(strpos(words, inside), 0) = 0 then card := null; end if;
  select m.id into msg from public.chat_messages m
  where m.id = p_message and strpos(coalesce(m.attachments::text, '') || coalesce(m.poll::text, ''), inside) > 0;
end $$;

-- "Ash, in Fortune's Weave" or "a message in the site forum": where it is, in words.
create or replace function public.concern_where(p_card uuid, p_message bigint, g text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select r.content ->> 'name' from public.card_pointers p join public.card_revisions r on r.id = p.revision_id where p.card_id = p_card and p.channel = 'stable'),
                  case when p_message is not null then 'a message' else 'a picture' end)
    || coalesce(', in ' || (select coalesce(x.short_title, x.title) from public.games x where x.id = g),
                (select case m.scope when 'site' then ' in the site forum' when 'talk' then ' in Village talk' end from public.chat_messages m where m.id = p_message), '')
$$;

-- A line in the log. by empty: a player, a visitor or the site itself. The log never says who raised a concern.
create or replace function public.concern_log(by_who uuid, act text, g text, p_owner uuid, mid bigint, p_ref text, say text, why text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.mod_log (actor, action, game_id, target, message_id, ref, subject, reason)
  values (by_who, act, g, p_owner, mid, p_ref, left(say, 200), left(nullif(btrim(why), ''), 300))
$$;

-- Tells the staff who may decide, once per picture until they've looked. A rights holder's form always tells them.
create or replace function public.concern_tell_staff(c public.concerns, p_owner uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k text := coalesce(c.ref, 'concern:' || c.id);
begin
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, c.game_id, 'concern_new', jsonb_build_object('key', k, 'concern', c.id, 'kind', c.kind, 'href', '/staff',
    'title', case when c.kind = 'form' then 'A rights holder raised a concern' else 'A concern to look at' end,
    'body', case when c.kind = 'form' and c.ref is null then left(c.place, 200) else public.concern_where(c.card_id, c.message_id, c.game_id) end)
  from (select p.id from public.profiles p where p.is_founder
        union select m.profile_id from public.moderators m where m.game_id is null or (m.game_id = c.game_id and m.appointed_at is not null)) s
  where s.id is distinct from c.reporter_id
    and (s.id is distinct from p_owner or exists (select 1 from public.profiles p where p.id = s.id and p.is_founder))
    and (c.kind = 'form' or not exists (select 1 from public.inbox i where i.profile_id = s.id and i.type = 'concern_new' and i.payload ->> 'key' = k and i.read_at is null));
exception when others then
  raise warning 'Staff not told about concern %: %', c.id, sqlerrm;  -- never lose a concern over its notices
end $$;
create index if not exists inbox_concern_idx on public.inbox ((payload ->> 'key')) where type = 'concern_new';

-- Changes what everyone sees, tells whoever added the picture, and logs it. They hear what happened, never who or how it was raised.
create or replace function public.concern_set(p_ref text, p_state text, by_who uuid, p_card uuid, p_message bigint, act text, say text, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare x public.concern_pictures%rowtype; spot text;
begin
  select * into x from public.concern_pictures where ref = p_ref for update;
  update public.concern_pictures set state = p_state, changed_at = now(), changed_by = by_who where ref = p_ref;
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
end $$;

-- Where a signed-out visitor writes from, as a number that means nothing outside this database. Empty when it can't be told.
create or replace function public.concern_address() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare h jsonb; a inet;
begin
  h := nullif(current_setting('request.headers', true), '')::jsonb;
  a := btrim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1)))::inet;
  if a is null then return null; end if;
  if family(a) = 6 then a := network(set_masklen(a, 64)); end if;  -- one home or phone has a whole range of these
  return md5((select salt::text from public.concern_salt) || a::text)::uuid;
exception when others then
  raise warning 'A visitor''s address couldn''t be read: %', sqlerrm;
  return null;
end $$;

-- 3. Raising one ------------------------------------------------------------------------------------------------------------------
-- The quick one: one tap, signed in. Answers { id, blurred } (blurred: for everyone). 20 an hour.
create or replace function public.raise_concern(p_ref text, p_card uuid default null, p_message bigint default null, p_page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t record; c public.concerns%rowtype; need int; have int; now_state text;
begin
  if me is null then raise exception 'Sign in first, or use the full form.' using errcode = 'P0001'; end if;
  t := public.concern_target(p_ref, p_card, p_message);
  if not public.count_write('concern', me, 20, interval '1 hour') then
    raise exception 'Slow down a little: 20 concerns an hour at most.' using errcode = 'P0001';
  end if;
  if t.ref is not null then
    insert into public.concern_pictures (ref, game_id, owner) values (t.ref, t.game, t.owner) on conflict do nothing;
    select state into now_state from public.concern_pictures where ref = t.ref for update;  -- one at a time for the same picture
  end if;
  insert into public.concerns (kind, ref, card_id, message_id, game_id, page, reporter_id)
  values ('quick', t.ref, t.card, t.msg, t.game, case when p_page ~ '^/[^/\\]' or p_page = '/' then left(p_page, 300) end, me)
  on conflict do nothing returning * into c;
  if c.id is null then  -- a second tap
    select * into c from public.concerns x where x.reporter_id = me and x.kind = 'quick' and x.status = 'open'
      and x.ref is not distinct from t.ref and (t.ref is not null or x.card_id = t.card);
    return jsonb_build_object('id', c.id, 'blurred', coalesce(now_state <> 'shown', false));
  end if;
  perform public.concern_log(null, 'concern_raised', t.game, t.owner, t.msg, t.ref, public.concern_where(t.card, t.msg, t.game));
  perform public.concern_tell_staff(c, t.owner);
  if now_state = 'shown' then
    need := (public.limit_of('concern_blur', t.owner, t.game)).cap;
    -- Different people, none with a new account, and none staff have already answered about this picture.
    select count(distinct x.reporter_id) into have from public.concerns x
    where x.ref = t.ref and x.status = 'open' and x.kind = 'quick' and not public.is_new_account(x.reporter_id)
      and not exists (select 1 from public.concerns e where e.ref = t.ref and e.reporter_id = x.reporter_id and e.status = 'closed');
    if need > 0 and have >= need then
      perform public.concern_set(t.ref, 'blurred', null, t.card, t.msg, 'concern_blurred', have || case when have = 1 then ' person' else ' people' end || ' raised a concern');
      now_state := 'blurred';
    end if;
  end if;
  return jsonb_build_object('id', c.id, 'blurred', coalesce(now_state <> 'shown', false));
end $$;

-- The reason, if they pick one after the tap.
create or replace function public.concern_reason(p_id bigint, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c public.concerns%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_reason is null or p_reason not in ('mine', 'copyright', 'personal', 'other') then raise exception 'Pick one of the reasons.' using errcode = 'P0001'; end if;
  if not public.count_write('concern_reason', me, 60, interval '1 hour') then raise exception 'Slow down a little.' using errcode = 'P0001'; end if;
  update public.concerns set reason = p_reason where id = p_id and reporter_id = me and kind = 'quick' and status = 'open' returning * into c;
  if c.id is null then raise exception 'That concern isn''t open any more.' using errcode = 'P0001'; end if;
  perform public.concern_log(null, 'concern_reason', c.game_id, (select x.owner from public.concern_pictures x where x.ref = c.ref), c.message_id, c.ref, p_reason);
end $$;

-- Undo: they see the picture again. If theirs was the last open concern and it had blurred for everyone, that ends too.
create or replace function public.undo_concern(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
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
end $$;

-- What's blurred for me because I raised it.
create or replace function public.my_concerns() returns table (id bigint, ref text, card_id uuid, reason text, status text)
language sql stable security definer set search_path = public as $$
  select c.id, c.ref, c.card_id, c.reason, c.status from public.concerns c
  where c.reporter_id = auth.uid() and c.kind = 'quick' and c.blur_mine and c.status <> 'withdrawn' order by c.id desc limit 1000
$$;

-- The full form, for rights holders. Signed-out visitors may send it: that's the point of it. A picture it names blurs at once.
-- 5 a day for a device or an account, 20 from one address, 200 a day from visitors in all, so it can't fill the database. At most 30 a day blur
-- at once: past that a form still reaches staff straight away, and they blur it, so nobody can blur the whole site with made-up forms.
create or replace function public.raise_rights_concern(p_name text, p_email text, p_work text, p_place text, p_statement text, p_device uuid,
  p_ref text default null, p_card uuid default null, p_message bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); t record; c public.concerns%rowtype; addr uuid; now_state text;
  everyone constant uuid := '00000000-0000-0000-0000-000000000000';
  v_name text := btrim(coalesce(p_name, '')); mail text := btrim(coalesce(p_email, '')); v_work text := btrim(coalesce(p_work, ''));
  spot text := btrim(coalesce(p_place, '')); words text := btrim(coalesce(p_statement, ''));
begin
  if char_length(v_name) not between 2 and 120 then raise exception 'Add your name, 2 to 120 characters.' using errcode = 'P0001'; end if;
  if char_length(mail) > 200 or mail !~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$' then raise exception 'Add an email address we can answer.' using errcode = 'P0001'; end if;
  if char_length(v_work) not between 3 and 1000 then raise exception 'Say which work is yours, 3 to 1000 characters.' using errcode = 'P0001'; end if;
  if char_length(spot) > 1000 or (p_ref is null and p_card is null and char_length(spot) < 3) then
    raise exception 'Say where it shows on Village, 3 to 1000 characters.' using errcode = 'P0001';
  end if;
  if char_length(words) not between 3 and 3000 then raise exception 'Tick the statement that the work is yours.' using errcode = 'P0001'; end if;
  if p_ref is not null or p_card is not null then t := public.concern_target(p_ref, p_card, p_message);
  else select null::text as ref, null::uuid as card, null::bigint as msg, null::text as game, null::uuid as owner into t; end if;

  perform pg_advisory_xact_lock(hashtext('concern_form'));  -- one form at a time, so the counts below hold
  delete from public.write_log w where w.kind in ('concern_device', 'concern_address') and w.at < now() - interval '1 day';
  if me is not null then
    if not public.count_write('concern_form', me, 5, interval '1 day') then
      raise exception 'You''ve sent 5 forms today. One form can list several places, or send more tomorrow.' using errcode = 'P0001';
    end if;
  else
    if p_device is null then raise exception 'Reload the page and try again.' using errcode = 'P0001'; end if;
    addr := public.concern_address();
    if not public.count_write('concern_device', md5((select salt::text from public.concern_salt) || p_device::text)::uuid, 5, interval '1 day')
       or (addr is not null and not public.count_write('concern_address', addr, 20, interval '1 day')) then
      raise exception 'You''ve sent 5 forms today. One form can list several places, or send more tomorrow.' using errcode = 'P0001';
    end if;
    if not public.count_write('concern_visitors', everyone, 200, interval '1 day') then
      raise exception 'The form is very busy today. Sign in to send it now, or try again tomorrow.' using errcode = 'P0001';
    end if;
  end if;

  if t.ref is not null then
    insert into public.concern_pictures (ref, game_id, owner) values (t.ref, t.game, t.owner) on conflict do nothing;
    select state into now_state from public.concern_pictures where ref = t.ref for update;
  end if;
  insert into public.concerns (kind, ref, card_id, message_id, game_id, reporter_id, contact_name, contact_email, work, place, statement)
  values ('form', t.ref, t.card, t.msg, t.game, me, v_name, mail, v_work, nullif(spot, ''), words) returning * into c;
  perform public.concern_log(null, 'concern_form', t.game, t.owner, t.msg, t.ref, case when t.ref is null and t.card is null then left(spot, 200) else public.concern_where(t.card, t.msg, t.game) end);
  perform public.concern_tell_staff(c, t.owner);
  if now_state = 'shown' and public.count_write('concern_form_blur', everyone, 30, interval '1 day') then
    perform public.concern_set(t.ref, 'blurred', null, t.card, t.msg, 'concern_blurred', 'a rights holder sent the full form');
    now_state := 'blurred';
  end if;
  return jsonb_build_object('id', c.id, 'blurred', coalesce(now_state <> 'shown', false));
end $$;

-- What everyone sees differently: blurred, removed or swapped pictures. Nothing about who or why.
create or replace function public.pictures_out() returns table (ref text, state text)
language sql stable security definer set search_path = public as $$
  select x.ref, x.state from public.concern_pictures x where x.state <> 'shown' order by x.changed_at desc limit 5000
$$;

-- 4. Staff ------------------------------------------------------------------------------------------------------------------------
create or replace function public.blur_picture(p_ref text, p_card uuid default null, p_message bigint default null, p_page text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t record; made bigint; now_state text;
begin
  if me is null or not public.is_staff() then raise exception 'Only a mod can blur a picture for everyone.' using errcode = 'P0001'; end if;
  if p_ref is null then raise exception 'There is no picture to blur.' using errcode = 'P0001'; end if;
  t := public.concern_target(p_ref, p_card, p_message);
  if not public.may_decide_concern(t.game, t.owner) then raise exception 'That picture isn''t yours to blur.' using errcode = 'P0001'; end if;
  if not public.count_write('concern_staff', me, 300, interval '1 hour') then raise exception 'Slow down a little: 300 an hour at most.' using errcode = 'P0001'; end if;
  insert into public.concern_pictures (ref, game_id, owner) values (t.ref, t.game, t.owner) on conflict do nothing;
  select state into now_state from public.concern_pictures where ref = t.ref for update;
  if now_state <> 'shown' then raise exception 'It''s already out of sight.' using errcode = 'P0001'; end if;
  insert into public.concerns (kind, ref, card_id, message_id, game_id, page, reporter_id)
  values ('staff', t.ref, t.card, t.msg, t.game, case when p_page ~ '^/[^/\\]' then left(p_page, 300) end, me) returning id into made;
  perform public.concern_set(t.ref, 'blurred', me, t.card, t.msg, 'concern_blurred', null);
  return made;
end $$;

-- One tap: restore, remove or swap a picture; close, for a concern without one. It answers every open concern about the same picture, and works
-- again on one already decided, so a mistake can be put right.
create or replace function public.decide_concern(p_id bigint, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c public.concerns%rowtype; x public.concern_pictures%rowtype; note text := nullif(btrim(coalesce(p_note, '')), ''); want text; n int;
begin
  if me is null or not public.is_staff() then raise exception 'Only a mod can decide this.' using errcode = 'P0001'; end if;
  select * into c from public.concerns where id = p_id;
  if c.ref is not null then select * into x from public.concern_pictures where ref = c.ref for update; end if;
  -- The same words for "not there" and "not yours", so nothing is learned.
  if c.id is null or not public.may_decide_concern(c.game_id, x.owner) then raise exception 'That concern isn''t yours to decide.' using errcode = 'P0001'; end if;
  if char_length(note) > 300 then raise exception '300 characters at most.' using errcode = 'P0001'; end if;
  if p_decision is null or p_decision not in ('restore', 'remove', 'swap', 'close') or (p_decision = 'close') <> (c.ref is null) then
    raise exception '%', case when c.ref is null then 'There is no picture here: close it instead.' else 'Restore it, remove it or swap it.' end using errcode = 'P0001';
  end if;
  if not public.count_write('concern_staff', me, 300, interval '1 hour') then raise exception 'Slow down a little: 300 an hour at most.' using errcode = 'P0001'; end if;
  update public.concerns o set status = 'closed', decision = p_decision, decided_by = me, decided_at = now(), decision_note = note
  where o.status = 'open' and (o.id = c.id or o.ref = c.ref);
  get diagnostics n = row_count;
  if c.ref is null then
    if n = 0 then raise exception 'Someone already closed this one.' using errcode = 'P0001'; end if;
    perform public.concern_log(me, 'concern_closed', c.game_id, null, null, null, coalesce(left(c.place, 200), public.concern_where(c.card_id, c.message_id, c.game_id)), note);
  else
    want := case p_decision when 'restore' then 'shown' when 'remove' then 'removed' else 'swapped' end;
    if n = 0 and x.state = want then raise exception 'Someone already decided this one.' using errcode = 'P0001'; end if;
    perform public.concern_set(c.ref, want, me, c.card_id, c.message_id, case p_decision when 'restore' then 'concern_restored' when 'remove' then 'concern_removed' else 'concern_swapped' end, null, note);
  end if;
  update public.inbox set read_at = now() where type = 'concern_new' and payload ->> 'key' = coalesce(c.ref, 'concern:' || c.id) and read_at is null;
end $$;

-- For the Staff Room. p_done: the last ones decided, to change one. A game mod sees another game's without who, what they wrote or a button, as with
-- reports. contact: only for ArchMods and the Admin. put_away: the file itself has been moved out of reach.
create or replace function public.staff_concerns(p_done boolean default false)
returns table (id bigint, at timestamptz, kind text, ref text, state text, game_id text, card_id uuid, message_id bigint, place text, page text, reason text,
               reporter_id uuid, reporter_name text, owner_id uuid, owner_name text, contact_name text, contact_email text, work text, described text, statement text,
               can_act boolean, decision text, decided_at timestamptz, decided_name text, decision_note text, put_away boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid(); top boolean; away text[] := '{}';
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  top := public.runs_village(me);
  if to_regclass('storage.objects') is not null then
    select coalesce(array_agg(o.name), '{}') into away from storage.objects o where o.bucket_id = 'held-pictures';
  end if;
  return query
  select c.id, c.created_at, c.kind, c.ref, x.state, c.game_id, c.card_id, c.message_id, public.concern_where(c.card_id, c.message_id, c.game_id), case when ok.act then c.page end, c.reason,
         r.id, coalesce(nullif(r.display_name, ''), r.username), a.id, coalesce(nullif(a.display_name, ''), a.username),
         case when top then c.contact_name end, case when top then c.contact_email end, case when ok.act then c.work end, case when ok.act then c.place end, case when top then c.statement end,
         ok.act, c.decision, c.decided_at, coalesce(nullif(d.display_name, ''), d.username), case when ok.act then c.decision_note end, coalesce(c.ref = any(away), false)
  from public.concerns c
  left join public.concern_pictures x on x.ref = c.ref
  cross join lateral (select public.may_decide_concern(c.game_id, x.owner) as act) ok
  -- Who raised it: for those who may decide, and never for whoever added the picture (the Admin's own).
  left join public.profiles r on r.id = c.reporter_id and ok.act and x.owner is distinct from me and (c.kind <> 'form' or top)
  left join public.profiles a on a.id = x.owner
  left join public.profiles d on d.id = c.decided_by
  where c.status = case when p_done then 'closed' else 'open' end
    and (x.owner is distinct from me or ok.act)
  order by case when p_done then c.decided_at else c.created_at end desc, c.id desc
  limit case when p_done then 50 else 200 end;
end $$;

-- 5. The log: as in 20270101000000_mod_team.sql, except that a concern about someone's own picture isn't in the log they see, unless they're
-- the Admin -----------------------------------------------------------------------------------------------------------------------------
create or replace function public.staff_log(p_before bigint default null, p_limit int default 50, p_game text default null, p_about uuid default null)
returns table (id bigint, at timestamptz, actor uuid, actor_name text, action text, game_id text, target uuid, target_name text,
               message_id bigint, draft_id uuid, subject text, reason text, wants_update boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare admin boolean := exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder);
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  return query
  select l.id, l.at, l.actor, coalesce(nullif(a.display_name, ''), a.username), l.action, l.game_id, l.target, coalesce(nullif(t.display_name, ''), t.username),
         l.message_id, l.draft_id, l.subject,
         case when l.flag_id is null or public.can_handle_report(l.game_id) then l.reason end,
         case when l.flag_id is not null then (select bool_or(f.wants_update) from public.flags f join public.flags one on one.id = l.flag_id
           where (f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
             is not distinct from (one.message_id, one.draft_id, one.question_id, one.video_id, one.tier_placement_id, one.community_id)) end
  from public.mod_log l left join public.profiles a on a.id = l.actor left join public.profiles t on t.id = l.target
  where (p_before is null or l.id < p_before) and (p_game is null or l.game_id = p_game)
    and (p_about is null or l.actor = p_about or l.target = p_about)
    and not (l.target is not distinct from auth.uid() and (l.flag_id is not null or l.action ~ '^(ban|mute)' or (l.action ~ '^concern_' and not admin)))
  order by l.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- 6. The files -----------------------------------------------------------------------------------------------------------------------------
-- For the storage rules below. A picture's file belongs in its own public place while it shows or is blurred, and in held-pictures once it's
-- removed or swapped. The staff who may decide can see it in both, and move it only to where it belongs now.
create or replace function public.concern_file(p_bucket text, p_name text, p_belongs boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.concern_pictures x
    where x.ref = case when p_bucket = 'held-pictures' then p_name else p_bucket || '/' || p_name end
      and public.may_decide_concern(x.game_id, x.owner)
      and (not p_belongs or (x.state in ('removed', 'swapped')) = (p_bucket = 'held-pictures')))
$$;
-- Whether a file has to stay: a concern about it is open, or it's out of sight.
create or replace function public.concern_keeps(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_bucket = 'held-pictures' or exists (select 1 from public.concern_pictures x where x.ref = p_bucket || '/' || p_name
    and (x.state <> 'shown' or exists (select 1 from public.concerns c where c.ref = x.ref and c.status = 'open')))
$$;
-- Guarded, because some test databases have no storage.
do $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit) values ('held-pictures', 'held-pictures', false, 10485760)
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;
    execute 'drop policy if exists "concerns: staff see the file" on storage.objects';
    execute $p$create policy "concerns: staff see the file" on storage.objects for select to authenticated
      using ((select public.is_staff()) and public.concern_file(bucket_id, name, false))$p$;
    execute 'drop policy if exists "concerns: staff move the file" on storage.objects';
    execute $p$create policy "concerns: staff move the file" on storage.objects for update to authenticated
      using ((select public.is_staff()) and public.concern_file(bucket_id, name, false))
      with check (public.concern_file(bucket_id, name, true))$p$;
    -- Restrictive: on top of the rules that let people delete, for everyone.
    execute 'drop policy if exists "concerns: the file stays" on storage.objects';
    execute $p$create policy "concerns: the file stays" on storage.objects as restrictive for delete to authenticated
      using (not public.concern_keeps(bucket_id, name))$p$;
  end if;
end $$;

-- 7. Who may call what -------------------------------------------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['may_decide_concern(text, uuid)', 'concern_target(text, uuid, bigint)', 'concern_where(uuid, bigint, text)',
    'concern_log(uuid, text, text, uuid, bigint, text, text, text)', 'concern_tell_staff(public.concerns, uuid)',
    'concern_set(text, text, uuid, uuid, bigint, text, text, text)', 'concern_address()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['raise_concern(text, uuid, bigint, text)', 'concern_reason(bigint, text)', 'undo_concern(bigint)', 'my_concerns()',
    'blur_picture(text, uuid, bigint, text)', 'decide_concern(bigint, text, text)', 'staff_concerns(boolean)', 'staff_log(bigint, int, text, uuid)',
    'concern_file(text, text, boolean)', 'concern_keeps(text, text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  -- Signed out too, on purpose: the full form, and which pictures to blur.
  foreach f in array array['raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint)', 'pictures_out()'] loop
    execute 'revoke execute on function public.' || f || ' from public';
    execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
end $$;

-- 8. Readout (every column should say true) ----------------------------------------------------------------------------------------------------
select
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.concerns'::regclass, 'public.concern_pictures'::regclass, 'public.concern_salt'::regclass))
    and not exists (select 1 from unnest(array['anon', 'authenticated']) who, unnest(array['public.concerns', 'public.concern_pictures', 'public.concern_salt']) t,
      unnest(array['select', 'insert', 'update', 'delete']) p where has_table_privilege(who, t, p))                               as tables_are_private,
  (select normal ->> 'villager' = '3' from public.limit_kinds where kind = 'concern_blur')                                       as count_is_in_settings,
  (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
     from unnest(array['public.raise_concern(text, uuid, bigint, text)', 'public.undo_concern(bigint)', 'public.blur_picture(text, uuid, bigint, text)',
       'public.decide_concern(bigint, text, text)', 'public.staff_concerns(boolean)', 'public.staff_log(bigint, int, text, uuid)']) f) as signed_in_only,
  has_function_privilege('anon', 'public.raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint)', 'execute')
    and has_function_privilege('anon', 'public.pictures_out()', 'execute')                                                       as visitors_can_send_the_form,
  not has_function_privilege('authenticated', 'public.concern_set(text, text, uuid, uuid, bigint, text, text, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.concern_log(uuid, text, text, uuid, bigint, text, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.concern_address()', 'execute')                                                as inner_parts_are_private,
  to_regclass('storage.objects') is null or (select count(*) = 3 from pg_policies where schemaname = 'storage' and policyname like 'concerns:%') as files_are_kept;
