-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_target(p_ref text, p_card uuid, p_message bigint, OUT ref text, OUT card uuid, OUT msg bigint, OUT game text, OUT owner uuid)
 RETURNS record
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
