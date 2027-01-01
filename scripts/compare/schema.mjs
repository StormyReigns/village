// What `npm run db:compare` looks at, and what it calls a difference (docs/db-compare.md). Held by src/lib/schema-compare.test.ts.
// It asks for a database's shape only: never a row that someone wrote.

/** Ours: everything in public, and what we added to Supabase's own parts. */
const OURS = `n.nspname = 'public'`;
/** An access list as words, sorted: who may do what. What the owner may do goes without saying. \`was\`: what an empty list stands for. */
const access = (/** @type {string} */ list, /** @type {string} */ kind, /** @type {string} */ owner) => `(select coalesce(string_agg(w, '; ' order by w), 'nobody else') from (
  select coalesce(r.rolname, 'everyone') || ': ' || string_agg(a.privilege_type || case when a.is_grantable then ' (may pass it on)' else '' end, ', ' order by a.privilege_type) as w
  from aclexplode(coalesce(${list}, acldefault('${kind}', ${owner}))) a left join pg_roles r on r.oid = a.grantee
  where a.grantee <> ${owner} group by a.grantee, r.rolname) x(w))`;
const table = `quote_ident(n.nspname) || '.' || quote_ident(c.relname)`;
const fn = `n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'`;
/** Nothing an extension brought along. */
const ownWork = (/** @type {string} */ cls, /** @type {string} */ id) => `not exists (select 1 from pg_depend d where d.classid = '${cls}'::regclass and d.objid = ${id} and d.deptype = 'e')`;

/** One question per kind: its name, then what it is. Each is asked only when `needs` (a table or schema) is there. */
export const KINDS = {
  table: { sql: `select ${table}, concat_ws(', ', case c.relkind when 'p' then 'partitioned' else 'table' end, case when c.relrowsecurity then 'row security on' else 'ROW SECURITY OFF' end,
      case when c.relforcerowsecurity then 'forced for its owner too' end, 'owner ' || pg_get_userbyid(c.relowner), 'replica identity ' || c.relreplident::text)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where ${OURS} and c.relkind in ('r', 'p')` },
  column: { sql: `select ${table} || '.' || a.attname, concat_ws(' ', format_type(a.atttypid, a.atttypmod), case when a.attnotnull then 'not null' end,
      case when a.attgenerated <> '' then 'generated ' || pg_get_expr(ad.adbin, ad.adrelid) when ad.adbin is not null then 'default ' || pg_get_expr(ad.adbin, ad.adrelid) end,
      case when a.attidentity <> '' then 'identity ' || a.attidentity::text end, case when co.collname <> 'default' then 'collate ' || co.collname end)
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
    left join pg_attrdef ad on ad.adrelid = a.attrelid and ad.adnum = a.attnum left join pg_collation co on co.oid = a.attcollation
    where ${OURS} and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped` },
  constraint: { sql: `select ${table} || ': ' || k.conname, pg_get_constraintdef(k.oid) || case when k.convalidated then '' else ' (not checked on old rows)' end
    from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace where ${OURS} and k.contype <> 'n'` },
  index: { sql: `select quote_ident(n.nspname) || '.' || quote_ident(c.relname), pg_get_indexdef(c.oid) || case when i.indisvalid then '' else ' (BROKEN)' end
    from pg_index i join pg_class c on c.oid = i.indexrelid join pg_namespace n on n.oid = c.relnamespace where ${OURS}` },
  policy: { sql: `select schemaname || '.' || tablename || ': ' || policyname, concat_ws(' ', permissive, cmd, 'to', array_to_string(array(select unnest(roles)::text order by 1), ', '), 'using (' || qual || ')', 'with check (' || with_check || ')')
    from pg_policies where schemaname in ('public', 'storage', 'realtime', 'auth')` },
  trigger: { sql: `select ${table} || ': ' || t.tgname, pg_get_triggerdef(t.oid) || case t.tgenabled when 'O' then '' else ' (switched: ' || t.tgenabled::text || ')' end
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid
    where not t.tgisinternal and (${OURS} or p.pronamespace = 'public'::regnamespace)` },
  function: { sql: `select ${fn}, pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where ${OURS} and p.prokind in ('f', 'p') and ${ownWork('pg_proc', 'p.oid')}` },
  'function owner': { sql: `select ${fn}, pg_get_userbyid(p.proowner) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where ${OURS} and ${ownWork('pg_proc', 'p.oid')}` },
  'who may run': { sql: `select ${fn}, ${access('p.proacl', 'f', 'p.proowner')} from pg_proc p join pg_namespace n on n.oid = p.pronamespace where ${OURS} and ${ownWork('pg_proc', 'p.oid')}` },
  'who may use': { sql: `select ${table}, ${access('c.relacl', 'r', 'c.relowner')} from pg_class c join pg_namespace n on n.oid = c.relnamespace where ${OURS} and c.relkind in ('r', 'p', 'v', 'm')
    union all select ${table}, ${access('c.relacl', 's', 'c.relowner')} from pg_class c join pg_namespace n on n.oid = c.relnamespace where ${OURS} and c.relkind = 'S'
    union all select 'schema public', ${access('n.nspacl', 'n', 'n.nspowner')} from pg_namespace n where ${OURS}` },
  'who may use the column': { sql: `select ${table} || '.' || a.attname, ${access('a.attacl', 'c', 'c.relowner')} from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
    where ${OURS} and a.attacl is not null and not a.attisdropped` },
  'given to new things': { sql: `select pg_get_userbyid(d.defaclrole) || ', ' || coalesce(n.nspname, 'anywhere') || ', ' || d.defaclobjtype::text, ${access('d.defaclacl', 'r', 'd.defaclrole')}
    from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace where n.nspname = 'public' or n.nspname is null` },
  view: { sql: `select ${table}, concat_ws(' ', array_to_string(c.reloptions, ', '), pg_get_viewdef(c.oid)) from pg_class c join pg_namespace n on n.oid = c.relnamespace where ${OURS} and c.relkind in ('v', 'm')` },
  type: { sql: `select n.nspname || '.' || t.typname, coalesce((select string_agg(e.enumlabel, ', ' order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid), format_type(t.typbasetype, t.typtypmod))
    from pg_type t join pg_namespace n on n.oid = t.typnamespace where ${OURS} and t.typtype in ('e', 'd') and ${ownWork('pg_type', 't.oid')}` },
  'live line': { sql: `select pubname || ': ' || schemaname || '.' || tablename, coalesce(rowfilter, 'every row') || ', ' || array_to_string(attnames, ', ') from pg_publication_tables where schemaname = 'public'` },
  'trigger on everything': { sql: `select e.evtname, e.evtevent || ' runs ' || p.proname from pg_event_trigger e join pg_proc p on p.oid = e.evtfoid where p.pronamespace = 'public'::regnamespace` },
  extension: { sql: `select e.extname, 'in ' || n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname <> 'plpgsql'` },
  timer: { needs: 'cron.job', sql: `select coalesce(jobname, 'no name'), schedule || ', ' || case when active then 'on' else 'OFF' end || ', ' || command from cron.job` },
  bucket: { needs: 'storage.buckets', sql: `select b.id, concat_ws(', ', case when b.public then 'public' else 'private' end, coalesce(b.file_size_limit::text, 'any size'), coalesce(array_to_string(b.allowed_mime_types, ' '), 'any kind')) from storage.buckets b` },
};
/** Its answers: one line of JSON each, [kind, name, what it is]. Nothing is on the search path, so every name comes back whole. */
export const ask = (/** @type {string[]} */ kinds) => `set search_path = '';\n${kinds.map((k) => `select json_build_array('${k}', q.a, q.b) from (${KINDS[/** @type {keyof typeof KINDS} */ (k)].sql}) q(a, b);`).join('\n')}`;

/** @typedef {Map<string, { kind: string, name: string, what: string }>} Shape */
/** @param {[string, string, string | null][]} rows @returns {Shape} */
export const shape = (rows) => new Map(rows.map(([kind, name, what]) => [`${kind} ${name}`, { kind, name, what: what ?? '' }]));
/** psql's answer, as a shape. */
export const read = (/** @type {string} */ text) => shape(text.split('\n').filter((l) => l.startsWith('[')).map((l) => JSON.parse(l)));

/** Without what the SQL Editor or a file's line endings add: nothing it does depends on them. */
const ends = (/** @type {string} */ s) => s.replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim();
const spaces = (/** @type {string} */ s) => ends(s).replace(/\s+/g, ' ');
const words = (/** @type {string} */ s) => spaces(ends(s).replace(/^\s*--.*$/gm, ''));

/** How two texts differ, or null when they're the same but for line endings. */
export function how(/** @type {string} */ a, /** @type {string} */ b) {
  if (ends(a) === ends(b)) return null;
  if (spaces(a) === spaces(b)) return 'spacing';
  if (words(a) === words(b)) return 'comments';
  return 'different';
}

/** Made outside the migrations on purpose, and no loss to a database built from them. Said, not counted. */
export const KNOWN = new Map([
  ['trigger on everything ensure_rls', "Supabase's own switch in the dashboard: a new table starts with row security on"],
  ['function public.rls_auto_enable()', 'what that switch runs'],
]);

/** What differs, `copy` being the live site's. @param {Shape} copy @param {Shape} folder */
export function compare(copy, folder) {
  const out = [];
  for (const key of [...new Set([...copy.keys(), ...folder.keys()])].sort()) {
    const a = copy.get(key), b = folder.get(key), { kind, name } = /** @type {{ kind: string, name: string }} */ (a ?? b);
    // A function that's only on one side is one difference, not three.
    if ((kind === 'function owner' || kind === 'who may run') && copy.has(`function ${name}`) !== folder.has(`function ${name}`)) continue;
    const side = KNOWN.has(key) && !b ? 'known' : !b ? 'only on live' : !a ? 'only in the folder' : how(a.what, b.what);
    if (side) out.push({ side, kind, name, live: a?.what, folder: b?.what });
  }
  return out;
}
/** The ones that count: a stray space or comment changes nothing a database does, and a known one was decided. */
export const real = (/** @type {ReturnType<typeof compare>} */ all) => all.filter((d) => !['spacing', 'comments', 'known'].includes(d.side));

/** Where the folder stood when the copy was taken: after the file with the fewest differences; of equals, the last. @param {{ file: string, off: number }[]} steps */
export const standsAt = (steps) => steps.reduce((best, s) => (s.off <= best.off ? s : best));

/** The lines that differ between two texts, a few of each, for a person to read. */
export function lines(/** @type {string} */ a, /** @type {string} */ b, most = 6) {
  const cut = (/** @type {string} */ s) => ends(s).split('\n').map((l) => l.trim()).filter(Boolean), A = cut(a), B = cut(b), inA = new Set(A), inB = new Set(B);
  const show = (/** @type {string} */ sign, /** @type {string[]} */ l) => [...l.slice(0, most).map((x) => `${sign} ${x.slice(0, 200)}`), ...(l.length > most ? [`${sign} ... ${l.length - most} more lines`] : [])];
  return [...show('live  ', A.filter((l) => !inB.has(l))), ...show('folder', B.filter((l) => !inA.has(l)))];
}
