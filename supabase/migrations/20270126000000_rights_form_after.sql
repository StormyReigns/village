-- RUN ONLY AFTER THE SITE WITH THE NEW FORM IS LIVE. Run sooner, visitors can't send the rights form until it is.
-- To be sure: signed out, open /concern on the live site. The new form has a small check by Cloudflare above Send.
--
-- The rights form, part two (docs/staff.md, "Concerns"). Run after 20270125000000, in the SQL Editor as usual. Safe to run twice.
-- A visitor's form now goes through the site's own server (send_rights_form), so visitors no longer call raise_rights_concern themselves.
-- Someone signed in still does. It changes nothing else, and nothing that was sent.
--
-- To undo it: grant execute on function public.raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint) to anon;

begin;

do $$
begin
  if to_regprocedure('public.send_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, text, boolean)') is null then
    raise exception 'Run 20270125000000_rights_form.sql first.';
  end if;
end $$;

revoke execute on function public.raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint) from public, anon;
grant execute on function public.raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint) to authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  not has_function_privilege('anon', 'public.raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint)', 'execute')      as visitors_go_through_the_site,
  has_function_privilege('authenticated', 'public.raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint)', 'execute') as signed_in_as_before,
  coalesce((select has_function_privilege(r.oid, 'public.send_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, text, boolean)', 'execute') from pg_roles r where r.rolname = 'service_role'), true) as the_server_can_send_it;
