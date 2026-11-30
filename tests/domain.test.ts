import test from 'node:test';
import assert from 'node:assert/strict';
import { utcDay, themeForDay, emptyDraft, validateDraft, parseDraft, undoStroke, clearCanvas, draftKey, buildArtwork, sortedArtworks, decodeArtworks, validateCredentials, buildComment, MAX_COMMENT_LENGTH, TOPICS, type Stroke } from '../src/domain.ts';
const now = Date.UTC(2026, 10, 3, 12), day = utcDay(now);
const user = { id: 'alice', displayName: 'Alice', email: 'alice@example.test' };
const stroke: Stroke = { color: '#37B7B1', width: 16, points: [{ x: 100, y: 120 }, { x: 800, y: 740 }] };
const drawing = () => ({ ...emptyDraft(day), title: 'My drawing', strokes: [structuredClone(stroke)] });
test('theme stays the same all UTC day and changes exactly at midnight', () => {
  const start = Date.UTC(2026, 10, 3);
  assert.deepEqual(themeForDay(utcDay(start)), themeForDay(utcDay(start + 86399999)));
  assert.notEqual(themeForDay(utcDay(start + 86400000)).title, themeForDay(utcDay(start)).title);
  assert.equal(themeForDay(day).date, '2026-11-03');
});
test('different time zones get the same theme at the same moment', () => {
  assert.equal(utcDay(Date.parse('2026-11-03T03:00:00+03:00')), utcDay(Date.parse('2026-11-02T16:00:00-08:00')));
});
test('calendar works across the new year and a leap February', () => {
  for (const date of ['2026-12-31', '2028-02-28', '2028-02-29']) {
    const d = utcDay(Date.parse(`${date}T12:00:00Z`));
    assert.notEqual(themeForDay(d).date, themeForDay(d + 1).date);
    assert.notEqual(themeForDay(d).title, themeForDay(d + 1).title);
  }
});
test('canvas stores coordinates; undo/clear do not change the original', () => {
  const d = drawing(); assert.equal(undoStroke(d).strokes.length, 0); assert.equal(clearCanvas(d).strokes.length, 0);
  assert.equal(d.strokes.length, 1); assert.deepEqual(parseDraft(JSON.stringify(d)), d);
  assert.notEqual(emptyDraft(day).strokes, emptyDraft(day).strokes);
});
test('empty, white-only, untitled and damaged drawings are not published', () => {
  assert.throws(() => validateDraft(emptyDraft(day), true));
  assert.throws(() => validateDraft({ ...drawing(), title: ' ' }, true));
  assert.throws(() => validateDraft({ ...drawing(), strokes: [{ ...stroke, color: '#FFFFFF' }] }, true));
  assert.throws(() => parseDraft('{oops'));
  assert.throws(() => parseDraft(JSON.stringify({ version: 1, pixels: [] })));
  assert.equal(parseDraft(null).version, 2);
});
test('limits, unknown colours, NaN, sparse arrays and points outside the canvas are rejected', () => {
  for (const strokes of [Array(41).fill(stroke), [undefined], new Array(2), [{ ...stroke, points: [] }], [{ ...stroke, points: Array(101).fill({ x: 1, y: 2 }) }], [{ ...stroke, color: 'red' }], [{ ...stroke, width: NaN }], [{ ...stroke, points: [{ x: -1, y: 2 }] }], [{ ...stroke, points: [{ x: 1, y: Infinity }] }]]) assert.throws(() => validateDraft({ ...drawing(), strokes }));
  for (const themeDay of [-1, 1.5, NaN, 100001]) assert.throws(() => validateDraft({ ...drawing(), themeDay }));
});
test('a drawing keeps its original theme; future themes are not allowed', () => {
  const old = { ...drawing(), themeDay: day - 1 };
  assert.equal(buildArtwork(old, user, 'p1', now).themeDay, day - 1);
  assert.throws(() => buildArtwork({ ...drawing(), themeDay: day + 1 }, user, 'p1', now));
});
test('main feed, profile and theme are filtered separately, newest first', () => {
  const a = buildArtwork(drawing(), user, 'a', now), b = buildArtwork({ ...drawing(), themeDay: day - 1 }, { ...user, id: 'bob' }, 'b', now + 1);
  assert.deepEqual(sortedArtworks([a, b]).map((v) => v.id), ['b', 'a']);
  assert.deepEqual(sortedArtworks([a, b], 'alice'), [a]);
  assert.deepEqual(sortedArtworks([a, b], undefined, day), [a]);
  assert.deepEqual(sortedArtworks([a, b], 'bob', day), []);
});
test('Firebase number-keyed objects are decoded; damaged records are skipped with a warning', () => {
  const a = buildArtwork(drawing(), user, 'a', now);
  const encoded = { ...a, strokes: { 0: { ...stroke, points: { 0: stroke.points[0], 1: stroke.points[1] } } } };
  assert.deepEqual(decodeArtworks({ a: encoded }).items, [a]);
  const result = decodeArtworks({ a, bad: { ...a, id: 'bad', strokes: { 0: stroke, 3: stroke } } });
  assert.equal(result.items.length, 1); assert.match(result.warning!, /1/);
});
test('drafts are separated by user and mode and do not use old keys', () => {
  assert.notEqual(draftKey('demo', 'a'), draftKey('firebase', 'a'));
  assert.notEqual(draftKey('demo', 'a'), draftKey('demo', 'b'));
  assert.match(draftKey('demo', 'a'), /^daycanvas:/);
});
test('credentials are validated and normalized', () => {
  assert.equal(validateCredentials(' A@B.test ', 'password1', ' Alice ').email, 'a@b.test');
  assert.throws(() => validateCredentials('bad', '123'));
  assert.throws(() => validateCredentials('a@b.test', 'password1', ' '));
});
test('theme history includes works from every day with the same theme', () => {
  const today = buildArtwork(drawing(), user, 'today', now);
  const cycleAgo = buildArtwork({ ...drawing(), themeDay: day - TOPICS.length }, user, 'cycle', now - 1);
  const yesterday = buildArtwork({ ...drawing(), themeDay: day - 1 }, user, 'yesterday', now - 2);
  const title = themeForDay(day).title;
  assert.deepEqual(sortedArtworks([today, cycleAgo, yesterday], undefined, undefined, title).map((v) => v.id), ['today', 'cycle']);
  assert.deepEqual(sortedArtworks([today, cycleAgo, yesterday], undefined, day).map((v) => v.id), ['today']);
});
test('comments are trimmed and limited to MAX_COMMENT_LENGTH characters', () => {
  assert.equal(buildComment(user, '  Nice!  ', now).text, 'Nice!');
  assert.equal(buildComment(user, 'a'.repeat(MAX_COMMENT_LENGTH), now).text.length, MAX_COMMENT_LENGTH);
  assert.throws(() => buildComment(user, '   ', now));
  assert.throws(() => buildComment(user, 'a'.repeat(MAX_COMMENT_LENGTH + 1), now));
});