import { test, expect } from '@playwright/test';
import { fakeSignIn, json, supabaseUrl, watch } from './helpers';

// One name each (docs/staff.md, "Names"). Which names are free is the database's to say, checked in
// supabase/tests/one-name-each-check.mjs; the stand-in here answers as it does.
const ME = '99999999-9999-4999-8999-999999999999';

test('someone with no name yet sees what others see, and a taken name says what to do', async ({ page }) => {
  const errors = watch(page), row = { id: ME, username: 'villager_99999999', display_name: null as string | null, is_founder: false, created_at: new Date().toISOString() };
  const sent: unknown[] = [];
  // Discord calls them something nobody here sees.
  await fakeSignIn(page, 1, ME, { full_name: 'Moderator' });
  await page.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => {
    if (r.request().method() !== 'PATCH') return json(r, r.request().headers().accept?.includes('vnd.pgrst.object') ? row : [row]);
    const a = r.request().postDataJSON() as { display_name: string; username: string };
    sent.push(a);
    if (a.display_name === 'Kestrel') return json(r, { code: 'P0001', message: 'Another villager goes by that name. Add something to make it yours.' }, 400);
    Object.assign(row, a);
    return r.fulfill({ status: 204 });
  });
  await page.goto('/me');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('villager_99999999');
  await expect(page.getByText('Right now others see you as villager_99999999.')).toBeVisible();
  const name = page.getByLabel('Name', { exact: true });
  await expect(name).toHaveValue('');
  await name.fill('Kestrel');
  await page.getByPlaceholder('lettuce_lena').fill('kestrel_oot');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Another villager goes by that name. Add something to make it yours.')).toBeVisible();
  // What they typed is still there to add to.
  await expect(name).toHaveValue('Kestrel');
  await name.fill('Kestrel of Hyrule');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kestrel of Hyrule');
  expect(sent).toEqual([{ display_name: 'Kestrel', username: 'kestrel_oot' }, { display_name: 'Kestrel of Hyrule', username: 'kestrel_oot' }]);
  // The refused save is the browser's own line in the console.
  expect(errors.filter((e) => !/400/.test(e))).toEqual([]);
});

test('someone who joined as "Alex 2" changes only the name, and the username stays', async ({ page }) => {
  const errors = watch(page), row = { id: ME, username: 'villager_99999999', display_name: 'Alex 2', is_founder: false, created_at: new Date().toISOString() };
  const sent: unknown[] = [];
  await fakeSignIn(page, 1, ME);
  await page.route(`${supabaseUrl()}/rest/v1/profiles*`, (r) => {
    if (r.request().method() !== 'PATCH') return json(r, r.request().headers().accept?.includes('vnd.pgrst.object') ? row : [row]);
    sent.push(r.request().postDataJSON());
    Object.assign(row, r.request().postDataJSON());
    return r.fulfill({ status: 204 });
  });
  await page.goto('/me');
  await expect(page.getByPlaceholder('lettuce_lena')).toHaveValue('villager_99999999');
  await page.getByLabel('Name', { exact: true }).fill('Alex of Hyrule');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alex of Hyrule');
  expect(sent).toEqual([{ display_name: 'Alex of Hyrule' }]);
  expect(errors).toEqual([]);
});
