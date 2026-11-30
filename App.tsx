import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackNavigationProp, type NativeStackScreenProps } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createBackend } from './src/backend';
import { Canvas, Drawing } from './src/Canvas';
import { MAX_COMMENT_LENGTH, PALETTE, clearCanvas, draftKey, emptyDraft, errorMessage, parseDraft, themeForDay, undoStroke, utcDay, validateDraft, type Artwork, type Backend, type Draft, type User } from './src/domain';

type Routes = {
  Auth: undefined;
  Feed: undefined;
  Today: undefined;
  ThemeHistory: { themeTitle: string };
  Editor: undefined;
  Profile: undefined;
};
const Stack = createNativeStackNavigator<Routes>();
const Session = createContext<{
  backend: Backend;
  user: User | null;
  online: boolean;
  day: number;
} | null>(null);
function useSession() {
  const v = useContext(Session);
  if (!v) throw new Error("No session");
  return v;
}
function Action({
  title,
  onPress,
  disabled = false,
  quiet = false,
  selected = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        quiet && s.quiet,
        selected && s.selected,
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={[s.buttonText, quiet && { color: "#243638" }]}>{title}</Text>
    </Pressable>
  );
}
function Notice({ text, error = false }: { text: string; error?: boolean }) {
  return text ? (
    <Text
      accessibilityLiveRegion="polite"
      selectable
      style={[s.notice, error && { color: "#A52D39" }]}
    >
      {text}
    </Text>
  ) : null;
}
function Menu() {
  const nav = useNavigation<NativeStackNavigationProp<Routes>>();
  return (
    <View style={s.row}>
      {(
        [
          ["Feed", "All drawings"],
          ["Today", "Theme of the day"],
          ["Editor", "Draw"],
          ["Profile", "Profile"],
        ] as const
      ).map(([screen, title]) => (
        <Action
          key={screen}
          title={title}
          quiet
          onPress={() => nav.replace(screen)}
        />
      ))}
    </View>
  );
}
function Page({
  title,
  children,
  drawing = false,
}: {
  title: string;
  children: ReactNode;
  drawing?: boolean;
}) {
  const { user, backend, online } = useSession();
  return (
    <SafeAreaView style={s.page}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          scrollEnabled={!drawing}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.content}
        >
          <View style={s.brand}>
            <Text style={s.logo}>
              DayCanvas<Text style={{ color: "#E9B96A" }}> ●</Text>
            </Text>
            <Text style={s.brandNote}>NEW DAY — NEW CANVAS</Text>
          </View>
          {user && <Menu />}
          <Text accessibilityRole="header" style={s.heading}>
            {title}
          </Text>
          <Text style={s.mode}>
            {backend.mode === "demo"
              ? "Local demo · data stays on this device"
              : "Shared feed · Firebase"}
          </Text>
          {backend.mode === "firebase" && !online && (
            <Notice
              text="No connection to the database. Save your draft on the device and wait until a started publication is confirmed."
              error
            />
          )}
          {children}
          <Text style={s.footer}>One theme. Thousands of views.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function ThemeCard() {
  const { day } = useSession(),
    theme = themeForDay(day),
    nav = useNavigation<NativeStackNavigationProp<Routes>>();
  return (
    <View style={s.hero}>
      <Text style={s.eyebrow}>THEME OF THE DAY · {theme.date}</Text>
      <Text style={s.heroTitle}>{theme.title}</Text>
      <Text style={s.body}>Show how you see it. Any style, any colours.</Text>
      <Text style={s.small}>One theme for everyone · changes at 00:00 UTC</Text>
      <View style={s.row}>
        <Action title="Open canvas" onPress={() => nav.replace("Editor")} />
        <Action
          title="Theme drawings"
          quiet
          onPress={() => nav.replace("Today")}
        />
      </View>
    </View>
  );
}
function AuthScreen() {
  const { backend } = useSession();
  const [registering, setRegistering] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (registering) await backend.register(email, password, name);
      else await backend.login(email, password);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Every day is a reason to draw">
      <Text style={s.body}>
        Draw on a shared theme, share your work and find inspiration.
      </Text>
      <View style={s.panel}>
        <View style={s.row}>
          <Action
            title="Register"
            quiet
            selected={registering}
            disabled={busy}
            onPress={() => setRegistering(true)}
          />
          <Action
            title="Log in"
            quiet
            selected={!registering}
            disabled={busy}
            onPress={() => setRegistering(false)}
          />
        </View>
        {registering && (
          <TextInput
            style={s.input}
            accessibilityLabel="Name"
            placeholder="What's your name?"
            value={name}
            onChangeText={setName}
            maxLength={40}
            editable={!busy}
          />
        )}
        <TextInput
          style={s.input}
          accessibilityLabel="Email"
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
        />
        <TextInput
          style={s.input}
          accessibilityLabel="Password"
          placeholder="Password · at least 8 characters"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          maxLength={128}
          editable={!busy}
        />
        <Action
          title={
            busy ? "Please wait…" : registering ? "Create account" : "Log in"
          }
          disabled={busy}
          onPress={() => {
            void submit();
          }}
        />
        <Notice text={error} error />
        {backend.mode === "demo" && (
          <Text style={s.small}>
            Create a test account. You can try several users, but data is not
            shared with other devices. Don't use a real password.
          </Text>
        )}
      </View>
    </Page>
  );
}
function ArtworkCard({ artwork }: { artwork: Artwork }) {
  const { backend, user, online } = useSession(),
    { width } = useWindowDimensions(),
    side = Math.min(width - 88, 480);
  const [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    [error, setError] = useState("");
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const writePending = useRef(false);
  const comments = Object.entries(artwork.comments ?? {}).sort(
    ([idA, a], [idB, b]) => a.createdAt - b.createdAt || idA.localeCompare(idB),
  );
  const run = async (job: () => Promise<void>) => {
    if (writePending.current) return;
    writePending.current = true;
    setBusy(true);
    setError("");
    try {
      await job();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      writePending.current = false;
      setBusy(false);
    }
  };
  const sendComment = () => {
    const text = commentText.trim();
    if (!online || !text) return;
    void run(async () => {
      await backend.comment(artwork.id, text);
      setCommentText("");
    });
  };
  return (
    <View style={s.panel}>
      <View style={s.row}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>
            {artwork.authorName.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View>
          <Text style={s.label}>{artwork.authorName}</Text>
          <Text style={s.small}>
            {new Date(artwork.createdAt).toLocaleString("en-GB")}
          </Text>
        </View>
      </View>
      <View style={s.artwork}>
        <Drawing strokes={artwork.strokes} side={side} />
      </View>
      <Text style={s.cardTitle}>{artwork.title}</Text>
      <Text style={s.small}>
        {themeForDay(artwork.themeDay).title} ·{" "}
        {themeForDay(artwork.themeDay).date}
      </Text>
      <View style={s.row}>
        <Action
          title={`${artwork.likes?.[user!.id] ? "♥" : "♡"} ${Object.keys(artwork.likes ?? {}).length}`}
          quiet
          disabled={busy || !online}
          onPress={() => {
            void run(() => backend.like(artwork));
          }}
        />
        {artwork.authorId === user!.id && (
          <Action
            title="Delete drawing"
            quiet
            disabled={busy || !online}
            onPress={() => setConfirm(true)}
          />
        )}
      </View>
      <Action
        title={
          showComments
            ? `Hide comments (${comments.length})`
            : `Comments (${comments.length})`
        }
        quiet
        selected={showComments}
        onPress={() => setShowComments((visible) => !visible)}
      />
      {showComments && (
        <View style={s.gap}>
          {!comments.length && <Text style={s.small}>No comments yet.</Text>}
          {comments.map(([commentId, comment]) => (
            <View key={commentId} style={s.gap}>
              <Text style={s.label}>{comment.authorName}</Text>
              <Text style={s.small}>
                {new Date(comment.createdAt).toLocaleString("en-GB")}
              </Text>
              <Text style={s.body}>{comment.text}</Text>
              {comment.authorId === user?.id && (
                <Action
                  title="Delete my comment"
                  quiet
                  disabled={busy || !online}
                  onPress={() => {
                    void run(() =>
                      backend.removeComment(artwork.id, commentId),
                    );
                  }}
                />
              )}
            </View>
          ))}
          <TextInput
            accessibilityLabel="Comment text"
            placeholder="Write a comment"
            style={s.input}
            value={commentText}
            onChangeText={setCommentText}
            editable={!busy}
            maxLength={MAX_COMMENT_LENGTH}
          />
          <Action
            title="Send comment"
            disabled={busy || !online || !commentText.trim()}
            onPress={sendComment}
          />
          {!online && (
            <Text style={s.small}>
              You need a database connection to send a comment.
            </Text>
          )}
        </View>
      )}
      {confirm && (
        <View style={s.gap}>
          <Text style={s.body}>Delete this drawing?</Text>
          <Action
            title="Confirm delete"
            disabled={busy || !online}
            onPress={() => {
              void run(() => backend.removeArtwork(artwork.id));
            }}
          />
          <Action
            title="Cancel"
            quiet
            disabled={busy}
            onPress={() => setConfirm(false)}
          />
        </View>
      )}
      <Notice text={error} error />
    </View>
  );
}
function ArtworkList({
  authorId,
  themeDay,
  themeTitle,
}: {
  authorId?: string;
  themeDay?: number;
  themeTitle?: string;
}) {
  const { backend } = useSession();
  const [items, setItems] = useState<Artwork[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    setLoading(true);
    setError("");
    setItems([]);
    return backend.watchArtworks(
      (next, warning) => {
        setItems(next);
        setLoading(false);
        setError(warning ?? "");
      },
      (e) => {
        setLoading(false);
        setError(errorMessage(e));
      },
      authorId,
      themeDay,
      themeTitle,
    );
  }, [backend, authorId, themeDay, themeTitle, retry]);
  if (loading)
    return (
      <ActivityIndicator
        accessibilityLabel="Loading drawings"
        color="#35665A"
      />
    );
  return (
    <View style={s.gap}>
      <Notice text={error} error />
      {!!error && (
        <Action
          title="Try again"
          quiet
          onPress={() => setRetry((n) => n + 1)}
        />
      )}
      {!error && !items.length && (
        <View style={s.panel}>
          <Text style={s.cardTitle}>Drawings will appear here</Text>
          <Text style={s.body}>
            {authorId
              ? "Create and publish your first drawing."
              : "Be the first to share your drawing."}
          </Text>
        </View>
      )}
      {items.map((item) => (
        <ArtworkCard key={item.id} artwork={item} />
      ))}
      {!!items.length && (
        <Text style={s.small}>
          {themeTitle === undefined ? "Latest" : "Found"} {items.length}{" "}
          drawings
          {backend.mode === "firebase" && themeTitle === undefined
            ? " · up to 100 in this feed"
            : ""}
        </Text>
      )}
    </View>
  );
}
function FeedScreen() {
  return (
    <Page title="Inspiration nearby">
      <ThemeCard />
      <Text style={s.section}>All drawings</Text>
      <ArtworkList />
    </Page>
  );
}
function TodayScreen() {
  const { day } = useSession();
  const nav = useNavigation<NativeStackNavigationProp<Routes>>();
  return (
    <Page title="Today we draw together">
      <ThemeCard />
      <Text style={s.section}>Drawings for today's theme</Text>
      <Action
        title="All works for this theme"
        quiet
        onPress={() =>
          nav.push("ThemeHistory", { themeTitle: themeForDay(day).title })
        }
      />
      <ArtworkList themeDay={day} />
    </Page>
  );
}
function ThemeHistoryScreen({
  route,
  navigation,
}: NativeStackScreenProps<Routes, "ThemeHistory">) {
  const { themeTitle } = route.params;
  return (
    <Page title={themeTitle}>
      <Action
        title="Back to theme of the day"
        quiet
        onPress={() => navigation.goBack()}
      />
      <Text style={s.section}>Drawings from every day with this theme</Text>
      <ArtworkList themeTitle={themeTitle} />
    </Page>
  );
}
function ProfileScreen() {
  const { backend, user } = useSession();
  const [error, setError] = useState("");
  return (
    <Page title="My gallery">
      <View style={s.panel}>
        <Text style={s.cardTitle}>{user!.displayName}</Text>
        <Text style={s.body}>{user!.email}</Text>
        <Action
          title="Log out"
          quiet
          onPress={() => {
            void backend.logout().catch((e) => setError(errorMessage(e)));
          }}
        />
        <Notice text={error} error />
      </View>
      <ArtworkList authorId={user!.id} />
    </Page>
  );
}
function EditorScreen() {
  const { backend, user, day, online } = useSession(),
    { width } = useWindowDimensions(),
    side = Math.max(180, Math.min(width - 88, 500));
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(day)),
    [loaded, setLoaded] = useState(false),
    [corrupt, setCorrupt] = useState(false);
  const [color, setColor] = useState<string>(PALETTE[0]),
    [brush, setBrush] = useState(16),
    [drawing, setDrawing] = useState(false);
  const [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const lock = useRef(false),
    key = draftKey(backend.mode, user!.id);
  const update = (change: (value: Draft) => Draft) => {
    setDraft((value) => {
      const next = change(value);
      return next.strokes.length ? next : { ...next, themeDay: day };
    });
    setMessage("");
    setError("");
  };
  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (mounted) {
          setDraft(parseDraft(raw));
          setLoaded(true);
        }
      })
      .catch((e) => {
        if (mounted) {
          setCorrupt(true);
          setLoaded(true);
          setError(errorMessage(e));
        }
      });
    return () => {
      mounted = false;
    };
  }, [key]);
  useEffect(() => {
    if (loaded)
      setDraft((d) => (d.strokes.length ? d : { ...d, themeDay: day }));
  }, [day, loaded]);
  const save = async (publish: boolean) => {
    if (lock.current || drawing || !loaded || corrupt) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    let published = false;
    try {
      const valid = validateDraft(draft, publish);
      await AsyncStorage.setItem(key, JSON.stringify(valid));
      if (publish) {
        await backend.publish(valid);
        published = true;
        setDraft(emptyDraft(day));
        await AsyncStorage.removeItem(key);
        setMessage(
          "Published! Your drawing is now in the main feed, your profile and its theme feed.",
        );
      } else setMessage("Draft saved on this device.");
    } catch (e) {
      setError(
        published
          ? "The drawing was published, but the local draft could not be deleted. Do not publish it again."
          : errorMessage(e),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const theme = themeForDay(draft.themeDay),
    disabled = busy || !loaded || corrupt || drawing;
  return (
    <Page title="Your blank canvas" drawing={drawing}>
      <View style={s.hero}>
        <Text style={s.eyebrow}>THEME · {theme.date}</Text>
        <Text style={s.cardTitle}>{theme.title}</Text>
        {draft.themeDay !== day && (
          <Text style={s.small}>
            This draft belongs to an earlier theme and will be published with
            its original date. Clear the canvas to draw today's theme.
          </Text>
        )}
      </View>
      {!loaded && <ActivityIndicator />}
      <View style={s.panel}>
        <TextInput
          accessibilityLabel="Drawing title"
          placeholder="Give your drawing a title"
          style={s.input}
          value={draft.title}
          onChangeText={(title) => update((d) => ({ ...d, title }))}
          editable={!disabled}
          maxLength={80}
        />
        <View style={s.palette}>
          {PALETTE.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={`Colour ${value}`}
              accessibilityState={{ selected: color === value, disabled }}
              disabled={disabled}
              onPress={() => setColor(value)}
              style={[
                s.swatch,
                {
                  backgroundColor: value,
                  borderColor: color === value ? "#243638" : "#C9CEC8",
                  borderWidth: color === value ? 3 : 1,
                },
              ]}
            />
          ))}
        </View>
        <View style={s.row}>
          {([8, 16, 28] as const).map((size, i) => (
            <Action
              key={size}
              title={["Thin", "Medium", "Thick"][i]!}
              quiet
              selected={brush === size}
              disabled={disabled}
              onPress={() => setBrush(size)}
            />
          ))}
        </View>
        <View style={s.canvasFrame}>
          <Canvas
            strokes={draft.strokes}
            side={side}
            color={color}
            width={brush}
            disabled={busy || !loaded || corrupt}
            onDrawing={setDrawing}
            onLimit={setMessage}
            onStroke={(stroke) =>
              update((d) => ({ ...d, strokes: [...d.strokes, stroke] }))
            }
          />
        </View>
        <Text style={s.small}>
          Draw with your finger or mouse · {draft.strokes.length}/40 strokes ·
          white is the eraser
        </Text>
        <View style={s.row}>
          <Action
            title="Undo stroke"
            quiet
            disabled={disabled || !draft.strokes.length}
            onPress={() => update(undoStroke)}
          />
          <Action
            title="Clear canvas"
            quiet
            disabled={disabled || !draft.strokes.length}
            onPress={() => setConfirm(true)}
          />
        </View>
        {confirm && (
          <View style={s.gap}>
            <Text style={s.body}>
              Clear the drawing and switch to today's theme?
            </Text>
            <Action
              title="Yes, clear"
              disabled={disabled}
              onPress={() => {
                update((d) => ({ ...clearCanvas(d), themeDay: day }));
                setConfirm(false);
              }}
            />
            <Action
              title="Keep drawing"
              quiet
              onPress={() => setConfirm(false)}
            />
          </View>
        )}
        <View style={s.row}>
          <Action
            title="Save draft"
            quiet
            disabled={disabled}
            onPress={() => {
              void save(false);
            }}
          />
          <Action
            title={busy ? "Saving…" : "Publish"}
            disabled={disabled || !online || !draft.strokes.length}
            onPress={() => {
              void save(true);
            }}
          />
        </View>
        <Notice text={message} />
        <Notice text={error} error />
        {corrupt && (
          <Action
            title="Delete damaged draft"
            quiet
            onPress={() => {
              void AsyncStorage.removeItem(key)
                .then(() => {
                  setDraft(emptyDraft(day));
                  setCorrupt(false);
                  setError("");
                })
                .catch((e) => setError(errorMessage(e)));
            }}
          />
        )}
        <Text style={s.small}>Save your draft before leaving the editor.</Text>
      </View>
    </Page>
  );
}
export default function App() {
  const [backend] = useState(createBackend),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [user, setUser] = useState<User | null>(null),
    [online, setOnline] = useState(false),
    [day, setDay] = useState(utcDay());
  useEffect(() => {
    let alive = true;
    let offAuth = () => { };
    const offConnection = backend.watchConnection(setOnline);
    void backend
      .init()
      .then(() => {
        if (alive) {
          offAuth = backend.watchAuth(setUser);
          setReady(true);
        }
      })
      .catch((e) => {
        if (alive) setError(errorMessage(e));
      });
    return () => {
      alive = false;
      offAuth();
      offConnection();
    };
  }, [backend]);
  useEffect(() => {
    const update = () => setDay(utcDay());
    const timer = setInterval(update, 1000),
      sub = AppState.addEventListener("change", (state) => {
        if (state === "active") update();
      });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  if (!ready)
    return (
      <SafeAreaProvider>
        <SafeAreaView
          style={[s.page, { justifyContent: "center", padding: 32 }]}
        >
          {error ? (
            <Notice text={error} error />
          ) : (
            <ActivityIndicator color="#35665A" />
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <Session.Provider value={{ backend, user, online, day }}>
        <NavigationContainer documentTitle={{ formatter: () => "DayCanvas" }}>
          <Stack.Navigator
            screenOptions={{ headerShown: false, animation: "fade" }}
          >
            {!user ? (
              <Stack.Screen name="Auth" component={AuthScreen} />
            ) : (
              <Stack.Group navigationKey={user.id}>
                <Stack.Screen name="Feed" component={FeedScreen} />
                <Stack.Screen name="Today" component={TodayScreen} />
                <Stack.Screen
                  name="ThemeHistory"
                  component={ThemeHistoryScreen}
                />
                <Stack.Screen name="Editor" component={EditorScreen} />
                <Stack.Screen name="Profile" component={ProfileScreen} />
              </Stack.Group>
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </Session.Provider>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F6F5EF" },
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    padding: 24,
    gap: 18,
    paddingBottom: 40,
  },
  brand: { backgroundColor: "#243638", borderRadius: 20, padding: 24, gap: 7 },
  logo: {
    fontSize: 30,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -1,
  },
  brandNote: { color: "#CAD7CB", fontSize: 10, letterSpacing: 1.8 },
  heading: {
    color: "#243638",
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -0.8,
  },
  section: { fontSize: 22, fontWeight: "700", color: "#243638" },
  mode: { color: "#65716B", fontSize: 12 },
  hero: { backgroundColor: "#E5EDDF", padding: 22, borderRadius: 20, gap: 12 },
  eyebrow: {
    color: "#35665A",
    fontWeight: "700",
    fontSize: 11,
    letterSpacing: 1,
  },
  heroTitle: {
    color: "#243638",
    fontSize: 34,
    fontWeight: "700",
    lineHeight: 40,
  },
  panel: {
    padding: 18,
    borderRadius: 20,
    borderColor: "#E0E4DA",
    borderWidth: 1,
    backgroundColor: "#FFFFFF",
    gap: 14,
  },
  gap: { gap: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  button: {
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: "#35665A",
    alignItems: "center",
  },
  quiet: { backgroundColor: "#EEF1E9" },
  selected: { borderColor: "#35665A", borderWidth: 2 },
  buttonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  input: {
    borderColor: "#CCD4CA",
    borderWidth: 1,
    padding: 14,
    borderRadius: 12,
    color: "#243638",
    fontSize: 15,
    backgroundColor: "#FAFBF7",
  },
  body: { color: "#46564F", fontSize: 15, lineHeight: 23 },
  small: { color: "#65716B", fontSize: 12, lineHeight: 19 },
  label: { color: "#243638", fontWeight: "700", fontSize: 14 },
  cardTitle: { color: "#243638", fontSize: 21, fontWeight: "700" },
  notice: { fontSize: 14, color: "#35665A", lineHeight: 22 },
  palette: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatch: { width: 32, height: 32, borderRadius: 16 },
  canvasFrame: {
    alignSelf: "center",
    borderWidth: 1,
    borderColor: "#D5DBD1",
    borderRadius: 5,
    overflow: "hidden",
  },
  artwork: {
    alignSelf: "center",
    borderWidth: 1,
    borderColor: "#EEF1E9",
    borderRadius: 10,
    overflow: "hidden",
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#E5EDDF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#35665A", fontWeight: "700" },
  footer: {
    color: "#7B877E",
    fontSize: 12,
    textAlign: "center",
    paddingTop: 12,
  },
});