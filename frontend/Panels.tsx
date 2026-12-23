import { Feeling, feelings } from "./Feeling";
import React, { useState } from "react";
import { Text, View, Pressable } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { moods, preview } from "./api";
import { Entry, faces, Mood } from "./CheckIn";
import { green, s, Button, Field, mint } from "./ui";

export type Goal = { id?: number; title: string; done: boolean };
export function Goals({
  goals,
  change,
  compact = false,
}: {
  goals: Goal[];
  change: (action: "add" | "toggle" | "remove", g: Goal) => Promise<boolean>;
  compact?: boolean;
}) {
  const [draft, edit] = useState("");
  return (
    <View style={[s.card, { flexGrow: 1 }]}>
      <Text style={s.h2}>My goals</Text>
      <Text style={s.hint}>
        {goals.length
          ? goals.filter((g) => g.done).length +
            " of " +
            goals.length +
            " complete"
          : "Choose one small step to start."}
      </Text>
      {goals.map((g, i) => (
        <View key={i} style={s.row}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: g.done }}
            accessibilityLabel={g.title}
            style={[s.row, { flex: 1, minHeight: 44 }]}
            onPress={() => change("toggle", g)}
          >
            <Feather
              name={g.done ? "check-square" : "square"}
              size={22}
              color={green}
            />
            <Text
              style={[
                s.text,
                {
                  flex: 1,
                  textDecorationLine: g.done ? "line-through" : "none",
                },
              ]}
            >
              {g.title}
            </Text>
          </Pressable>
          {!compact && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"Remove " + g.title}
              style={{ padding: 12 }}
              onPress={() => change("remove", g)}
            >
              <Feather name="x" size={20} color={green} />
            </Pressable>
          )}
        </View>
      ))}
      {!compact && (
        <>
          <Field label="New goal" value={draft} set={edit} />
          <Button
            label="Add goal"
            disabled={!draft.trim()}
            onPress={async () => {
              if (await change("add", { title: draft.trim(), done: false }))
                edit("");
            }}
          />
        </>
      )}
    </View>
  );
}

export function Journal({
  entries,
  add,
  remove,
}: {
  entries: Entry[];
  add: (e: Entry) => Promise<boolean>;
  remove: (e: Entry) => void;
}) {
  const [draft, edit] = useState("");
  return (
    <>
      <View style={s.card}>
        <Field label="Write a reflection" value={draft} set={edit} />
        <Button
          label="Add note"
          disabled={!draft.trim()}
          onPress={async () => {
            if (await add({ at: new Date(), note: draft.trim() })) edit("");
          }}
        />
      </View>
      {entries.length === 0 && (
        <Text style={s.hint}>Your notes and check-ins will appear here.</Text>
      )}
      {entries.map((e, i) => (
        <View key={i} style={s.card}>
          <Text style={s.hint}>{e.at.toLocaleString()}</Text>
          {e.mood && (
            <Text style={s.h2}>
              {faces[moods.indexOf(e.mood)]} {e.mood}
              {e.rating ? " · " + e.rating + "/5 mood" : ""}
              {e.intensity ? " · " + e.intensity + "/10 intensity" : ""}
            </Text>
          )}
          {!!e.note && <Text style={s.text}>{e.note}</Text>}
          <Button soft label="Remove entry" onPress={() => remove(e)} />
        </View>
      ))}
    </>
  );
}

export function Insights({ entries }: { entries: Entry[] }) {
  const checks = entries.filter((e) => e.mood);
  return (
    <View style={[s.card, { flexGrow: 1 }]}>
      <Text style={s.h2}>Mood breakdown</Text>
      <Text style={s.hint}>
        {checks.length
          ? checks.length + " total check-ins"
          : "Check in to see your mood counts."}
      </Text>
      {moods.map((m) => {
        const n = checks.filter((e) => e.mood === m).length;
        return (
          <View key={m} style={s.row}>
            <Text style={[s.text, { width: 90 }]}>{m}</Text>
            <View
              style={{
                flex: 1,
                height: 10,
                borderRadius: 5,
                backgroundColor: mint,
              }}
            >
              <View
                style={{
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: green,
                  width: ((100 * n) / (checks.length || 1) +
                    "%") as `${number}%`,
                }}
              />
            </View>
            <Text style={s.text}>{n}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function Companion({
  mood,
  journal,
  check,
}: {
  mood?: Mood;
  journal: () => void;
  check: () => void;
}) {
  const [message, set] = useState("");
  const [busy, wait] = useState(false);
  async function ask() {
    if (!mood) return;
    wait(true);
    try {
      set(await preview(mood));
    } catch {
      set("Couldn’t reach the API. Try again or write in your journal.");
    } finally {
      wait(false);
    }
  }
  return (
    <View
      style={[
        s.card,
        mood && { backgroundColor: feelings[mood][0], borderWidth: 0 },
      ]}
    >
      <View style={s.row}>
        {mood && <Feeling mood={mood} />}
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.tag}>GUIDED PAUSE</Text>
          <Text style={s.text}>
            {mood ? "Your latest mood · " + mood : "Start with a check-in"}
          </Text>
        </View>
      </View>
      {mood && (
        <Text style={s.h2}>
          {
            {
              Happy: "Want to hold on to this moment?",
              Sad: "You can take a break here. Your goals can wait.",
              Calm: "What would you like to carry into the rest of your day?",
              Stressed: "Let’s take one thing at a time.",
              Tired: "It’s okay to call it a day.",
              Motivated: "Where would you like to start?",
            }[mood]
          }
        </Text>
      )}
      <Text style={s.hint}>
        Ask for a guided question. Only the mood label is shared with the
        server.
      </Text>
      {message && !message.startsWith("Couldn’t") ? null : mood ? (
        <Button
          label={busy ? "Loading…" : "Get reflection question"}
          disabled={busy}
          onPress={ask}
        />
      ) : (
        <Button label="Check in" onPress={check} />
      )}
      {!!message && (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            s.h2,
            { backgroundColor: mint, padding: 18, borderRadius: 16 },
          ]}
        >
          {message}
        </Text>
      )}
      <Button soft label="Open journal" onPress={journal} />
    </View>
  );
}
