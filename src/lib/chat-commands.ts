// The "/" shortcuts in a chat's box (docs/chat.md, "Step 8"). Each is a faster way to a button that's already there, never
// something a button can't do. Add or remove one here; nothing else needs to change. (A shortcut for a new button that's on
// the page needs its `data-command` on that button.)
//
// A shortcut does its button's work in one of two ways:
//   press   presses the button itself (the one marked data-command="…"), so the two can never differ. It's only
//           offered while that button is there.
//   go      opens the address the button leads to, where the button is on another page.

import type { Place } from './chat-data.ts';
import { feedbackHref, forumHref } from './forum.ts';

/** Buttons a shortcut can press. */
export type CommandButton = 'reply' | 'entry' | 'follow' | 'chats';
export const COMMAND_BUTTONS: { button: CommandButton; /** In this chat, or anywhere on the page. */ where: 'chat' | 'page' }[] = [
  { button: 'reply', where: 'chat' }, { button: 'entry', where: 'chat' }, { button: 'follow', where: 'chat' }, { button: 'chats', where: 'page' },
];

/** The chat the box is in. */
export interface CommandChat {
  place: Place;
  /** The Block it's about, or its entry is on. */
  block?: { page: string; id: string; title: string } | null;
  entry?: string | null;
  /** The buttons there right now. `on`: pressed already (Following). */
  buttons: Partial<Record<CommandButton, { on: boolean }>>;
}

export interface ChatCommand {
  /** What's typed after the "/". */
  name: string;
  /** What it does, in a few words. */
  says: (c: CommandChat) => string;
  /** The button it stands for, for the docs and whoever edits this. */
  button: string;
  /** Leaves it out of chats where it makes no sense. One that presses a button is also left out while there's none. */
  when?: (c: CommandChat) => boolean;
  press?: CommandButton;
  go?: (c: CommandChat) => string;
}

/** A new post in a forum, on a topic: "New post", with that topic picked. */
const post = (name: string, scope: Place['scope'], topic: string, says: string): ChatCommand => ({
  name, says: () => says, button: `New post, on the topic "${topic}"`,
  when: (c) => c.place.scope === scope, go: (c) => forumHref(c.place, { topic, write: true }),
});

export const COMMANDS: ChatCommand[] = [
  { name: 'reply', says: () => 'Reply to the latest message', button: 'Reply, on the latest message', press: 'reply' },
  { name: 'entry', says: (c) => `See ${c.entry ?? 'it'} in the app`, button: 'See it in the app, in the chat’s header', press: 'entry' },
  { name: 'follow', says: (c) => (c.buttons.follow?.on ? 'Stop following this chat' : 'Follow this chat'), button: 'Follow, in the chat’s header', press: 'follow' },
  { name: 'chats', says: () => 'Open your chats', button: 'The chat bubble by the logo', press: 'chats' },
  post('help', 'game', 'help', 'New Help post'),
  post('story', 'game', 'story', 'New Story post'),
  post('builds', 'game', 'builds', 'New Builds post'),
  post('post', 'site', 'general', 'New post in General'),
  post('idea', 'site', 'ideas', 'New post in Ideas'),
  post('idea', 'talk', 'ideas', 'New post in Ideas'),
  post('bug', 'talk', 'bugs', 'New post in Bugs'),
  {
    name: 'feedback', says: (c) => `Feedback on the ${c.block!.title} Block`, button: 'Feedback on this Block, in its Share menu',
    when: (c) => c.place.scope === 'game' && Boolean(c.block?.page), go: (c) => feedbackHref((c.place as { game: string }).game, c.block!.page, c.block!.id),
  },
];

/** The shortcut being typed: "/fo" gives "fo". Only a "/" that starts the message, with nothing after the word. */
export const typedCommand = (text: string): string | null => /^\/(\S*)$/.exec(text)?.[1].toLowerCase() ?? null;

/** The shortcuts that fit this chat and what's typed so far. */
export const commandsFor = (c: CommandChat, typed = ''): ChatCommand[] =>
  COMMANDS.filter((x) => x.name.startsWith(typed) && (!x.press || c.buttons[x.press]) && (!x.when || x.when(c)));
