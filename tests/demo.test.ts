import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createDemoBackend, type StoragePort } from '../src/demo.ts';
import { emptyDraft, type Artwork, type User } from '../src/domain.ts';

function fixture() {
  const values = new Map<string, string>();
  let failWrites = false, sequence = 0;
  const storage: StoragePort = {
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { if (failWrites) throw new Error('Storage full'); values.set(key, value); },
    async removeItem(key) { values.delete(key); },
  };
  const secrets = { id: () => `id-${++sequence}`, now: () => Date.UTC(2026, 10, 3) + ++sequence, digest: async (value: string) => createHash('sha256').update(value).digest('hex') };
  const backend = createDemoBackend(storage, secrets);
  return { backend, storage, secrets, values, fail: () => { failWrites = true; } };
}
const draft = () => ({ ...emptyDraft(20760), title: 'Drawing', strokes: [{ color: '#37B7B1', width: 16, points: [{ x: 100, y: 100 }, { x: 700, y: 700 }] }] });

test('register/logout/login: no password in saved data, email is unique', async () => {
  const f = fixture(); await f.backend.init();
  let actor: User | null = null; f.backend.watchAuth((user) => { actor = user; });
  await f.backend.register(' ALICE@example.test ', 'demoPass1!', 'Alice');
  assert.equal((actor as unknown as User).email, 'alice@example.test');
  assert.ok(![...f.values.values()].join('').includes('demoPass1!'));
  assert.match([...f.values.values()].join(''), /passwordDigest/);
  await assert.rejects(f.backend.register('alice@example.test', 'anotherPass', 'Alice'), /already registered/);
  await f.backend.logout(); assert.equal(actor, null);
  await assert.rejects(f.backend.login('alice@example.test', 'wrongPass'), /Check your email/);
  await f.backend.login('alice@example.test', 'demoPass1!');
  assert.equal((actor as unknown as User).displayName, 'Alice');
});
test('two accounts can publish, see the feed, like and comment, with owner checks', async () => {
  const f = fixture(); await f.backend.init();
  let feed: Artwork[] = []; const unsubscribe = f.backend.watchArtworks((items) => { feed = items; }, () => { });
  await assert.rejects(f.backend.publish(draft()), /Log in first/);
  await f.backend.register('alice@example.test', 'demoPass1!', 'Alice');
  await f.backend.publish(draft()); const alicePost = feed[0];
  await f.backend.logout();
  await f.backend.register('bob@example.test', 'demoPass2!', 'Bob');
  await f.backend.like(alicePost); assert.equal(Object.keys(feed[0].likes ?? {}).length, 1);
  await f.backend.comment(alicePost.id, 'Nice colours');
  const commentId = Object.keys(feed[0].comments ?? {})[0];
  await assert.rejects(f.backend.removeArtwork(alicePost.id), /your own/);
  await f.backend.logout(); await f.backend.login('alice@example.test', 'demoPass1!');
  await assert.rejects(f.backend.removeComment(alicePost.id, commentId), /your own/);
  await f.backend.removeArtwork(alicePost.id); assert.deepEqual(feed, []);
  unsubscribe();
});
test('state and session are restored when the backend starts again', async () => {
  const f = fixture(); await f.backend.init();
  await f.backend.register('alice@example.test', 'demoPass1!', 'Alice'); await f.backend.publish(draft());
  const reopened = createDemoBackend(f.storage, f.secrets); await reopened.init();
  let actor: User | null = null, items: Artwork[] = [];
  reopened.watchAuth((value) => { actor = value; }); reopened.watchArtworks((value) => { items = value; }, () => { });
  assert.equal((actor as unknown as User).displayName, 'Alice'); assert.equal(items.length, 1);
});
test('a failed write is not shown as a successful publication', async () => {
  const f = fixture(); await f.backend.init(); await f.backend.register('alice@example.test', 'demoPass1!', 'Alice');
  let feed: Artwork[] = []; f.backend.watchArtworks((value) => { feed = value; }, () => { });
  f.fail(); await assert.rejects(f.backend.publish(draft()), /Storage full/); assert.deepEqual(feed, []);
});
test('parallel likes are applied one by one without losing changes', async () => {
  const f = fixture(); await f.backend.init(); await f.backend.register('alice@example.test', 'demoPass1!', 'Alice');
  let feed: Artwork[] = []; f.backend.watchArtworks((value) => { feed = value; }, () => { });
  await f.backend.publish(draft()); const post = feed[0];
  await Promise.all([f.backend.like(post), f.backend.like(post)]);
  assert.equal(Object.keys(feed[0].likes ?? {}).length, 0);
});
test('unsubscribing from the feed removes the listener', async () => {
  const f = fixture(); await f.backend.init(); await f.backend.register('alice@example.test', 'demoPass1!', 'Alice');
  let calls = 0; const off = f.backend.watchArtworks(() => { calls++; }, () => { });
  off(); await f.backend.publish(draft()); assert.equal(calls, 1);
});