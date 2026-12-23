# The smart Home button (working name V-Stick)

**Status:** Styled, Build 23, 2026-12-21 (working version Build 22) · **Code:** `src/components/app/HomeStick.tsx`
(the button and its menus), `src/components/app/HomeTools.tsx` (the swipe-up sheet), `src/lib/home-gesture.ts` (which
gesture a touch was, every threshold), `src/lib/home-motion.ts` (every timing and distance of its motion),
`src/lib/home-side.ts` (left or right), `src/lib/haptic.ts` (the tick, shared with holding a chat message, as is the gesture reader: `docs/chat.md`, "Step 7"), `.hb-*` in `globals.css` and `skins/fantasy.css` (the look),
`src/components/credits/FoundIt.tsx`, `src/components/usePagePath.ts` (where you are, right from the first moment) · **Tests:** `e2e/home-button.spec.ts`, `e2e/nav-start.spec.ts`, `src/lib/home-gesture.test.ts`,
`src/lib/home-motion.test.ts`

## What it is

Inside a game app, the bottom bar's Home tab became one button at the bar's right (or left, the player's choice), a
little larger than the bar and sitting over its top edge (Matt, 2026-12-16 and 2026-12-20). It reads four gestures:

| Gesture | Opens |
| --- | --- |
| Tap | The game's home, as a step in history: Back returns to the same Page and scroll spot. |
| Swipe up | Builder tools for the Page you're on: the Page in the Workshop, its fixes waiting for votes (Build 14's data, `useWaitingTotal` in `waiting.ts`), "Add to" each Block (the Block's own "+", so the add sheet opens over the app), and Discussion (the Workshop's chat on that Page). On the game's home: the Workshop and its chat. |
| Swipe down | The game's Builders page (`/g/<game>/credits`, from Build 7: Market Day thanks, everyone who built it, creators). Meant to feel like a small secret. |
| Hold | Page tools: Back, Discussion, Share, in the chat's message-menu look (`Popover` and `MenuItem`). |

The old idea of pulling down to scroll the page is dropped. Build 23's idle hint is the only teaching.

## The look (Build 23)

Matt's notes from trying Build 22 on his phone (2026-12-21): he liked that it pops out of the bar but wanted it more
connected to it; it should feel animated with his touch; and a little idle animation could show what it does. No
threshold changes.

- **Joined to the bar:** the key sits in a bump of the bar's own material: the bar's fill and its top line rise around it
  (an SVG drawn behind the key, smooth, or stepped in whole pixels for Pixel), so it pops out and still belongs to it.
- **The key:** a raised square with the logo's house and yellow flag and "Home" under it. Clean: ink with a soft shadow
  and a darker lip. Pixel: a parchment slot edged in dark wood with a foot it presses down into, the label in Pixelify.
  Fantasy: obsidian edged in gold with a faint glow, the label in Cinzel. Each skin sets it through `--hb-*` variables
  from its own tokens; the game's shade sets its corners.
- **With a finger:** it sinks a little on press. Dragging, it follows the finger like a rubber band (40% of the way, never
  more than 14 px) and what's inside leans further, so it reads as tipping toward the swipe. No 3D (CLAUDE.md, Layers:
  no 3D on touch). Past halfway to a swipe a chip beside it, on the tabs' side, says which way ("↑ Builder tools",
  "↓ Builders") in quiet gray; once letting go would act it turns yellow, with a light tick. Holding, a yellow ring fills
  around it clockwise (from 110 ms, so a tap never flashes it) and the menu opens as it closes.
- **Idle hint:** after 6 seconds with no touch, scroll or key, the key quietly shows one gesture this device hasn't used
  yet: it rises with "Builder tools" beside it, fills its ring with "Hold for page tools", or dips with "Builders". They
  take turns; one is never shown again once used. At most once a page visit and a minute apart, never with a menu or
  sheet open, and gone the moment anything happens.
- **Motion:** calm (the header animation felt too exciting): one soft ease with no overshoot, 110 ms press, 280 ms settle,
  240 ms sheet, 170 ms menu. All in `HOME_MOTION`, written once into the page as `--hm-*` CSS variables.
- **Reduced motion:** nothing moves: the key stays still under the finger, no ring, no idle hint, the sheet and menu
  appear in place. The swipe chips still show which way.

## Left or right (Build 23)

Right by default on phones. The Look menu (the chevron by the game's name) has "Home button: Left / Right" on phones,
and the button's own menu (right-click or "…") has "Move this button to the left/right". Saved on the device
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
- **Swipe:** at least 40 px up or down, mostly upright (sideways travel at most half the upright travel, about 27°).
  Decided when the finger lifts, so pulling back before lifting cancels it. Shorter drags do nothing.
- **Hold:** 450 ms within 8 px, with a light tick (Android's vibration; on an iPhone, iOS 18's switch trick, which may
  not fire outside a tap). Moving or the page scrolling cancels it. The lift after a hold does nothing more.
- **Page still gliding:** a touch that lands within 150 ms of the page's last scroll only stops the page (it's never a
  tap, swipe or hold).

## How it reads a finger

Touch events, not pointers: on an iPhone Safari cancels the pointer of a touch that lands while the page glides (the
same reason as `useTrayDrag.ts`). The touch is claimed as it lands (`preventDefault`), so the page doesn't scroll under
it, no click or long-press callout follows, and a glide stops (`stopGlide`). The button has `touch-action: none` and
sits above the iPhone's home-indicator area (the bar's `safe-area-inset-bottom` padding), so the system swipe never
fights it.

## Mouse, keyboard and screen readers

- A click (mouse, Enter, Space, a screen reader's activate) is the tap.
- Right-click, or a small "…" that shows when focused (or pointed at with a mouse), opens the whole menu: the game's
  home, Builder tools, Builders and supporters, Back, Discussion, Share. The "…" is never in a finger's way (no
  pointer events until focused).
- On computers the sidebar's "App home" carries the same menu (right-click or its "…"); it stays a link.
- The button is a real `<button>` labelled "Home", described by a hint naming the gestures and the menu.
- Under reduced motion the sheet appears without sliding (`.hb-sheet` only moves with motion allowed).

## Known gaps (for Build 23 or later)

- **Tabs inside a Page** (a sort, a view mode) are view settings and reset when you leave a Page (CLAUDE.md, "View
  settings"), so Back after a tap restores the Page and scroll but not those.
- **First visit to the game's home** from far down a Page lands partway down (369 px in a test), because the home page
  fills in above where you're looking. The game-name link in the top bar does the same; it's older than this button.
- **Discussion** opens the Workshop's chat on that Page (`?tab=chat`); a Page has no thread of its own.
- **Supporters:** the menu says "Builders and supporters", but there's no supporters data yet, so the page shows builders,
  Market Day thanks and creators only. A supporters list needs a database change (ask Matt first).
- **"You found it"** is once per device, not per account.
- Swipe-up's sheet isn't a history step: the phone's swipe-back doesn't close it.
