export const BACKGROUND = '#FFFFFF';
export const PALETTE = ['#19243B', '#5661D8', '#37B7B1', '#F7D154', '#FF9065', '#E65B88', '#A980DD', '#FFFFFF'] as const;
export const MAX_STROKES = 40, MAX_POINTS = 100;
export const TOPICS = ['Нарисуй тигра', 'Дом среди облаков', 'Твой уютный уголок', 'Необычный цветок', 'Город будущего', 'Кот-путешественник', 'Море на закате', 'Чашка с характером', 'Лесной хранитель', 'Маленькая планета', 'Птица мечты', 'Окно в другой мир', 'Осенний парк', 'Подводный сад'] as const;
export type Mode = 'demo' | 'firebase';
export type User = { id: string; email: string; displayName: string };
export type Point = { x: number; y: number };
export type Stroke = { color: string; width: number; points: Point[] };
export type Draft = { version: 2; title: string; themeDay: number; strokes: Stroke[] };
export type Comment = { authorId: string; authorName: string; text: string; createdAt: number };
export type Artwork = Omit<Draft, 'version'> & { id: string; authorId: string; authorName: string; createdAt: number; likes?: Record<string, true>; comments?: Record<string, Comment> };
export interface Backend {
  mode: Mode;
  init(): Promise<void>;
  watchAuth(listener: (user: User | null) => void): () => void;
  watchArtworks(listener: (items: Artwork[], warning?: string) => void, error: (reason: Error) => void, aauthorId?: string, themeDay?: number, themeTitle?: string): () => void;
  watchConnection(listener: (online: boolean) => void): () => void;
  register(email: string, password: string, displayName: string): Promise<void>;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  publish(draft: Draft): Promise<void>;
  like(artwork: Artwork): Promise<void>;
  comment(artworkId: string, text: string): Promise<void>;
  removeArtwork(artworkId: string): Promise<void>;
  removeComment(artworkId: string, commentId: string): Promise<void>;
}
export function utcDay(now = Date.now()): number { return Math.floor(now / 86400000); }
export function themeForDay(day: number) {
  if (!Number.isSafeInteger(day) || day < 0 || day > 100000) throw new Error('Некорректная дата темы.');
  return { day, date: new Date(day * 86400000).toISOString().slice(0, 10), title: TOPICS[day % TOPICS.length]! };
}
export function emptyDraft(day = utcDay()): Draft { return { version: 2, title: '', themeDay: day, strokes: [] }; }
export function undoStroke(draft: Draft): Draft { return { ...draft, strokes: draft.strokes.slice(0, -1) }; }
export function clearCanvas(draft: Draft): Draft { return { ...draft, strokes: [] }; }
export function draftKey(mode: Mode, userId: string): string { return `daycanvas:draft:v2:${mode}:${userId}`; }
// Realtime Database may encode numeric arrays as records; only contiguous indexes are accepted.
function arrayValue(value: unknown): unknown[] {
  if (Array.isArray(value)) return Array.from(value);
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>, keys = Object.keys(object);
    if (keys.every((_, i) => Object.hasOwn(object, String(i)))) return keys.map((_, i) => object[String(i)]);
  }
  throw new Error('Повреждены линии рисунка.');
}
export function validateDraft(value: unknown, publishing = false): Draft {
  if (!value || typeof value !== 'object') throw new Error('Черновик повреждён.');
  const data = value as Draft;
  if (data.version !== 2 || typeof data.title !== 'string' || data.title.trim().length > 80) throw new Error('Черновик повреждён.');
  themeForDay(data.themeDay);
  const strokes = arrayValue(data.strokes);
  if (strokes.length > MAX_STROKES) throw new Error('Максимум 40 штрихов.');
  const valid = strokes.map((source): Stroke => {
    if (!source || typeof source !== 'object') throw new Error('Повреждён штрих.');
    const stroke = source as Stroke, points = arrayValue(stroke.points);
    if (!PALETTE.includes(stroke.color as typeof PALETTE[number]) || !Number.isFinite(stroke.width) || stroke.width < 4 || stroke.width > 28 || !points.length || points.length > MAX_POINTS) throw new Error('Некорректный штрих.');
    return {
      color: stroke.color, width: stroke.width, points: points.map((point) => {
        if (!point || typeof point !== 'object') throw new Error('Повреждена точка.');
        const { x, y } = point as Point;
        if (![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000)) throw new Error('Точка за пределами холста.');
        return { x, y };
      })
    };
  });
  if (publishing && !data.title.trim()) throw new Error('Добавьте название рисунка.');
  if (publishing && !valid.some((s) => s.color !== BACKGROUND)) throw new Error('Сначала нарисуйте что-нибудь цветом.');
  return { version: 2, title: data.title.trim(), themeDay: data.themeDay, strokes: valid };
}
export function parseDraft(raw: string | null): Draft {
  if (raw === null) return emptyDraft();
  try { return validateDraft(JSON.parse(raw)); }
  catch { throw new Error('Сохранённый черновик повреждён. Можно удалить его и начать заново.'); }
}
export function buildArtwork(draft: Draft, user: User, id: string, createdAt: number): Artwork {
  const { version: _version, ...valid } = validateDraft(draft, true);
  if (!id || !user.id || !user.displayName.trim() || !Number.isFinite(createdAt) || createdAt < 0 || valid.themeDay > utcDay(createdAt)) throw new Error('Недопустимые данные публикации или будущая тема.');
  return { ...valid, id, authorId: user.id, authorName: user.displayName, createdAt };
}
export function sortedArtworks(items: Artwork[], authorId?: string, themeDay?: number, themeTitle?: string): Artwork[] {
  return items.filter((item) =>
    (!authorId || item.authorId === authorId)
    && (themeDay === undefined || item.themeDay === themeDay)
    && (themeTitle === undefined || themeForDay(item.themeDay).title === themeTitle)
  ).sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)); sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
}
export function decodeArtworks(raw: unknown): { items: Artwork[]; warning?: string } {
  if (raw == null) return { items: [] };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { items: [], warning: 'Данные ленты повреждены.' };
  const items: Artwork[] = []; let skipped = 0;
  for (const [id, source] of Object.entries(raw)) {
    try {
      const a = source as Artwork;
      if (!a || a.id !== id || !/^[A-Za-z0-9_-]{1,80}$/.test(id) || typeof a.authorId !== 'string' || !a.authorId || a.authorId.length > 128 || typeof a.authorName !== 'string' || !a.authorName.trim() || a.authorName.length > 40) throw new Error();
      const item = buildArtwork({ ...a, version: 2 }, { id: a.authorId, displayName: a.authorName, email: '' }, id, a.createdAt);
      if (a.likes && (typeof a.likes !== 'object' || Object.values(a.likes).some((v) => v !== true))) throw new Error();
      if (a.comments && (typeof a.comments !== 'object' || Object.values(a.comments).some((v) => !v || typeof v.authorId !== 'string' || !v.authorId || typeof v.authorName !== 'string' || !v.authorName.trim() || v.authorName.length > 40 || typeof v.text !== 'string' || !v.text.trim() || v.text.length > MAX_COMMENT_LENGTH || !Number.isFinite(v.createdAt)))) throw new Error();
      items.push({ ...item, ...(a.likes ? { likes: a.likes } : {}), ...(a.comments ? { comments: a.comments } : {}) });
    } catch { skipped++; }
  }
  return { items, ...(skipped ? { warning: `Пропущено повреждённых публикаций: ${skipped}.` } : {}) };
}
export function validateCredentials(email: string, password: string, displayName?: string) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) throw new Error('Введите корректный email.');
  if (password.length < 8 || password.length > 128) throw new Error('Пароль: от 8 до 128 символов.');
  const name = displayName?.trim();
  if (displayName !== undefined && (!name || name.length > 40)) throw new Error('Имя: от 1 до 40 символов.');
  return { email: normalizedEmail, password, displayName: name };
}
export function toggleLike(artwork: Artwork, userId: string): Artwork {
  if (!userId) throw new Error('Сначала войдите.');
  const likes = { ...artwork.likes };
  if (likes[userId]) delete likes[userId]; else likes[userId] = true;
  return { ...artwork, likes };
}
export const MAX_COMMENT_LENGTH = 300;
export function buildComment(user: User, text: string, createdAt: number): Comment {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH) throw new Error(`Комментарий: от 1 до ${MAX_COMMENT_LENGTH} символов.`);
  return { authorId: user.id, authorName: user.displayName, text: trimmed, createdAt };
}
export function assertOwner(ownerId: string, userId: string): void {
  if (!userId || ownerId !== userId) throw new Error('Удалять можно только свою запись.');
}
export function errorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    'auth/invalid-credential': 'Не удалось войти. Проверьте email и пароль.',
    'auth/wrong-password': 'Не удалось войти. Проверьте email и пароль.',
    'auth/user-not-found': 'Не удалось войти. Проверьте email и пароль.',
    'auth/email-already-in-use': 'Этот email уже зарегистрирован.',
    'auth/network-request-failed': 'Нет связи с Firebase. Проверьте интернет.',
    'auth/too-many-requests': 'Слишком много попыток. Попробуйте позже.',
    'auth/operation-not-allowed': 'В Firebase нужно включить Email/Password.',
    'auth/invalid-api-key': 'Проверьте публичную конфигурацию Firebase в .env.',
    'PERMISSION_DENIED': 'Firebase отклонил запись. Проверьте владельца, поля и database.rules.json.',
  };
  return (code && messages[code]) || (error instanceof Error ? error.message : 'Не удалось выполнить действие.');
}
