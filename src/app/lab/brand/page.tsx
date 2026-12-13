import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ArrowLeft, Backpack, BookOpen, Check, Flag, Hourglass, House, MapPin, Plus, Users, type LucideIcon, Shield } from 'lucide-react';
import { PIXEL_MASKS, Piece, pieceHeight } from '@/components/Piece';
import { Wordmark } from '@/components/Logo';
import { BuilderName, BuiltByLine } from '@/components/BuilderName';
import type { CreditPerson } from '@/lib/builder-credit';

export const metadata: Metadata = { title: 'Brand samples', robots: { index: false } };

// A design playground for the piece (rules in CLAUDE.md, "Brand rules"), so it can be
// checked at every size before the rest of the site uses it. Not linked from the site.
// Ink and signal yellow are written out until they become site colors.

const INK = '#15171c';
const SIGNAL = '#FFC53D';
const SIZES = [260, 160, 96, 48, 32, 24, 16];

const PAGES: { title: string; tint: string; Icon: LucideIcon }[] = [
  { title: 'Units', tint: 'berry', Icon: Users },
  { title: 'Classes', tint: 'indigo', Icon: Shield },
  { title: 'Items', tint: 'sun', Icon: Backpack },
  { title: 'Last chances', tint: 'plum', Icon: Hourglass },
  { title: 'Story', tint: 'sky', Icon: Flag },
  { title: 'World', tint: 'teal', Icon: MapPin },
  { title: 'Guides', tint: 'leaf', Icon: BookOpen },
];

const UNITS = ['Leda', 'Buccar', 'Sirocco', 'Mu', 'Olympia', 'Maria'];
const TABS: { label: string; color: string; Icon: LucideIcon; on?: boolean }[] = [
  { label: 'Home', color: INK, Icon: House },
  { label: 'Units', color: 'var(--berry)', Icon: Users, on: true },
  { label: 'Items', color: 'var(--sun)', Icon: Backpack },
  { label: 'Missables', color: 'var(--plum)', Icon: Hourglass },
];

// Made-up builders for the credit sample: a numbered Keeper, a new Builder, the Founder, a Villager (no title).
const SAMPLE_BUILDERS: CreditPerson[] = [
  { name: 'Kai', rank: { changes: 52, founding: 12 } },
  { name: 'Ben', rank: { changes: 2, founding: 87 } },
  { name: 'Matt', rank: { changes: 537, founder: true } },
  { name: 'Ana', rank: { changes: 0 } },
];

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-xl font-extrabold">{title}</h2>
        <p className="text-sm text-muted">{note}</p>
      </div>
      {children}
    </section>
  );
}

/** An entry: initials in the piece, the name underneath. */
function Entry({ name, color, size = 120 }: { name: string; color: string; size?: number }) {
  return (
    <figure className="flex flex-col items-center gap-1">
      <Piece size={size} color={color}>{name.slice(0, 2)}</Piece>
      <figcaption className="text-sm font-bold">{name}</figcaption>
    </figure>
  );
}

export default function BrandLab() {
  // Only on our own computers while building; the live site says it doesn't exist.
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-6 sm:px-6">
      <header className="flex items-center gap-3">
        <Link href="/" aria-label="Village square" className="grid size-9 place-items-center rounded-full bg-card ring-1 ring-line hover:ring-ink">
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Lab</p>
          <h1 className="text-2xl font-extrabold">The piece</h1>
        </div>
      </header>

      <Section title="Logo" note="A piece with nothing on it has the word village cut out, slice and all, beside the wordmark.">
        <div className="flex flex-wrap items-center gap-6 rounded-2xl p-6 text-white" style={{ background: INK }}>
          <Piece size={96} color={SIGNAL} />
          <Wordmark className="text-[72px]" />
        </div>
        <div className="flex flex-wrap items-center gap-6 rounded-2xl bg-card p-6 ring-1 ring-line">
          <Piece size={64} color={INK} />
          <Wordmark className="text-[48px]" />
        </div>
      </Section>

      <Section title="Every size" note="One shape, only scaled. Under 64px the cutout is just its v.">
        <div className="flex flex-wrap items-end gap-6 rounded-2xl bg-card p-6 ring-1 ring-line">
          {SIZES.map((s) => <Piece key={s} size={s} color={INK} label={`${s} pixels wide`} />)}
        </div>
        <div className="flex flex-wrap items-end gap-6 rounded-2xl p-6" style={{ background: INK }}>
          {SIZES.map((s) => <Piece key={s} size={s} color={SIGNAL} />)}
        </div>
      </Section>

      <Section title="One color per Page" note="Each Page's symbol sits in a piece of its color. These are today's colors; step 3 deepens them.">
        <div className="flex flex-wrap gap-6 rounded-2xl bg-card p-6 ring-1 ring-line">
          {PAGES.map(({ title, tint, Icon }) => (
            <figure key={title} className="flex w-28 flex-col items-center gap-1 text-center">
              <Piece size={96} color={`var(--${tint})`}><Icon size={22} strokeWidth={2.4} aria-hidden="true" /></Piece>
              <figcaption className="text-sm font-bold leading-tight">{title}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Entries" note="Initials in the piece; the name underneath. A clear gap between pieces.">
        <div className="flex flex-wrap gap-x-3 gap-y-4 rounded-2xl p-6" style={{ background: 'var(--berry-soft)' }}>
          {UNITS.map((u) => <Entry key={u} name={u} color="var(--berry)" />)}
        </div>
      </Section>

      <Section title="Navigation" note="A symbol per Page; only the current one sits in a piece.">
        <nav aria-label="Sample tabs" className="grid max-w-md grid-cols-4 rounded-2xl bg-card px-2 pb-3 pt-2 ring-1 ring-line">
          {TABS.map(({ label, color, Icon, on }) => (
            <span key={label} className={`flex flex-col items-center gap-1 text-xs font-bold ${on ? 'text-ink' : 'text-muted'}`}>
              {on
                ? <Piece size={46} color={color}><Icon size={16} strokeWidth={2.4} aria-hidden="true" /></Piece>
                : <span className="grid place-items-center" style={{ color, height: pieceHeight(46) }}><Icon size={20} aria-hidden="true" /></span>}
              {label}
            </span>
          ))}
        </nav>
      </Section>

      <Section title="Built, and not built yet" note="Solid is in the app. The pink and violet split outline is an empty slot, an unticked box, or something to add.">
        <div className="flex flex-wrap items-center gap-8 rounded-2xl bg-card p-6 ring-1 ring-line">
          <span className="flex items-center gap-3 text-sm font-bold">
            <Piece size={46} color="var(--plum)" label="Done"><Check size={16} strokeWidth={3} /></Piece> Done
          </span>
          <span className="flex items-center gap-3 text-sm font-bold">
            <Piece size={46} outline ink={INK} label="Not done" /> Not done
          </span>
          <Entry name="Glirmosa" color="var(--leaf)" />
          <figure className="flex flex-col items-center gap-1">
            <Piece size={120} outline ink={INK}><Plus size={22} strokeWidth={2.6} aria-hidden="true" /></Piece>
            <figcaption className="text-sm font-bold">Add an item</figcaption>
          </figure>
        </div>
        <div className="flex flex-wrap items-center gap-8 rounded-2xl p-6" style={{ background: INK }}>
          <Piece size={160} color="var(--berry)" />
          <Piece size={160} color="var(--sun)" />
          <Piece size={160} outline ink="#fff" />
        </div>
      </Section>

      <Section title="Pixel skin" note="The same piece on a pixel grid (docs/skins.md): 16 pixels wide under 40px, 24 under 100px, 32 above. A blank piece has a pixel v cut out; the split outline's copies sit one pixel to each side.">
        <div data-skin="pixel" style={PIXEL_MASKS as React.CSSProperties} className="grid gap-4 p-4">
          <div className="flex flex-wrap items-end gap-6 bg-card p-6 ring-1 ring-line">
            {SIZES.map((s) => <Piece key={s} size={s} color={INK} label={`${s} pixels wide, pixel skin`} />)}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-4 p-6" style={{ background: 'var(--berry-soft)' }}>
            {UNITS.map((u) => <Entry key={u} name={u} color="var(--berry)" size={96} />)}
          </div>
          <div className="flex flex-wrap items-center gap-8 bg-card p-6 ring-1 ring-line">
            <Piece size={46} color="var(--plum)" label="Done"><Check size={16} strokeWidth={3} /></Piece>
            <Piece size={46} outline ink={INK} label="Not done" />
            <Piece size={120} outline ink={INK}><Plus size={22} strokeWidth={2.6} aria-hidden="true" /></Piece>
            <button type="button" className="btn-primary px-4 py-2 text-sm font-bold">Main button</button>
          </div>
        </div>
      </Section>

      <Section title="Builder credit" note="BuilderName (docs/rewards.md): the name, the title as a pill, the Founding Builder number as a badge, each with a tooltip. A Villager shows just their name. Made-up builders, in each skin.">
        {(['clean', 'pixel', 'fantasy'] as const).map((skin) => (
          <div key={skin} data-skin={skin === 'clean' ? undefined : skin} className="app-block grid gap-2 rounded-2xl bg-card p-4 ring-1 ring-line">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">{skin}</p>
            <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">{SAMPLE_BUILDERS.map((b) => <BuilderName key={b.name} person={b} />)}</p>
            <BuiltByLine people={SAMPLE_BUILDERS} total={9} moreHref="#" />
          </div>
        ))}
      </Section>
    </main>
  );
}
