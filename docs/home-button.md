# The smart Home button (working name V-Stick)

**Status:** Working version, Build 22, 2026-12-21 (plain styling; the look comes in Build 23) · **Code:**
`src/components/app/HomeStick.tsx` (the button and its menus), `src/components/app/HomeTools.tsx` (the swipe-up
sheet), `src/lib/home-gesture.ts` (which gesture a touch was, every threshold) · **Tests:** `e2e/home-button.spec.ts`,
`src/lib/home-gesture.test.ts`

## What it is

Inside a game app, the bottom bar's Home tab became one button at the bar's left, a little larger than the bar and
sitting over its top edge (Matt, 2026-12-16 and 2026-12-20). It reads four gestures:

| Gesture | Opens |
| --- | --- |
| Tap | The game's home, as a step in history: Back returns to the same Page and scroll spot. |
| Swipe up | Builder tools for the Page you're on: the Page in the Workshop, its fixes waiting for votes (Build 14's data, `useWaitingTotal` in `waiting.ts`), "Add to" each Block (the Block's own "+", so the add sheet opens over the app), and Discussion (the Workshop's chat on that Page). On the game's home: the Workshop and its chat. |
| Swipe down | The game's Builders page (`/g/<game>/credits`, from Build 7: Market Day thanks, everyone who built it, creators). Meant to feel like a small secret. |
| Hold | Page tools: Back, Discussion, Share, in the chat's message-menu look (`Popover` and `MenuItem`). |

The old idea of pulling down to scroll the page is dropped. Teaching people about the button is not part of Build 22.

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
- Under reduced motion the sheet appears without sliding (`.rise` only moves with motion allowed).

## Known gaps (for Build 23 or later)

- **Tabs inside a Page** (a sort, a view mode) are view settings and reset when you leave a Page (CLAUDE.md, "View
  settings"), so Back after a tap restores the Page and scroll but not those.
- **First visit to the game's home** from far down a Page lands partway down (369 px in a test), because the home page
  fills in above where you're looking. The game-name link in the top bar does the same; it's older than this button.
- **Discussion** opens the Workshop's chat on that Page (`?tab=chat`); a Page has no thread of its own.
- **Builders page** is titled "Builders"; there's no separate supporters data yet (no database change in Build 22).
- Swipe-up's sheet isn't a history step: the phone's swipe-back doesn't close it.
