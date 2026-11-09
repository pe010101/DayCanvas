import test, { before, beforeEach, after } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { ref, set, remove, get, update } from 'firebase/database';
let env;
const post = (id = 'p1', authorId = 'alice') => ({ id, authorId, authorName: 'Алиса', title: 'Рисунок', themeDay: Math.floor(Date.now() / 86400000), strokes: [{ color: '#37B7B1', width: 16, points: [{ x: 100, y: 200 }, { x: 700, y: 600 }] }], createdAt: Date.now() });
const db = (uid) => uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database();
const path = 'daycanvasArtworks/p1';
before(async () => { const config = JSON.parse(await readFile(new URL('../firebase.json', import.meta.url), 'utf8')); env = await initializeTestEnvironment({ projectId: 'demo-daycanvas', database: { host: config.emulators.database.host, port: config.emulators.database.port, rules: await readFile(new URL('../database.rules.json', import.meta.url), 'utf8') } }); });
beforeEach(async () => { await env.clearDatabase(); });
after(async () => { await env?.cleanup(); });
test('анонимный доступ запрещён', async () => { await assertFails(get(ref(db(), 'daycanvasArtworks'))); await assertFails(set(ref(db(), path), post())); });
test('автор публикует, другой аккаунт читает общую ленту', async () => { await assertSucceeds(set(ref(db('alice'), path), post())); await assertSucceeds(get(ref(db('bob'), 'daycanvasArtworks'))); });
test('подмена автора, id и лишние поля запрещены', async () => { await assertFails(set(ref(db('bob'), path), post())); await assertFails(set(ref(db('alice'), path), { ...post(), id: 'bad' })); await assertFails(set(ref(db('alice'), path), { ...post(), admin: true })); });
test('схема темы, координат, кисти и ограничений проверяется сервером', async () => {
  for (const value of [
    { ...post(), title: ' ' }, { ...post(), themeDay: -1 }, { ...post(), themeDay: 1.5 }, { ...post(), themeDay: Math.floor(Date.now() / 86400000) + 1 },
    { ...post(), strokes: [] }, { ...post(), strokes: Array(41).fill(post().strokes[0]) },
    { ...post(), strokes: [{ ...post().strokes[0], points: [{ x: -1, y: 1 }] }] },
    { ...post(), strokes: [{ ...post().strokes[0], points: Array(101).fill({ x: 1, y: 2 }) }] },
    { ...post(), strokes: [{ ...post().strokes[0], color: 'red' }] },
    { ...post(), strokes: [{ ...post().strokes[0], width: 0 }] },
    { ...post(), createdAt: 0 },
  ]) await assertFails(set(ref(db('alice'), path), value));
});
test('публикация неизменяема, удалять может только владелец', async () => { await set(ref(db('alice'), path), post()); await assertFails(update(ref(db('alice'), path), { title: 'Замена' })); await assertFails(set(ref(db('bob'), `${path}/strokes/0/color`), '#FFFFFF')); await assertFails(remove(ref(db('bob'), path))); await assertSucceeds(remove(ref(db('alice'), path))); });
test('нельзя подделать реакции при создании или чужой лайк', async () => { await assertFails(set(ref(db('alice'), path), { ...post(), likes: { bob: true } })); await set(ref(db('alice'), path), post()); await assertSucceeds(set(ref(db('bob'), `${path}/likes/bob`), true)); await assertFails(set(ref(db('alice'), `${path}/likes/bob`), true)); await assertFails(set(ref(db('bob'), `${path}/likes/bob`), false)); await assertFails(set(ref(db('bob'), 'daycanvasArtworks/missing/likes/bob'), true)); });
test('комментарии привязаны к автору и существующей работе', async () => { await set(ref(db('alice'), path), post()); const c = { authorId: 'bob', authorName: 'Боб', text: 'Красиво', createdAt: Date.now() }; await assertSucceeds(set(ref(db('bob'), `${path}/comments/c1`), c)); await assertFails(set(ref(db('alice'), `${path}/comments/c2`), c)); await assertFails(remove(ref(db('alice'), `${path}/comments/c1`))); await assertSucceeds(remove(ref(db('bob'), `${path}/comments/c1`))); });
test('старое пространство SoundShades закрыто и не используется', async () => { await assertFails(set(ref(db('alice'), 'artworks/p1'), post())); await assertFails(get(ref(db('bob'), 'artworks'))); });

test('разреженные штрихи и точки запрещены', async () => { const s = post().strokes[0]; await assertFails(set(ref(db('alice'), path), { ...post(), strokes: { 0: s, 2: s } })); await assertFails(set(ref(db('alice'), path), { ...post(), strokes: [{ ...s, points: { 0: s.points[0], 2: s.points[1] } }] })); });
