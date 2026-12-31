// Puts the live database's password into .env.live, for `npm run backup:live` (Build 76, docs/backups.md).
// Run it yourself: `node scripts/set-db-password.mjs`. It asks for the password, shows nothing while you paste,
// and rewrites only the SUPABASE_DB_URL line. The password never appears on screen and never leaves this PC.
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const FILE = new URL('../.env.live', import.meta.url);
const LINE = /^SUPABASE_DB_URL=postgresql:\/\/(postgres\.[a-z0-9]+):.*@([^@\s]+)$/m;

const text = readFileSync(FILE, 'utf8');
const found = LINE.exec(text);
if (!found) {
  console.error('There is no SUPABASE_DB_URL line in .env.live to fill in. Ask the manager chat to add it.');
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let quiet = false;
// Nothing typed or pasted is echoed.
rl._writeToOutput = (s) => { if (!quiet) rl.output.write(s); };
rl.question('Paste the database password, then press Enter (nothing will show): ', (answer) => {
  rl.output.write('\n');
  rl.close();
  const password = answer.trim();
  if (!password) { console.error('Nothing was pasted. Nothing was changed.'); process.exit(1); }
  if (/^postgres(ql)?:\/\//.test(password) || password.includes('YOUR-')) {
    console.error('That looks like the whole address, not the password. Nothing was changed.\nIn the dashboard: Reset database password, Generate a password, Copy. Then run this again.');
    process.exit(1);
  }
  const line = `SUPABASE_DB_URL=postgresql://${found[1]}:${encodeURIComponent(password)}@${found[2]}`;
  writeFileSync(FILE, text.replace(LINE, () => line));
  console.log(`Saved (${password.length} characters). Tell the manager chat it's done.`);
});
quiet = true;
