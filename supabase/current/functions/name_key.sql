-- Last changed by 20270124000000_one_name_each.sql
CREATE OR REPLACE FUNCTION public.name_key(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select regexp_replace(
    translate(
      replace(replace(replace(
        normalize(regexp_replace(normalize(lower(normalize(left(coalesce(t, ''), 200), NFKC)), NFKD), '[\u0300-\u036F]', '', 'g'), NFKC),
        'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'),
      -- Cyrillic, Greek, Armenian, then Latin's own small capitals and variants. A letter and its capital go to the same one.
      'авекмнорстухіјѕԁԛԝһӏ' || 'АВЕКМНОРСТУХІЈЅԀԚԜҺӀ' || 'αβεζηικμνορτυχωϲϳς' || 'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧΩ' || 'օս' ||
      'ıłøđħŧɑɡɩƒ' || 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ',
      'abekmhopctyxijsdqwhl' || 'abekmhopctyxijsdqwhl' || 'abezhikmnoptyxwcjσ' || 'abezhikmnoptyxw' || 'ou' ||
      'ilodhtagif' || 'abcdefghijklmnoprstuvwyz'),
    '[\u0001-\u002F\u003A-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u02B9-\u036F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2000-\u2BFF\u2E00-\u2E7F\u3000-\u3004\u3008-\u3020\u3030\u303D\u30FB\u3164\uFE00-\uFE0F\uFEFF\uFFF0-\uFFFF\U0001F000-\U0001FAFF\U000E0000-\U000E0FFF]',
    '', 'g')
$function$;
