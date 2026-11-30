export const BACKGROUND = "#FFFFFF";
export const PALETTE = [
  "#19243B",
  "#5661D8",
  "#37B7B1",
  "#F7D154",
  "#FF9065",
  "#E65B88",
  "#A980DD",
  "#FFFFFF",
] as const;
export const MAX_STROKES = 40,
  MAX_POINTS = 100;
export const TOPICS = [
  "Draw a tiger",
  "A house in the clouds",
  "Your cosy corner",
  "An unusual flower",
  "City of the future",
  "A travelling cat",
  "Sea at sunset",
  "A cup with character",
  "Forest guardian",
  "A tiny planet",
  "Dream bird",
  "A window to another world",
  "Autumn park",
  "Underwater garden",
] as const;
export type Mode = "demo" | "firebase";
export type User = { id: string; email: string; displayName: string };
export type Point = { x: number; y: number };
export type Stroke = { color: string; width: number; points: Point[] };
export type Draft = {
  version: 2;
  title: string;
  themeDay: number;
  strokes: Stroke[];
};
export type Comment = {
  authorId: string;
  authorName: string;
  text: string;
  createdAt: number;
};
export type Artwork = Omit<Draft, "version"> & {
  id: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  likes?: Record<string, true>;
  comments?: Record<string, Comment>;
};
export interface Backend {
  mode: Mode;
  init(): Promise<void>;
  watchAuth(listener: (user: User | null) => void): () => void;
  watchArtworks(
    listener: (items: Artwork[], warning?: string) => void,
    error: (reason: Error) => void,
    authorId?: string,
    themeDay?: number,
    themeTitle?: string,
  ): () => void;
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
export function utcDay(now = Date.now()): number {
  return Math.floor(now / 86400000);
}
export function themeForDay(day: number) {
  if (!Number.isSafeInteger(day) || day < 0 || day > 100000)
    throw new Error("Invalid theme date.");
  return {
    day,
    date: new Date(day * 86400000).toISOString().slice(0, 10),
    title: TOPICS[day % TOPICS.length]!,
  };
}
export function emptyDraft(day = utcDay()): Draft {
  return { version: 2, title: "", themeDay: day, strokes: [] };
}
export function undoStroke(draft: Draft): Draft {
  return { ...draft, strokes: draft.strokes.slice(0, -1) };
}
export function clearCanvas(draft: Draft): Draft {
  return { ...draft, strokes: [] };
}
export function draftKey(mode: Mode, userId: string): string {
  return `daycanvas:draft:v2:${mode}:${userId}`;
}
// Realtime Database may encode numeric arrays as records; only contiguous indexes are accepted.
function arrayValue(value: unknown): unknown[] {
  if (Array.isArray(value)) return Array.from(value);
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>,
      keys = Object.keys(object);
    if (keys.every((_, i) => Object.hasOwn(object, String(i))))
      return keys.map((_, i) => object[String(i)]);
  }
  throw new Error("The lines of the drawing are damaged.");
}
export function validateDraft(value: unknown, publishing = false): Draft {
  if (!value || typeof value !== "object")
    throw new Error("The draft is damaged.");
  const data = value as Draft;
  if (
    data.version !== 2 ||
    typeof data.title !== "string" ||
    data.title.trim().length > 80
  )
    throw new Error("The draft is damaged.");
  themeForDay(data.themeDay);
  const strokes = arrayValue(data.strokes);
  if (strokes.length > MAX_STROKES) throw new Error("Maximum 40 strokes.");
  const valid = strokes.map((source): Stroke => {
    if (!source || typeof source !== "object")
      throw new Error("A stroke is damaged.");
    const stroke = source as Stroke,
      points = arrayValue(stroke.points);
    if (
      !PALETTE.includes(stroke.color as (typeof PALETTE)[number]) ||
      !Number.isFinite(stroke.width) ||
      stroke.width < 4 ||
      stroke.width > 28 ||
      !points.length ||
      points.length > MAX_POINTS
    )
      throw new Error("Invalid stroke.");
    return {
      color: stroke.color,
      width: stroke.width,
      points: points.map((point) => {
        if (!point || typeof point !== "object")
          throw new Error("A point is damaged.");
        const { x, y } = point as Point;
        if (![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000))
          throw new Error("A point is outside the canvas.");
        return { x, y };
      }),
    };
  });
  if (publishing && !data.title.trim())
    throw new Error("Add a title for your drawing.");
  if (publishing && !valid.some((s) => s.color !== BACKGROUND))
    throw new Error("Draw something in colour first.");
  return {
    version: 2,
    title: data.title.trim(),
    themeDay: data.themeDay,
    strokes: valid,
  };
}
export function parseDraft(raw: string | null): Draft {
  if (raw === null) return emptyDraft();
  try {
    return validateDraft(JSON.parse(raw));
  } catch {
    throw new Error(
      "The saved draft is damaged. You can delete it and start again.",
    );
  }
}
export function buildArtwork(
  draft: Draft,
  user: User,
  id: string,
  createdAt: number,
): Artwork {
  const { version: _version, ...valid } = validateDraft(draft, true);
  if (
    !id ||
    !user.id ||
    !user.displayName.trim() ||
    !Number.isFinite(createdAt) ||
    createdAt < 0 ||
    valid.themeDay > utcDay(createdAt)
  )
    throw new Error("Invalid publication data or a future theme.");
  return {
    ...valid,
    id,
    authorId: user.id,
    authorName: user.displayName,
    createdAt,
  };
}
export function sortedArtworks(
  items: Artwork[],
  authorId?: string,
  themeDay?: number,
  themeTitle?: string,
): Artwork[] {
  return items
    .filter(
      (item) =>
        (!authorId || item.authorId === authorId) &&
        (themeDay === undefined || item.themeDay === themeDay) &&
        (themeTitle === undefined ||
          themeForDay(item.themeDay).title === themeTitle),
    )
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
}
export function decodeArtworks(raw: unknown): {
  items: Artwork[];
  warning?: string;
} {
  if (raw == null) return { items: [] };
  if (typeof raw !== "object" || Array.isArray(raw))
    return { items: [], warning: "The feed data is damaged." };
  const items: Artwork[] = [];
  let skipped = 0;
  for (const [id, source] of Object.entries(raw)) {
    try {
      const a = source as Artwork;
      if (
        !a ||
        a.id !== id ||
        !/^[A-Za-z0-9_-]{1,80}$/.test(id) ||
        typeof a.authorId !== "string" ||
        !a.authorId ||
        a.authorId.length > 128 ||
        typeof a.authorName !== "string" ||
        !a.authorName.trim() ||
        a.authorName.length > 40
      )
        throw new Error();
      const item = buildArtwork(
        { ...a, version: 2 },
        { id: a.authorId, displayName: a.authorName, email: "" },
        id,
        a.createdAt,
      );
      if (
        a.likes &&
        (typeof a.likes !== "object" ||
          Object.values(a.likes).some((v) => v !== true))
      )
        throw new Error();
      if (
        a.comments &&
        (typeof a.comments !== "object" ||
          Object.values(a.comments).some(
            (v) =>
              !v ||
              typeof v.authorId !== "string" ||
              !v.authorId ||
              typeof v.authorName !== "string" ||
              !v.authorName.trim() ||
              v.authorName.length > 40 ||
              typeof v.text !== "string" ||
              !v.text.trim() ||
              v.text.length > MAX_COMMENT_LENGTH ||
              !Number.isFinite(v.createdAt),
          ))
      )
        throw new Error();
      items.push({
        ...item,
        ...(a.likes ? { likes: a.likes } : {}),
        ...(a.comments ? { comments: a.comments } : {}),
      });
    } catch {
      skipped++;
    }
  }
  return {
    items,
    ...(skipped ? { warning: `Skipped damaged drawings: ${skipped}.` } : {}),
  };
}
export function validateCredentials(
  email: string,
  password: string,
  displayName?: string,
) {
  const normalizedEmail = email.trim().toLowerCase();
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    normalizedEmail.length > 254
  )
    throw new Error("Enter a valid email.");
  if (password.length < 8 || password.length > 128)
    throw new Error("Password: 8 to 128 characters.");
  const name = displayName?.trim();
  if (displayName !== undefined && (!name || name.length > 40))
    throw new Error("Name: 1 to 40 characters.");
  return { email: normalizedEmail, password, displayName: name };
}
export function toggleLike(artwork: Artwork, userId: string): Artwork {
  if (!userId) throw new Error("Log in first.");
  const likes = { ...artwork.likes };
  if (likes[userId]) delete likes[userId];
  else likes[userId] = true;
  return { ...artwork, likes };
}
export const MAX_COMMENT_LENGTH = 300;
export function buildComment(
  user: User,
  text: string,
  createdAt: number,
): Comment {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH)
    throw new Error(`Comment: 1 to ${MAX_COMMENT_LENGTH} characters.`);
  return {
    authorId: user.id,
    authorName: user.displayName,
    text: trimmed,
    createdAt,
  };
}
export function assertOwner(ownerId: string, userId: string): void {
  if (!userId || ownerId !== userId)
    throw new Error("You can only delete your own items.");
}
export function errorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    "auth/invalid-credential":
      "Could not log in. Check your email and password.",
    "auth/wrong-password": "Could not log in. Check your email and password.",
    "auth/user-not-found": "Could not log in. Check your email and password.",
    "auth/email-already-in-use": "This email is already registered.",
    "auth/network-request-failed":
      "No connection to Firebase. Check your internet.",
    "auth/too-many-requests": "Too many attempts. Try again later.",
    "auth/operation-not-allowed": "Enable Email/Password sign-in in Firebase.",
    "auth/invalid-api-key": "Check the public Firebase config in .env.",
    PERMISSION_DENIED:
      "Firebase rejected the write. Check the owner, the fields and database.rules.json.",
  };
  return (
    (code && messages[code]) ||
    (error instanceof Error ? error.message : "Something went wrong.")
  );
}
