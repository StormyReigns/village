import {
  Backpack, BookOpen, CircleHelp, Flag, Hourglass, House, LayoutGrid, MapPin, Megaphone, Shield, Swords, Trophy, Users,
  Bird, Castle, Compass, Crown, Droplet, Flame, Flower2, Landmark, Lighthouse, Moon, Star, Tent, Wind,
  BadgeCheck, Gem, KeyRound, Package, ScrollText, Sparkles,
  BedDouble, Building2, Mountain, Pickaxe, Skull, Store, TreePalm, Trees, ClipboardList,
  FlaskConical, Gift, Scroll, Wheat, Ghost, Heart, HeartPlus,
  Axe, BowArrow, HandFist, Sun, Sword, WandSparkles,
  Snowflake, Zap, Waves, Leaf, Cross, Biohazard, FlameKindling, BedSingle, MicOff, Shuffle, Droplets, EyeOff, Snail, CircleSlash, ChessKnight, Feather, PawPrint, Bug, Egg, HeartPulse, HeartCrack, Repeat2, Crosshair, Target, Gauge, ShieldPlus, Radius, HandHelping, Footprints, DoorOpen, Hammer, ArrowLeftRight, UserRound, Coins, Lock, Anchor, Sprout, Infinity as InfinityIcon,
  Glasses, Shirt, Table2,
  MessagesSquare, createLucideIcon, type LucideIcon, type LucideProps,
} from 'lucide-react';
import { Piece, pieceHeight } from './Piece';
import { wordColor } from '@/lib/skins';

/** A spear, which Lucide doesn't have, drawn in its style: a shaft corner to corner, a
 *  leaf-shaped head and a small guard. */
const Spear = createLucideIcon('spear', [
  ['path', { d: 'M3 21 13.5 10.5', key: 'shaft' }],
  ['path', { d: 'M13.5 10.5 15 5.5 21 3 18.5 9Z', key: 'head' }],
  ['path', { d: 'm11 8 5 5', key: 'guard' }],
]);

/** A tied ribbon (Lucide's is the awareness one), in the same style: two loops, a knot and two tails. */
const HairBow = createLucideIcon('hair-bow', [
  ['path', { d: 'M10 8.5 4.2 5.2C3.3 4.7 2.5 5.2 2.5 6.2v7.6c0 1 .8 1.5 1.7 1L10 11.5', key: 'left' }],
  ['path', { d: 'm14 8.5 5.8-3.3c.9-.5 1.7 0 1.7 1v7.6c0 1-.8 1.5-1.7 1L14 11.5', key: 'right' }],
  ['path', { d: 'M10 7.5h4v5h-4z', key: 'knot' }],
  ['path', { d: 'm10.5 12.5-3 7', key: 'tail-left' }],
  ['path', { d: 'm13.5 12.5 3 7', key: 'tail-right' }],
]);

// Only the icons blocks, navigation and entry symbols use, so the bundle stays small.
const ICONS: Record<string, LucideIcon> = {
  Backpack, BookOpen, CircleHelp, Flag, Hourglass, House, LayoutGrid, MapPin, Megaphone, Shield, Swords, Trophy, Users,
  Bird, Castle, Compass, Crown, Droplet, Flame, Flower2, Landmark, Lighthouse, Moon, Star, Tent, Wind,
  BadgeCheck, Gem, KeyRound, Package, ScrollText, Sparkles,
  // Places' groups on the World map (src/lib/world-map.ts, groupSymbol).
  BedDouble, Building2, Mountain, Pickaxe, Skull, Store, TreePalm, Trees,
  // The Party Page (the Planner, docs/blocks/planner.md).
  ClipboardList, Table2,
  // A game's forum, in its navigation (docs/forums.md).
  MessagesSquare,
  // Weapon types (docs/blocks/items.md): Sword, Spear, Axe, Bow, Gauntlet, Black and White Magic.
  Axe, BowArrow, HandFist, Spear, Sun, Sword, WandSparkles,
  // Item types (Fortune's Weave): consumables, gifts, spell scrolls, trade goods.
  FlaskConical, Gift, Scroll, Wheat,
  // Collectibles counted on a Checklist board (docs/blocks/checklist.md): hearts, heart containers, ghosts.
  Ghost, Heart, HeartPlus,
  // Symbols and kinds of source (src/lib/symbol-library.ts, docs/blocks/items.md): elements, status effects,
  // "effective against", traits; Shop, Dungeon, Drop, Craft and a game's own.
  Snowflake, Zap, Waves, Leaf, Cross, Biohazard, FlameKindling, BedSingle, MicOff, Shuffle, Droplets, EyeOff, Snail, CircleSlash, ChessKnight, Feather, PawPrint, Bug, Egg, HeartPulse, HeartCrack, Repeat2, Crosshair, Target, Gauge, ShieldPlus, Radius, HandHelping, Footprints, DoorOpen, Hammer, ArrowLeftRight, UserRound, Coins, Lock, Anchor, Sprout, Infinity: InfinityIcon,
  // Things to wear (docs/blocks/items.md): face, chest, ribbons.
  Glasses, HairBow, Shirt,
};

/** Whether a symbol name is one we can draw. */
export const hasIcon = (name?: string) => Boolean(name && ICONS[name]);

export function BlockIcon({ name, ...props }: { name: string } & LucideProps) {
  const Cmp = ICONS[name] ?? CircleHelp;
  return <Cmp aria-hidden="true" {...props} />;
}

/**
 * A Page's symbol in navigation (brand rules in CLAUDE.md): plain in `color`, or inside a
 * piece of that color when it's the Page you're on. Both take the same space, so nothing
 * shifts when the choice moves. `rest`: the plain symbol's color, used exactly as given (the phone's bar has one set for
 * every skin, src/lib/nav-tabs.ts).
 */
export function NavSymbol({ name, color, rest, on, size = 40, cut }: { name: string; color: string; rest?: string; on: boolean; size?: number; /** The Planner's: its things can be held. */ cut?: 'rest' }) {
  const icon = Math.round(size * 0.4);
  if (on) return <Piece size={size} color={color} cut={cut}><BlockIcon name={name} size={icon} strokeWidth={2.4} /></Piece>;
  return (
    <span className="grid shrink-0 place-items-center" style={{ width: size, height: pieceHeight(size), color: rest ?? wordColor(color) }}>
      <BlockIcon name={name} size={icon + 4} />
    </span>
  );
}
