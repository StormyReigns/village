// A link to a chat (?chat=, or ?msg= for one message) has that chat's own title and picture when it's pasted (docs/forums.md, "What a
// pasted link says"; Build 74). A title that depends on the address is made by the server each time, so on the forum's own page every chat
// opened from the list would wait for it. So whoever only reads the page gets the forum's twin (/forum/chat: the same page with the chat's
// title), and a person gets the forum, ready-made as ever.
//
// Which is which: every browser since 2023 says what it's loading a page for ("Sec-Fetch-Dest"); what draws a pasted link's card doesn't.
// No list of robots: one missed every service not on it (src/proxy.ts). An older browser gets the twin too, which works the same.
const person = [{ type: 'header' as const, key: 'sec-fetch-dest' }, { type: 'header' as const, key: 'rsc' }, { type: 'header' as const, key: 'next-router-prefetch' }];

export const chatLinkRewrites = () => ['/g/:game/forum', '/forum', '/talk'].flatMap((source) => ['chat', 'msg'].map((key) => ({
  source, has: [{ type: 'query' as const, key }], missing: person, destination: `${source}/chat`,
})));
