import type { Mood } from "./CheckIn";
import React, { useState, useEffect } from "react";
import { View, Text, Switch, Pressable } from "react-native";
import { request } from "./Account";
import { s, Field, Button, mint, green, ink } from "./ui";

type Reply = {
  answer: string;
  counts: Record<string, number>;
  sources: { id: number; at: string; text: string }[];
  mode: string;
  tokens: number | null;
};
type Turn = Reply & { question: string; period: number };

export function Reflection({ token, mood }: { token: string; mood?: Mood }) {
  const [available, configure] = useState(false);
  const starters = available
    ? [
        mood
          ? "I feel " + mood.toLowerCase() + ". Can we talk about it?"
          : "Can you help me name what I’m feeling?",
        "What’s one small thing I could try today?",
      ]
    : [mood || "Calm", "Walk", "Sleep"].filter((v, i, a) => a.indexOf(v) === i);
  const [question, edit] = useState("");

  const [cloud, send] = useState(false);
  const [memory, allow] = useState(false);
  const [period, range] = useState(7);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [turns, display] = useState<Turn[]>([]);
  useEffect(() => {
    request<{ cloud: boolean }>("ai/status", "GET", token)
      .then((r) => configure(r.cloud))
      .catch(() => configure(false));
  }, [token]);
  async function ask() {
    wait(true);
    warn("");
    try {
      const result = await request<Reply>("ai/ask", "POST", token, {
        question: question.trim(),
        cloud,
        memory,
        period,
      });
      display([{ ...result, question, period }, ...turns].slice(0, 5));
      edit("");
    } catch {
      warn(
        "I couldn’t get a reply. Your question is still here. Check your connection and try again.",
      );
    } finally {
      wait(false);
      send(false);
      allow(false);
    }
  }
  return (
    <>
      <View style={s.card}>
        <Text style={s.tag}>
          {available ? "AI REFLECTION" : "JOURNAL SEARCH"}
        </Text>
        <Text style={s.h2}>
          {available
            ? "What would you like to talk about?"
            : "Find a moment in your journal"}
        </Text>
        <Text style={s.hint}>
          {available
            ? "Each question starts fresh. Pick a starter or use your own words."
            : "Choose a word or type one you remember."}
        </Text>
        {!busy && !question && (
          <View style={[s.row, { flexWrap: "wrap" }]}>
            {starters.map((text) => (
              <Pressable
                accessibilityRole="button"
                key={text}
                onPress={() => edit(text)}
                style={({ pressed }) => ({
                  padding: 12,
                  borderRadius: 18,
                  backgroundColor: pressed ? mint : "#EFF5F1",
                })}
              >
                <Text style={[s.text, { color: green }]}>{text}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {!busy ? (
          <Field
            label="Ask about a moment or feeling"
            value={question}
            set={edit}
          />
        ) : (
          <Text style={s.text}>{question}</Text>
        )}
        <View style={s.row}>
          <Text style={[s.text, { flex: 1 }]}>
            Use my journal for this question
          </Text>
          <Switch
            accessibilityLabel="Use journal"
            disabled={busy}
            value={memory}
            onValueChange={allow}
          />
        </View>
        {memory && (
          <>
            <Text style={s.hint}>
              Search up to 30 recent notes and check-ins. The database stores
              search vectors until you delete the corresponding entries.
            </Text>
            <View style={[s.row, { flexWrap: "wrap" }]}>
              {[1, 7, 30].map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityState={{ selected: n === period }}
                  disabled={busy}
                  onPress={() => range(n)}
                  style={{
                    backgroundColor: n === period ? green : mint,
                    borderRadius: 24,
                    padding: 14,
                  }}
                >
                  <Text style={{ color: n === period ? "white" : ink }}>
                    {n === 1 ? "24 hours" : n + " days"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        {available ? (
          <>
            <View style={s.row}>
              <Text style={[s.text, { flex: 1 }]}>
                Send to OpenAI this time
              </Text>
              <Switch
                accessibilityLabel="Use OpenAI"
                disabled={busy}
                value={cloud}
                onValueChange={send}
              />
            </View>
            <Text style={s.hint}>
              OpenAI receives your question. With journal access, up to 30
              recent entries can also be sent for embedding, plus selected
              excerpts and mood counts for the answer. AI can make mistakes.
            </Text>
          </>
        ) : (
          <Text style={s.hint}>
            Allow journal access for this search. Your entries stay on this
            server. Check Privacy for AI options.
          </Text>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={s.text}>
            {error}
          </Text>
        )}
        <Button
          label={busy ? "Working…" : cloud ? "Ask OpenAI" : "Search journal"}
          onPress={ask}
          disabled={busy || !question.trim() || (!cloud && !memory)}
        />
      </View>
      {turns.length > 0 && (
        <Text style={s.hint}>
          Up to five replies stay here until you leave this screen.
        </Text>
      )}
      {turns.map((r, i) => (
        <View key={i} style={s.card}>
          <Text style={s.tag}>
            {r.mode}
            {r.tokens ? " · " + r.tokens + " chat tokens" : ""}
          </Text>
          <Text
            style={[
              s.text,
              {
                backgroundColor: mint,
                alignSelf: "flex-end",
                borderRadius: 18,
                padding: 12,
              },
            ]}
          >
            {r.question}
          </Text>
          <Text accessibilityLiveRegion="polite" style={s.text}>
            {r.answer}
          </Text>
          {!!Object.keys(r.counts).length && (
            <Text style={s.hint}>
              Mood counts in sampled entries · {r.period}d{"\n"}
              {Object.entries(r.counts)
                .map(([m, n]) => m + " " + n)
                .join(" · ")}
            </Text>
          )}
          {r.sources.map((source, j) => (
            <View
              key={j}
              style={{ backgroundColor: mint, padding: 14, borderRadius: 14 }}
            >
              <Text style={s.hint}>
                Journal #{source.id} ·{" "}
                {new Date(source.at).toLocaleDateString()}
              </Text>
              <Text style={s.text}>{source.text}</Text>
            </View>
          ))}
        </View>
      ))}
    </>
  );
}
