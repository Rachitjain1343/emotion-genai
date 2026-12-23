import React, { useEffect, useState } from "react";
import { View, Text, Switch } from "react-native";
import { request, Failure } from "./Account";
import { catalog, Habit } from "./routine";
import { s, Button, Field, mint } from "./ui";

type Action =
  | { kind: "goal"; title: string }
  | { kind: "reminder"; habit: Habit; requested: string; time: string };
type Proposal = { ticket: string; actions: Action[] };
export function Planner({
  token,
  refresh,
}: {
  token: string;
  refresh: () => Promise<boolean>;
}) {
  const [text, edit] = useState("");
  const [pending, review] = useState<Proposal>();
  const [busy, wait] = useState(false);
  const [available, enable] = useState(false);
  const [cloud, send] = useState(false);
  const [message, notify] = useState("");
  useEffect(() => {
    request<{ cloud: boolean }>("ai/status", "GET", token)
      .then((r) => enable(r.cloud))
      .catch(() => enable(false));
  }, [token]);
  async function plan() {
    wait(true);
    notify("");
    try {
      review(
        await request<Proposal>("agent/preview", "POST", token, {
          text: text.trim(),
          cloud,
        }),
      );
    } catch (e) {
      notify(
        e instanceof Failure && e.status === 422
          ? "Try one goal or a routine with a time, using the example below."
          : "Could not create a preview. Check your connection or sign in again.",
      );
    } finally {
      wait(false);
      send(false);
    }
  }
  async function decide(choice: "confirm" | "cancel") {
    if (!pending) return;
    wait(true);
    try {
      await request("agent/decision", "POST", token, {
        ticket: pending.ticket,
        choice,
      });
      review(undefined);
      if (choice === "confirm") {
        edit("");
        const updated = await refresh();
        notify(
          updated
            ? "Changes saved. Review them in Goals or View routine."
            : "Saved. Tap Refresh to update this device.",
        );
      } else notify("Preview discarded. No changes made.");
    } catch (e) {
      if (e instanceof Failure && e.status === 409) {
        review(undefined);
        notify(
          "This preview is no longer valid. Refresh and check your goals and routine before trying again.",
        );
      } else
        notify("Could not verify the result. Refresh to check your account.");
    } finally {
      wait(false);
    }
  }
  return (
    <View style={s.card}>
      <Text style={s.tag}>ACTION PLANNER</Text>
      <Text style={s.h2}>Plan a goal or reminder</Text>
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {message}
        </Text>
      )}
      {pending ? (
        <>
          <Text style={s.hint}>
            Review before saving · Expires in 10 minutes
          </Text>
          {pending.actions.map((a) => (
            <View
              key={a.kind}
              style={{
                padding: 16,
                borderRadius: 15,
                backgroundColor: mint,
                gap: 8,
              }}
            >
              {a.kind === "goal" ? (
                <Text style={s.text}>Add goal · {a.title}</Text>
              ) : (
                <>
                  <Text style={s.text}>
                    Enable {catalog[a.habit][1]} daily at {a.time} local time
                  </Text>
                  {a.requested !== a.time && (
                    <Text style={s.hint}>
                      {a.requested} conflicts with quiet hours or another
                      reminder. This is the next free time.
                    </Text>
                  )}
                  <Text style={s.hint}>
                    This updates your routine. Device alerts still require
                    separate permission.
                  </Text>
                </>
              )}
            </View>
          ))}
          <Button
            label="Confirm changes"
            disabled={busy}
            onPress={() => decide("confirm")}
          />
          <Button
            label="Discard preview"
            soft
            disabled={busy}
            onPress={() => decide("cancel")}
          />
        </>
      ) : (
        <>
          <Text style={s.hint}>
            Try “Goal: Read 10 pages; breakfast at 08:30” or either part alone.
            Use 24-hour local time.
          </Text>
          <Text style={s.hint}>
            Routine names · {Object.keys(catalog).join(", ")}
          </Text>
          {!busy ? (
            <Field label="Plan an action" value={text} set={edit} />
          ) : (
            <Text style={s.text}>Working…</Text>
          )}
          {available && (
            <View style={s.row}>
              <Text style={[s.text, { flex: 1 }]}>
                Send just this instruction to OpenAI to interpret natural
                language
              </Text>
              <Switch
                accessibilityLabel="Use OpenAI for this plan"
                disabled={busy}
                value={cloud}
                onValueChange={send}
              />
            </View>
          )}
          <Button
            label={cloud ? "Preview with OpenAI" : "Preview changes"}
            disabled={!text.trim() || busy}
            onPress={plan}
          />
        </>
      )}
    </View>
  );
}
