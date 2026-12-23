import React, { useState, useEffect } from "react";
import { View, Text, TextInput, Switch } from "react-native";
import { Session, request, Failure } from "./Account";
import { Button, s, paper } from "./ui";

type Access = { enabled: boolean; configured: boolean };
export function Privacy({
  session,
  exit,
}: {
  session: Session;
  exit: () => void;
}) {
  const [access, set] = useState<Access>();
  const [mode, open] = useState<"delete" | "password" | "clear">();
  const [password, pass] = useState(""),
    [next, replace] = useState(""),
    [confirmation, type] = useState("");
  const [busy, wait] = useState(false),
    [message, notify] = useState("");
  const token = session.token;
  useEffect(() => {
    request<Access>("privacy", "GET", token)
      .then(set)
      .catch(() => notify("Privacy settings unavailable. Sign in again."));
  }, [token]);
  function reset() {
    open(undefined);
    pass("");
    replace("");
    type("");
  }
  async function run(kind: "delete" | "password" | "clear" | "toggle") {
    wait(true);
    notify("");
    try {
      if (kind === "toggle" && access) {
        const result = await request<{ enabled: boolean }>(
          "privacy",
          "POST",
          token,
          { enabled: !access.enabled },
        );
        set({ ...access, ...result });
        notify(
          result.enabled
            ? "Cloud features available on request."
            : "New cloud requests are blocked.",
        );
      } else if (kind === "clear") {
        const result = await request<{ removed: number }>(
          "vectors",
          "DELETE",
          token,
        );
        notify("Search vectors removed · " + result.removed);
        reset();
      } else if (kind === "password" || kind === "delete") {
        if (kind === "password")
          await request("password", "POST", token, {
            password,
            new_password: next,
          });
        else await request("account", "DELETE", token, { password });
        exit();
      }
    } catch (e) {
      const code = e instanceof Failure ? e.status : 0;
      notify(
        code === 403
          ? "Check your current password."
          : code === 429
            ? "Too many requests. Wait a minute before retrying."
            : code === 401
              ? "Session expired. Sign in again."
              : "Unable to verify the change. Check your connection and account before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  const input = [
    s.text,
    { backgroundColor: paper, padding: 14, borderRadius: 12 },
  ];
  return (
    <>
      <View style={s.card}>
        <Text style={s.h2}>Your data and AI</Text>
        <Text style={s.text}>
          Your account saves check-ins, journal text, goals, routine settings
          and habit activity on the server. Use fictional data while testing.
          Emotion is a reflection tool and cannot provide medical or emergency
          care.
        </Text>
        <View style={s.row}>
          <Text style={[s.text, { flex: 1 }]}>Allow OpenAI features</Text>
          <Switch
            accessibilityLabel="Allow OpenAI features"
            disabled={
              !access || busy || (!access.configured && !access.enabled)
            }
            value={access?.enabled ?? false}
            onValueChange={() => run("toggle")}
          />
        </View>
        <Text style={s.hint}>
          Off by default. When enabled, you still choose each cloud request.
          OpenAI may receive your question, journal passages for embeddings,
          report statistics or planner instructions. Turning this off blocks
          future requests. It cannot recall information already shared.
        </Text>
        {access && !access.configured && (
          <Text style={s.hint}>
            No AI provider key is configured. Local journal search still works.
          </Text>
        )}
        <Text style={s.hint}>
          Clearing search vectors keeps your original notes. Using journal
          search again recreates the vectors.
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Account controls</Text>
        {!mode ? (
          <>
            {(["clear", "password", "delete"] as const).map((m, i) => (
              <Button
                key={m}
                soft
                label={
                  ["Clear search vectors", "Change password", "Delete account"][
                    i
                  ]
                }
                disabled={busy}
                onPress={() => {
                  notify("");
                  open(m);
                }}
              />
            ))}
          </>
        ) : (
          <>
            {mode === "clear" ? (
              <Text style={s.text}>
                Remove stored search vectors from this account?
              </Text>
            ) : (
              <>
                <Text style={s.text}>
                  {mode === "delete"
                    ? "Permanently erase this account and all linked records from the active database. This cannot be undone. Other devices may still have scheduled local reminders."
                    : "Changing your password signs you out on all devices."}
                </Text>
                <TextInput
                  secureTextEntry
                  accessibilityLabel="Current password"
                  placeholder="Current password"
                  value={password}
                  onChangeText={pass}
                  maxLength={128}
                  style={input}
                />
                {mode === "password" ? (
                  <TextInput
                    secureTextEntry
                    accessibilityLabel="New password"
                    placeholder="New password (12–128 characters)"
                    value={next}
                    onChangeText={replace}
                    maxLength={128}
                    style={input}
                  />
                ) : (
                  <TextInput
                    accessibilityLabel="Type DELETE"
                    autoCorrect={false}
                    autoCapitalize="characters"
                    placeholder="Type DELETE"
                    value={confirmation}
                    onChangeText={type}
                    style={input}
                  />
                )}
              </>
            )}
            <Button
              label={
                mode === "delete"
                  ? "Permanently delete account"
                  : mode === "clear"
                    ? "Confirm removal"
                    : "Save password"
              }
              disabled={
                busy ||
                (mode !== "clear" && password.length < 12) ||
                (mode === "delete" && confirmation !== "DELETE") ||
                (mode === "password" && (next.length < 12 || next === password))
              }
              onPress={() => run(mode)}
            />
            <Button
              soft
              label="Cancel"
              disabled={busy}
              onPress={() => {
                reset();
                notify("");
              }}
            />
          </>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={s.text}>
            {message}
          </Text>
        )}
      </View>
    </>
  );
}
