-- Last changed by 20261215000000_item_symbols.sql
CREATE OR REPLACE FUNCTION public.game_symbols_ok(a jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select a is null or (
    jsonb_typeof(a) = 'array' and jsonb_array_length(a) <= 60
    and not exists (
      select 1 from jsonb_array_elements(a) x
      where jsonb_typeof(x) <> 'object'
         or coalesce(x ->> 'id', '') !~ '^[a-z0-9-]{1,40}$'
         or char_length(btrim(coalesce(x ->> 'name', ''))) not between 1 and 40
         or coalesce(x ->> 'glyph', '') not in ('Flame', 'Snowflake', 'Zap', 'Wind', 'Waves', 'Mountain', 'Leaf', 'Sparkles', 'Cross', 'Moon', 'WandSparkles', 'Biohazard', 'FlameKindling', 'BedSingle', 'MicOff', 'Skull', 'Shuffle', 'Droplets', 'EyeOff', 'Snail', 'CircleSlash', 'ChessKnight', 'Feather', 'Shield', 'PawPrint', 'Ghost', 'Bug', 'Egg', 'HeartPulse', 'HeartCrack', 'Repeat2', 'Crosshair', 'Target', 'Gauge', 'ShieldPlus', 'Radius', 'HandHelping', 'Infinity', 'Gem', 'Crown', 'Footprints')
         or coalesce(x ->> 'color', '') not in ('berry', 'sun', 'plum', 'sky', 'teal', 'leaf', 'indigo', 'slate'))
    and (select count(distinct x ->> 'id') from jsonb_array_elements(a) x) = jsonb_array_length(a))
$function$;
