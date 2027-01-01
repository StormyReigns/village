# The smart Home button (working name V-Stick)

**Status:** The Stick, 2026-12-26: a new look, smooth motion, swipe up to search, a new hold menu (own slot, Build 46,
2026-12-25; styled, Build 23; first version, Build 22) · **Code:** `src/components/app/HomeStick.tsx` (the button and
its gestures), `stick.ts` beside it (draws the motion, with `mover.ts`), `HomeOver.tsx` (the search sheet, the hold menu, the whole menu),
`find-data.ts` and `src/app/api/find/[game]` (what the search looks through), `src/lib/app-search.ts` and `Found.tsx` (the
search itself; the game's home and every Page use `PageSearch` from Build 63, docs/app-design.md, which this sheet can take later), `peek-here.ts` (opens a card over the page), `src/lib/home-gesture.ts` (which
gesture a touch was, every threshold), `src/lib/home-motion.ts` (every timing and spring), `src/lib/springs.ts`,
`src/lib/home-side.ts` (left or right), `src/lib/nav-tabs.ts` (the tabs' colors and widths), `src/components/app/AppNav.tsx`
(the bar), `ForumLobe.tsx` (Home's outline and the forum's bubble), `src/lib/haptic.ts` (the tick, shared with holding a chat message, as is the gesture reader: `docs/chat.md`,
"Step 7"), `src/lib/keyboard-stand.ts` (keeps an iPhone's keyboard up), `.hb-*` in `globals.css` and `skins/fantasy.css` (the look),
`src/components/credits/FoundIt.tsx`, `src/components/usePagePath.ts` (where you are, right from the first moment) · **Tests:**
`e2e/home-button.spec.ts`, `e2e/nav.spec.ts`, `e2e/forum-bubble.spec.ts`, `e2e/nav-start.spec.ts`, and beside the code `home-gesture`, `home-motion`, `springs`,
`app-search`, `nav-tabs` and `rules` (`.test.ts`)

## What it is

Inside a game app, one round button at the bottom bar's right end (or left, the player's choice), in a slot of its own
("The bar", below). It reads four gestures:

| Gesture | Opens |
| --- | --- |
| Tap | The game's home, as a step in history: Back returns to the same Page and scroll spot. |
| Swipe up | **Search**, over the page you're on, with the keyboard up. What you pick opens as a card over that page; closing it, you're where you were. |
| Hold | **Quick actions** for this page: add, updates waiting, the Look, your other games, this button's side. Slide onto one and let go, or let go and tap. |
| Swipe down | The game's Builders page (`/g/<game>/credits`). Meant to feel like a small secret, so it has no arrow. |

**Why these** (Matt, 2026-12-26: "what are the most helpful things a smart button could support?"). The moment is a player
mid-game, phone in one hand, who wants one fact. Search is what they reach for most and it was only on the game's home. The
hold menu is for the second thing: "this is missing", "is that update right?", "I'm playing another game now". Left out: Back (the
phone's own edge swipe does it) and builder tools (they're in the whole menu, for a mouse or keyboard, and one tap away in
the top bar's Workshop). A sideways swipe, to the last card you opened, is for later; there's no side arrow until it does something.

**Taps:** a fact, from any Page: swipe, type, tap (3, was 4 by way of the game's home). Adding to this Page: hold and slide (1).
Another look or game: hold and slide, then tap (2).

## The bar (Build 46)

Matt, 2026-12-25: "I'm still not sold on the home button design. The elements are right but it looks awkwardly placed." Home
stood half above the bar in a raised notch and covered the last tab, and only the current tab had color. Now:

- **Two parts.** The tabs, then Home's slot, at the end the Left/Right setting says. What parts them is Home's own outline ("The Forum
  bubble", below; a straight divider before Build 89). In Pixel it's a wooden post.
- **Home has room** (Matt, 2026-12-26: "not so close to the right edge", for an easy reach and for smarter gestures later;
  "as long as 3.5-4.5 buttons are visible"). The slot is 112 px (64 before): the stick is as tall as a tab, its middle 43.5 px in
  from the edge (56 before Build 89, 32 before Build 46). Everything inside the outline by the stick can be tapped, 84 px wide; in Pixel the whole slot. On a very
  small phone (320 px) the slot gives way, so three and a half tabs always show (`tabsRoom`, `--tabs-room`).
- **Half a tab says there's more.** The area shows whole tabs and exactly half of the next (three and a half on phones up
  to about 425 px, four and a half on wider ones), no fade, wherever the row comes to rest. A tab is never narrower than the row's longest label needs, so
  every label shows whole; a long one ("Last chances") is set a little smaller. Once every tab fits, there's one still row. In Clean and Fantasy the row
  runs on 72 px under Home's outline, so what the outline leaves free shows more of that tab, and it can be tapped there; Pixel's post cuts it hard.
- **It still goes round and round** (Matt kept that on 2026-11-20), now with no line where it joins. On the game's home it
  starts at the first Page; on a Page, that Page takes the middle place.
- **A color for each tab.** One Village set for every game and skin (`NAV_COLOR`): the Page colors' hues, a bit muted, all at
  one lightness that reads on white, parchment and dark glass (3:1 or more, checked in the test). The tab you're on wears
  the Page's gem in its full color, and pressing it again goes to the Page's top (2026-12-31). The words stay in the skin's own ink: near-white in Fantasy, dark on Clean and Pixel's
  light tiles, where white couldn't be read.

| Tab | Color | Pages today |
| --- | --- | --- |
| berry | `#c24d63` | Units; Collect |
| slate | `#697687` | Party |
| indigo | `#5b6dcf` | Classes |
| sun | `#ad6134` | Items |
| plum | `#8162ca` | Last chances; People |
| sky | `#4176be` | Story; Dungeons |
| teal | `#218187` | World |
| leaf | `#34844e` | Guides |

- **Per skin, only the tile, Home's materials and the outline change** (`.nav-tile`, `--hb-*`, `--lobe-*`; Pixel's post is `--nav-post`,
  `--nav-edge` and `--nav-cast`): Clean has a hairline and a soft shadow on the tabs passing under it (Matt, 2026-12-26, after Pixel's);
  Pixel a wooden post that casts one hard shadow; Fantasy dark glass edged in gold leaf.

## The Forum bubble (Build 89)

Matt, 2026-12-31, picked from three rounds of pictures. The Forum was the last tab of a row that goes round and round, so the way to the
chats was often out of sight. Now it has one place.

- **The header's green chat bubble, in a lobe of Home's own outline**: 29 px wide, its middle on that outline's top line, 93 px in from Home's edge of
  the screen, on the game's home, every Page and the forums. It stands 28 px above the tabs' line (19 before 2027-01-01). The outline runs 13 px off the stick and eases
  back into the top line over 40 px. Home on the left turns it all round.
- **Home's whole end is 8.5 px higher than the tabs** (Matt, 2027-01-01): the stick, the outline, the bubble and Pixel's tile, so the stick's middle is level with the middle of the tabs' symbols, not of symbol and word. One number, `--rise` in
  globals.css (5.5 on a 320 px phone, whose stick is smaller). In Pixel that end of the shelf is a taller block of the same wood. Under the stick a low tap is still Home's.
- **The bubble's tail points to Home**, on either side; the header's keeps pointing at the "e". `TAIL` in `ForumLobe.tsx` turns it back.
- **Fantasy** has the same outline in its dark glass and gold leaf. **Pixel** has a small parchment tile up on the joystick's corner instead, wood
  showing all round the joystick, 33 px above the tabs' line.
- **On it ride** the number of what's new for you (and a moderator's reports, in red) and the dot while someone's talking there (docs/forums.md).
- **On the forum** it's a white bubble in a green gem (`CHAT_GREEN`), as a Page's tab gets its gem, and no tab is lit. A tap then goes to the top.
- **A tap only**, on a 44 px circle of its own, clear of the stick's. A gesture belongs to where the finger lands: one that starts on the
  bubble never reaches Home, and one that starts on Home can pass over the bubble. What's left of the outline takes a touch and does
  nothing, so a tab hidden under it is never opened by mistake.
- **The chip and the hold menu** open above it (34 and 36 px over Home's end), so neither covers it.
- **Gone for it**: the Forum tab, in all seven copies of the row, and its word; the divider beside Home in Clean and Fantasy, and the shadow
  strip that went with Clean's. The Pages' row is one tab shorter, so each Page comes round sooner.
- **On an iPhone with a home bar** the outline goes on down past the stick, in a soft bend.

## The look (the Stick, 2026-12-26)

Matt, 2026-12-26: "Overall look isn't clear that it's a smart button. I wonder if a subtle arrow or chevron on any side of it
could help, and maybe a more 3D shape?" Of three looks tried on a private page he picked this one: a gamepad's thumbstick,
which every player already knows can be pressed, held and pushed.

- **A round cap in a well**, as tall as a tab. On the cap: a small arrow up, the logo's house (Build 54, `src/lib/logo-house.ts`; it had a yellow flag), "Home". The one
  arrow is for the one swipe worth teaching. Depth is light and shade only, never 3D (CLAUDE.md, Layers).
- **Per skin** (`--hb-*` in `globals.css` and `fantasy.css`): Clean, a dark cap in a pale well; Pixel, a brass cap in a dark wooden
  well, round in big pixels, with hard blocks of light and shade; Fantasy, an orb of violet glass in a gold ring.
- **Its words read** at better than 7:1 on every cap (checked in `nav.spec.ts`).

## Motion

- **Press:** the cap sinks a little (5%).
- **Drag:** it follows like a rubber band (62% of the way at first, never more than 12 px), what's on it goes a bit further
  and its shine the other way, so it reads as tipping. Up, the arrow sharpens and the search sheet comes up behind the finger;
  pull back and it goes down again. After 14 px a chip above the bar says what letting go would do ("Search", "Builders"); it
  turns yellow, with a light tick, once it would.
- **Hold:** after 120 ms yellow fills in behind the cap; at 450 ms the menu grows out of the button. The choice under a held
  finger turns yellow, with a tick.
- **Let go:** everything settles on a spring and keeps the speed the finger had, so a fast swipe lands fast.
- **Idle hint:** after 6 seconds with no touch, scroll or key, it quietly shows one gesture this device hasn't used yet: the
  arrow hops twice ("Swipe up to search"), yellow fills in ("Hold for quick actions"), or it dips ("Swipe down for the
  builders"). They take turns; one is never shown again once used. At most once a page visit and a minute apart, never with
  anything open, and gone the moment anything happens.
- **Reduced motion:** nothing moves and there's no idle hint; the sheet and menu are simply there. The chip still says which way.

### Why it was choppy, and the rules that keep it smooth

Measured on the Units Page with the computer slowed four times, about a mid-range phone: a swipe up dropped 7 pictures with the
finger down and 11 after lifting; a hold dropped 22. Now:

| | Before | Now |
| --- | --- | --- |
| Swipe up, finger down | 7 dropped | 0 |
| Swipe up, after lifting | 11 dropped (117 ms at worst) | 0 |
| The first hold | 22 dropped (301 ms at worst) | 0 or 1 (33 ms at worst) |

1. **No rule may ask `:has()` about an inline style** (`src/lib/rules.test.ts`). Nine rules asked "is this screen hidden?" that way,
   so each time any script moved anything the browser rechecked the whole page: 10 to 15 ms, of the 16 there are per picture.
   This slowed everything that moves, not just this button. A screen Next has put away now carries `data-away` (`AwayMark`).
2. **What follows a finger is drawn by `stick.ts`**, once per picture, with nothing written to an element's style and nothing
   through React.
3. **What it opens is already in the page**, hidden, once the page has settled; the page behind is held still only after the
   sheet has come to rest. The old sheet was built at the moment of letting go. Hidden, the search isn't a dialog: a card's
   arrow keys, the video dock and the maps ask the page which dialog is on top.
4. **Drawn once ahead of time.** A shadow and a dim a phone has never drawn cost it several pictures the first time (all of it on
   the graphics chip). So once they're in the page they're drawn for a moment, too faint to see (`warm` in `stick.ts`).
5. **No blur behind the bar:** the browser redrew it for each picture.

## Search

- Looks through every entry in the game, forgiving a typo and a half-remembered name, the same search as on the game's home
  (`findIn`). An entry from another route is found too and says so ("Flame Lord: Leda only"); spoilers only by count.
- Before typing: what you opened lately on this device (6 at most).
- The game's entries come in one light file (`/api/find/<game>`, about 30 KB for Fortune's Weave), asked for as the finger
  first pulls up and kept 10 minutes. If it can't load it says so, with "Try again".
- **It's a step in history:** the phone's Back closes it. Picking something takes that step's place, so Back from the card is the
  page you were on. It also closes by pulling its top down, by "Close", by a tap beside it and by Escape.
- **On the forum** there's no card to open over the page, so a result goes to its Page.
- **The keyboard:** an iPhone brings it up only for a box focused in the touch itself, so the box is focused as the finger lifts
  (a stand-in holds the keyboard if the sheet isn't there yet).

## Quick actions (hold)

Nearest the thumb is the most used, so the list runs from the bottom up:

1. **Add to <Block>**: the Block's own "+", so its sheet opens over the app. Three or more Blocks share one row, "Add to <Page>", that
   opens a list. Not on the game's home or the forum.
2. **N updates waiting**, "Tell us if they look right": the Page's fixes waiting for votes, in the Workshop. Not shown when there
   are none. On the game's home it's there without a number (counting would ask about every Block).
3. **Look: Clean**: the skins, in the same menu, which stays open while you try them (docs/skins.md).
4. **Switch game**: up to four other games, the ones opened lately on this device first, then all games (the front page).
5. **Move this button left / right**: at once.

Matt, 2026-12-30: the Look, the side and the games came here from the header's game name; the route, "Talk about" and "Share" left. A Page's Blocks have
their own Share, the forum's bubble is one tap away, and the route is picked on the Page itself.

## Left or right (Build 23)

Right by default on phones. The button's own menu (hold, or right-click or "…") has "Move this button left" or "right". Saved on the device
(`village:home-side`) and, when signed in, on the account in the sign-in's own settings (Supabase user metadata,
`home_side`), so no database change was needed; a signed-in player's account choice wins when they open the app on
another phone. The bar carries it as `data-home-side` and CSS places the button (the tabs reflow around it); a tiny script
in the server's HTML sets it before the bar is drawn, so it never jumps.

## The secret page (Build 23)

Swipe down opens the game's Builders page, polished as a small reward for finding it: a header lit warm (a glow of the
sun color; Fantasy gilds it as a window) with "The builders' corner", the count of builders, changes live and creators;
This week's Market Day thanks; everyone who built it, each with a few of the entries they built (added first, then fixed,
linked); the creators credited; and a closing "Your name could be here" with Help build it. Real data only.
The first time a swipe down opens it on a device, a warm note says "You found it." (fades in, goes after 6 seconds or on
its ×), then never again (`village:found-builders`). Opening it any other way doesn't spend it.

## Thresholds (all in `GESTURE`, `src/lib/home-gesture.ts`)

- **Tap:** lifts within 250 ms and never strays 8 px from where it landed. Once a drag has started it's never a tap,
  even if the finger comes back.
- **Swipe:** at least 40 px up or down, mostly upright (sideways travel at most 62% of the upright travel, about 32°: a thumb
  swings in an arc). Or a quick flick up of 18 px or more. Decided when the finger lifts, so pulling back before lifting
  cancels it, even from past 40 px. Shorter, slower drags do nothing.
- **Hold:** 450 ms within 8 px, with a light tick (Android's vibration; on an iPhone, iOS 18's switch trick, which may
  not fire outside a tap). Moving or the page scrolling cancels it. Then a finger that has slid 14 px or more
  picks the choice it lifts on; anywhere else, the menu stays open to tap.
- **Page still gliding:** a touch that lands within 150 ms of the page's last scroll only stops the page (it's never a
  tap, swipe or hold).

## How it reads a finger

Touch events, not pointers: on an iPhone Safari cancels the pointer of a touch that lands while the page glides (the
same reason as `useTrayDrag.ts`). Each is timed by when it happened, not when a busy page got to it. The touch is claimed as it lands (`preventDefault`), so the page doesn't scroll under
it, no click or long-press callout follows, and a glide stops (`stopGlide`). The button has `touch-action: none` and
sits above the iPhone's home-indicator area (the bar's `safe-area-inset-bottom` padding), so the system swipe never
fights it.

## Mouse, keyboard and screen readers

- A click (mouse, Enter, Space, a screen reader's activate) is the tap.
- Right-click, or a small "…" that shows when focused (or pointed at with a mouse), opens the whole menu: the game's
  home, Search, the quick actions, the Page in the Workshop, and Builders and supporters. The "…" is never in a finger's way (no
  pointer events until focused).
- On computers the forum is the sidebar's first tile, as big as a Page's, with the same green bubble, number and live dot (Matt, 2026-12-30; a
  small link beside Workshop before).
- On computers the sidebar's "App home" carries the same menu (right-click or its "…"); it stays a link.
- The button is a real `<button>` labelled "Home", described by a hint naming the gestures and the menu.
- On a computer the search opens in the middle of the screen, with the same box and list.

## Known gaps

- **Tabs inside a Page** (a sort, a view mode) are view settings and reset when you leave a Page (CLAUDE.md, "View
  settings"), so Back after a tap restores the Page and scroll but not those.
- **First visit to the game's home** from far down a Page lands partway down (369 px in a test), because the home page
  fills in above where you're looking. The game-name link in the top bar does the same; it's older than this button.
- **Letting go of the hold menu** still drops up to four pictures on the slowed phone (83 ms at worst), while the menu is already open.
- **To check on a real iPhone:** that the keyboard comes up with the swipe, and that a swipe down doesn't set off Reachability
  (Apple's own swipe down at the very bottom of the screen) for someone who has it on.
- **Supporters:** the menu says "Builders and supporters", but there's no supporters data yet, so the page shows builders,
  Market Day thanks and creators only. A supporters list needs a database change (ask Matt first).
- **"You found it"** is once per device, not per account.
- The hold menu isn't a step in history: the phone's Back leaves the page instead of closing it.
- **Later:** a sideways swipe, back to the last card you opened (Matt, 2026-12-26: "Sideways swipe waits").
