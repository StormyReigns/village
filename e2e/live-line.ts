import type { Page, WebSocketRoute } from '@playwright/test';

// Supabase's live line, stood in and shared by several browsers (forum-live.spec.ts): presence, broadcasts and new
// messages, so one browser's typing reaches another and nothing reaches the real site's visitors.

type Meta = { phx_ref: string };
interface Joined { ws: WebSocketRoute; topic: string; join: string; key: string; there: Meta | null; asked: { event: string; table: string; id: number }[] }
export interface Note { topic: string; event: string; payload: Record<string, unknown>; at: number }

export class LiveLine {
  private joined: Joined[] = [];
  private refs = 0;
  /** Every broadcast sent, in order. */
  notes: Note[] = [];
  /** People who aren't one of the test's own browsers, by forum. */
  private guests = new Map<string, Map<string, Meta>>();

  /** The topics being listened to, without "realtime:". */
  topics = () => this.joined.map((j) => j.topic.replace('realtime:', ''));

  async serve(page: Page) {
    // The site leaves browsers driven by a program out of its count; here they stand for people.
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
    await page.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
      ws.onMessage((raw) => (typeof raw === 'string' ? this.text(ws, raw) : this.broadcast(ws, raw)));
      ws.onClose(() => { for (const j of this.joined.filter((x) => x.ws === ws)) this.leave(j); });
    });
  }

  /** The line drops under everyone, as when a phone sleeps or changes network. Their browsers join again by themselves. */
  async drop() {
    const all = [...new Set(this.joined.map((j) => j.ws))];
    for (const j of [...this.joined]) this.leave(j);
    await Promise.all(all.map((ws) => ws.close()));
  }

  private text(ws: WebSocketRoute, raw: string) {
    const [join, ref, topic, event, payload] = JSON.parse(raw);
    const reply = (response: object = {}) => ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response }]));
    const me = this.joined.find((j) => j.ws === ws && j.topic === topic);
    if (event === 'phx_join') {
      const asked = ((payload?.config?.postgres_changes ?? []) as { event: string; table: string }[]).map((c, i) => ({ ...c, id: i + 1 }));
      reply({ postgres_changes: asked });
      if (me) this.leave(me);
      this.joined.push({ ws, topic, join, key: payload?.config?.presence?.key || `k${++this.refs}`, there: null, asked });
      ws.send(JSON.stringify([join, null, topic, 'presence_state', this.state(topic)]));
      return;
    }
    reply();
    if (event === 'phx_leave' && me) this.leave(me);
    if (event === 'presence' && me && payload.event === 'track') { me.there = { phx_ref: `r${++this.refs}` }; this.diff(topic, { [me.key]: me.there }, {}); }
  }
  /** A broadcast as the site's library packs it: seven bytes of lengths, the names, then JSON. */
  private broadcast(ws: WebSocketRoute, raw: Buffer) {
    const [, joinRef, ref, topicLen, eventLen, metaLen] = raw;
    let at = 7 + joinRef + ref;
    const read = (n: number) => { const s = raw.subarray(at, at + n).toString(); at += n; return s; };
    const topic = read(topicLen), event = read(eventLen);
    read(metaLen);
    const payload = JSON.parse(raw.subarray(at).toString());
    this.notes.push({ topic, event, payload, at: Date.now() });
    for (const j of this.joined) if (j.topic === topic && j.ws !== ws) j.ws.send(JSON.stringify([null, null, topic, 'broadcast', { type: 'broadcast', event, payload }]));
  }
  private leave(me: Joined) {
    this.joined = this.joined.filter((j) => j !== me);
    if (me.there) this.diff(me.topic, {}, { [me.key]: me.there });
  }
  private state(topic: string) {
    const out: Record<string, { metas: Meta[] }> = {};
    const add = (key: string, m: Meta) => (out[key] ??= { metas: [] }).metas.push(m);
    for (const j of this.joined) if (j.topic === topic && j.there) add(j.key, j.there);
    for (const [key, m] of this.guests.get(topic) ?? []) add(key, m);
    return out;
  }
  private diff(topic: string, joins: Record<string, Meta>, leaves: Record<string, Meta>) {
    const pack = (list: Record<string, Meta>) => Object.fromEntries(Object.entries(list).map(([k, m]) => [k, { metas: [m] }]));
    for (const j of this.joined) if (j.topic === topic) j.ws.send(JSON.stringify([null, null, topic, 'presence_diff', { joins: pack(joins), leaves: pack(leaves) }]));
  }

  /** Someone else opens this forum, or closes it. */
  arrive(forum: string, who: string) {
    const topic = `realtime:here:${forum}`, m = { phx_ref: `r${++this.refs}` };
    if (!this.guests.has(topic)) this.guests.set(topic, new Map());
    this.guests.get(topic)!.set(who, m);
    this.diff(topic, { [who]: m }, {});
  }
  depart(forum: string, who: string) {
    const topic = `realtime:here:${forum}`, m = this.guests.get(topic)!.get(who)!;
    this.guests.get(topic)!.delete(who);
    this.diff(topic, {}, { [who]: m });
  }
  /** A typing note (or another signal) put straight on the lines whose topic ends so, whatever it says. */
  relay(end: string, payload: object, event = 'typing', exact = false) {
    for (const j of this.joined) if (exact ? j.topic === `realtime:${end}` : j.topic.endsWith(end)) j.ws.send(JSON.stringify([null, null, j.topic, 'broadcast', { type: 'broadcast', event, payload }]));
  }
  /** A new message reaches everyone listening for messages. */
  say(record: object) {
    for (const j of this.joined) {
      const ids = j.asked.filter((c) => c.event === 'INSERT' && c.table === 'chat_messages').map((c) => c.id);
      if (ids.length) j.ws.send(JSON.stringify([j.join, null, j.topic, 'postgres_changes', { ids, data: { schema: 'public', table: 'chat_messages', type: 'INSERT', commit_timestamp: new Date().toISOString(), columns: [], record, errors: null } }]));
    }
  }
}
