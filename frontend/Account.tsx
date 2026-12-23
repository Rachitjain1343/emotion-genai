import { Welcome } from "./Feeling";
import { Schedule, Mark, defaults } from "./routine";
import React, { useState, useEffect, useRef } from "react";
import { ScrollView, View, Text, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Brand, Button, s, paper } from "./ui";
import { base } from "./api";
import type { Entry } from "./CheckIn";
import type { Goal } from "./Panels";

export type Session = { name: string; token: string };
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function request<T>(
  path: string,
  method: string,
  token: string,
  body?: unknown,
): Promise<T> {
  const c = new AbortController();
  const timer = setTimeout(
    () => c.abort(),
    path === "agent/preview" || path === "ai/ask" || path === "reports"
      ? 100000
      : 10000,
  );
  try {
    const response = await fetch(base + "/v1/" + path, {
      method,
      signal: c.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok)
      throw new Failure(
        response.status,
        response.status === 429
          ? "Too many requests. Please wait a minute."
          : response.status === 503
            ? "Service temporarily unavailable. Please try again."
            : response.status === 401
              ? "Sign-in failed or session expired."
              : response.status === 409
                ? "Username already taken."
                : response.status === 404
                  ? "Record unavailable. Refresh to update."
                  : "Request failed. Check your input and database connection.",
      );
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
function describe(e: unknown) {
  return e instanceof Failure
    ? e.message
    : "Connection lost. Check the server and refresh before retrying.";
}

export function Login({ enter }: { enter: (session: Session) => void }) {
  const [name, user] = useState(""),
    [password, pass] = useState(""),
    [error, warn] = useState("");
  const [review, show] = useState(false);
  const [busy, wait] = useState(false);
  async function submit(path: string) {
    if (!/^[a-zA-Z0-9_]{3,32}$/.test(name.trim()) || password.length < 12) {
      warn("Check the username and password requirements.");
      return;
    }
    if (path === "register" && !review) {
      warn("");
      show(true);
      return;
    }
    wait(true);
    try {
      const { token } = await request<{ token: string }>(path, "POST", "", {
        username: name.trim(),
        password,
      });
      enter({ name: name.trim(), token });
    } catch (e) {
      warn(describe(e));
    } finally {
      wait(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 20,
        }}
      >
        <View
          style={[
            s.stack,
            { maxWidth: 460, width: "100%", alignSelf: "center" },
          ]}
        >
          <Brand />
          <Welcome />
          <View style={s.card}>
            <Text style={s.text}>
              Sign in to keep your check-ins, notes and goals together. Please
              use fictional details while testing.
            </Text>
            <Text style={s.hint}>
              Username · 3–32 letters, digits or underscores
            </Text>
            <TextInput
              style={[
                s.text,
                { backgroundColor: paper, padding: 14, borderRadius: 12 },
              ]}
              placeholder="Username"
              accessibilityLabel="Username"
              autoCapitalize="none"
              autoCorrect={false}
              value={name}
              maxLength={32}
              onChangeText={user}
            />
            <Text style={s.hint}>Password · 12–128 characters</Text>
            <TextInput
              style={[
                s.text,
                { backgroundColor: paper, padding: 14, borderRadius: 12 },
              ]}
              placeholder="Password"
              accessibilityLabel="Password"
              secureTextEntry
              value={password}
              maxLength={128}
              onChangeText={pass}
            />
            {!!error && (
              <Text accessibilityRole="alert" style={s.text}>
                {error}
              </Text>
            )}
            {review && (
              <>
                <Text style={s.h2}>Before you join</Text>
                <Text style={s.text}>
                  Check in at your own pace. Mood ratings are optional. View
                  daily or weekly summaries in Insights and set quiet hours in
                  Goals → View routine.
                </Text>
                <Text style={s.hint}>
                  Your journal, goals and habits are stored on the server.
                  OpenAI and device alerts start off. You can delete your
                  account in Privacy. This app does not offer medical care. For
                  temporary use, try guest mode.
                </Text>
                <Button
                  label="Continue and create account"
                  disabled={busy}
                  onPress={() => submit("register")}
                />
                <Button
                  soft
                  label="Go back"
                  disabled={busy}
                  onPress={() => show(false)}
                />
              </>
            )}
            {!review && (
              <>
                <Button
                  label="Sign in"
                  disabled={busy}
                  onPress={() => submit("login")}
                />
                <Button
                  soft
                  label="Create account"
                  disabled={busy}
                  onPress={() => submit("register")}
                />
              </>
            )}
          </View>
          <Button
            soft
            disabled={busy}
            label="Try without saving"
            onPress={() => enter({ name: "Guest", token: "" })}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

type Data = {
  routine: Schedule | null;
  marks: Mark[];
  entries: Entry[];
  goals: Goal[];
};
export function useHistory(
  session: Session,
  exit: () => void,
  privacy: () => void,
) {
  const [data, store] = useState<Data>({
    routine: null,
    marks: [],
    entries: [],
    goals: [],
  });
  const [error, warn] = useState(""),
    [busy, wait] = useState(!!session.token);
  const lock = useRef(false);
  const token = session.token;
  async function sync(path = "", method = "GET", body?: unknown, local?: Data) {
    if (!token) {
      if (local) store(local);
      return true;
    }
    if (lock.current) {
      warn("Sync in progress. Please retry your action when it finishes.");
      return false;
    }
    lock.current = true;
    wait(true);
    warn("");
    let committed = false;
    try {
      if (path) {
        await request(path, method, token, body);
        if (path === "logout") {
          exit();
          return true;
        }
        committed = true;
      }
      const fresh = await request<Data>("history", "GET", token);
      if (!Array.isArray(fresh.marks))
        throw new Failure(503, "Start the Phase 4 API, then refresh.");
      store({
        ...fresh,
        entries: fresh.entries.map((e) => ({ ...e, at: new Date(e.at) })),
      });
      return true;
    } catch (e) {
      if (e instanceof Failure && e.status === 401) {
        exit();
        return false;
      }
      warn(
        committed ? "Saved. Refresh to see the updated history." : describe(e),
      );
      return committed;
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    if (token) void sync();
  }, [token]);
  const add = (entry: Entry) =>
    sync(
      "entries",
      "POST",
      {
        mood: entry.mood,
        rating: entry.rating,
        intensity: entry.intensity,
        note: entry.note,
      },
      { ...data, entries: [entry, ...data.entries] },
    );
  const remove = (e: Entry) =>
    sync("entries/" + e.id, "DELETE", undefined, {
      ...data,
      entries: data.entries.filter((item) => item !== e),
    });
  function change(action: "add" | "toggle" | "remove", g: Goal) {
    const goals =
      action === "add"
        ? [...data.goals, g]
        : action === "remove"
          ? data.goals.filter((item) => item !== g)
          : data.goals.map((item) =>
              item === g ? { ...item, done: !g.done } : item,
            );
    const local = { ...data, goals };
    if (action === "add")
      return sync("goals", "POST", { title: g.title }, local);
    if (action === "remove")
      return sync("goals/" + g.id, "DELETE", undefined, local);
    return sync("goals/" + g.id, "PATCH", { done: !g.done }, local);
  }
  const controls = (
    <View style={{ gap: 8 }}>
      <Text style={s.hint}>
        {token
          ? session.name + " · " + (busy ? "Syncing…" : "Account history")
          : "Guest · Reloading or leaving clears all data."}
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={s.text}>
          {error}
        </Text>
      )}
      <View style={[s.row, { flexWrap: "wrap" }]}>
        {!!token && <Button soft label="Privacy" onPress={privacy} />}
        {!!token && (
          <Button soft disabled={busy} label="Refresh" onPress={() => sync()} />
        )}
        <Button
          soft
          disabled={busy}
          label={token ? "Sign out" : "Leave guest"}
          onPress={() => (token ? sync("logout", "POST") : exit())}
        />
        {!!error && <Button soft label="Lock" onPress={exit} />}
      </View>
    </View>
  );
  const save = (routine: Schedule) =>
    sync("routine", "POST", routine, { ...data, routine });
  const mark = (m: Mark) => {
    const rest = data.marks.filter(
      (i) => i.day !== m.day || i.habit !== m.habit,
    );
    return sync("habits", "POST", m, {
      ...data,
      marks: m.status === "reset" ? rest : [...rest, m],
    });
  };
  return {
    ...data,
    settings: data.routine ?? defaults,
    refresh: () => sync(),
    save,
    mark,
    add,
    remove,
    change,
    controls,
  };
}
