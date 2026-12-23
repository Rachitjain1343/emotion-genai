import React, { useEffect, useState, useRef } from "react";
import { View, Text, Pressable } from "react-native";
import { request } from "./Account";
import { s, green, mint, Button, ink } from "./ui";
import { catalog, Habit } from "./routine";

type Point = { at: string; rating: number };
type Daily = {
  day: string;
  average: number | null;
  checks: number;
  habits: number;
  logged: number;
  goals: number;
};
type Report = {
  days: Daily[];
  moods: Record<string, number>;
  habits: Record<string, number>;
  average: number | null;
  rated: number;
  high: Point | null;
  low: Point | null;
  tip: string;
  reflection?: string;
  comparisons: Record<string, { days: number; r: number | null }>;
};

export function Reports({
  token,
  day,
  entries,
  goals,
  marks,
}: {
  token: string;
  day: string;
  entries: unknown[];
  goals: unknown[];
  marks: unknown[];
}) {
  const [days, period] = useState(1),
    [offset, shift] = useState(0);
  const [loaded, show] = useState<Report>(),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const [available, enable] = useState(false);
  const report = loaded?.days.length === days ? loaded : undefined;
  const sequence = useRef(0);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  async function load(cloud = false) {
    const id = ++sequence.current;
    if (!cloud) show(undefined);
    wait(true);
    warn("");
    try {
      const result = await request<Report>("reports", "POST", token, {
        days,
        offset,
        zone,
        cloud,
      });
      if (sequence.current === id) show(result);
    } catch {
      if (sequence.current === id)
        warn(
          cloud
            ? "AI reflection unavailable. Your report is still here."
            : "Could not load report. Refresh or sign in again.",
        );
    } finally {
      if (sequence.current === id) wait(false);
    }
  }
  useEffect(() => {
    request<{ cloud: boolean }>("ai/status", "GET", token)
      .then((res) => enable(res.cloud))
      .catch(() => enable(false));
  }, [token]);
  useEffect(() => {
    void load();
    return () => {
      sequence.current++;
    };
  }, [token, day, entries, goals, marks, days, offset, zone]);
  const total = (key: "checks" | "goals" | "habits" | "logged") =>
    report?.days.reduce((n, d) => n + d[key], 0) ?? 0;
  const hasData = total("checks") + total("goals") + total("logged") > 0;
  return (
    <>
      <View style={s.card}>
        <View style={s.row}>
          {[1, 7].map((n) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: days === n }}
              key={n}
              onPress={() => {
                period(n);
                shift(0);
              }}
              style={{
                flex: 1,
                padding: 14,
                borderRadius: 22,
                backgroundColor: n === days ? green : mint,
              }}
            >
              <Text
                style={[
                  s.text,
                  { textAlign: "center", color: n === days ? "white" : ink },
                ]}
              >
                {n === 1 ? "Daily" : "Weekly"}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Button
            soft
            label="Previous"
            disabled={offset + days > 365}
            onPress={() => shift(offset + days)}
          />
          <Button
            soft
            label="Next"
            disabled={!offset}
            onPress={() => shift(offset - days)}
          />
        </View>
        {busy && <Text style={s.hint}>Preparing your reflection…</Text>}
        {!!error && (
          <Text accessibilityRole="alert" style={s.text}>
            {error}
          </Text>
        )}
        {report && (
          <>
            <Text style={s.tag}>
              {report.days[0].day}
              {days === 7 ? " – " + report.days[6].day : ""}
            </Text>
            <Text style={s.hint}>
              {zone} · {total("checks")} check-ins · {report.rated} rated
            </Text>
            <Text style={s.h2}>
              {report.average === null
                ? "No mood ratings yet"
                : "Average mood · " + report.average + " / 5"}
            </Text>
            {report.high &&
              report.low &&
              report.high.rating !== report.low.rating && (
                <View style={s.stack}>
                  <Text style={s.text}>
                    High · {report.high.rating}/5 · {report.high.at}
                  </Text>
                  <Text style={s.text}>
                    Low · {report.low.rating}/5 · {report.low.at}
                  </Text>
                </View>
              )}
            {days === 7 && (
              <MoodWeek key={report.days[0].day} days={report.days} />
            )}
            {!!total("checks") && (
              <Text style={s.text}>
                {Object.entries(report.moods)
                  .map(([m, n]) => m + " " + n)
                  .join(" · ")}
              </Text>
            )}
          </>
        )}
      </View>
      {report && (
        <>
          <View style={s.card}>
            <Text style={s.h2}>Daily actions</Text>
            <Text style={s.text}>
              Goal completions logged · {total("goals")}
            </Text>
            <Text style={s.text}>
              Habits done · {total("habits")} Skipped ·{" "}
              {total("logged") - total("habits")}
            </Text>
            {Object.entries(report.habits).map(([k, n]) => (
              <Text key={k} style={s.hint}>
                {catalog[k as Habit]?.[1] ?? k} · {n}
              </Text>
            ))}
            {days === 7 && (
              <>
                <Text style={s.h2}>Mood and activity</Text>
                {Object.entries(report.comparisons).map(([k, c]) => (
                  <Text key={k} style={s.text}>
                    {k === "habits" ? "Habits" : "Goals"} ·{" "}
                    {c.r === null
                      ? "Insufficient variation or data"
                      : "r = " + c.r}{" "}
                    ({c.days} days)
                  </Text>
                ))}
                <Text style={s.hint}>
                  Pearson’s r compares daily mood with recorded completions.
                  Positive values mean they tend to rise together. At least four
                  rated days with variation are needed. Short samples cannot
                  establish cause.
                </Text>
              </>
            )}
          </View>
          <View style={[s.card, { backgroundColor: "#FFEBD7" }]}>
            <Text style={s.h2}>A small next step</Text>
            <Text style={s.text}>{report.tip}</Text>
            {available && hasData && (
              <>
                <Text style={s.hint}>
                  Generate once using OpenAI. This shares daily totals, mood
                  ratings averaged by day, emotion and habit counts, and
                  correlations. Journal text and goal titles stay private. AI
                  can make mistakes.
                </Text>
                <Button
                  label="Generate AI reflection"
                  disabled={busy}
                  onPress={() => load(true)}
                />
                {report.reflection && (
                  <Text accessibilityLiveRegion="polite" style={s.text}>
                    {report.reflection}
                  </Text>
                )}
              </>
            )}
          </View>
        </>
      )}
    </>
  );
}

function MoodWeek({ days }: { days: Daily[] }) {
  const [index, select] = useState(days.length - 1);
  const current = days[index];
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.tag}>YOUR WEEK · DAILY AVERAGES</Text>
      <View style={{ flexDirection: "row", gap: 2 }}>
        {days.map((d, i) => {
          const name = new Date(d.day + "T12:00:00").toLocaleDateString(
            "en-US",
            { weekday: "short" },
          );
          const active = index === i;
          return (
            <Pressable
              key={d.day}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={
                d.day +
                ", " +
                (d.average === null ? "no rating" : d.average + " out of 5")
              }
              onPress={() => select(i)}
              style={{
                flex: 1,
                alignItems: "center",
                gap: 6,
                paddingVertical: 9,
                borderRadius: 14,
                backgroundColor: active ? mint : "transparent",
              }}
            >
              <Text style={[s.hint, { fontWeight: "700", fontSize: 12 }]}>
                {d.average?.toFixed(1) ?? "–"}
              </Text>
              <View
                style={{
                  height: 85,
                  width: 13,
                  borderRadius: 10,
                  backgroundColor: "#EDF0EC",
                  justifyContent: "flex-end",
                }}
              >
                {d.average !== null && (
                  <View
                    style={{
                      height: `${20 * d.average}%`,
                      borderRadius: 10,
                      backgroundColor: active ? green : "#6C9C87",
                    }}
                  />
                )}
              </View>
              <Text style={[s.hint, { fontSize: 11 }]}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
      <View
        style={{
          gap: 4,
          padding: 14,
          backgroundColor: "#F1F6F2",
          borderRadius: 16,
        }}
      >
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {current.day} ·{" "}
          {current.average === null ? "No rating" : current.average + " / 5"}
        </Text>
        <Text style={s.hint}>
          {current.checks} {current.checks === 1 ? "check-in" : "check-ins"} ·{" "}
          {current.habits} {current.habits === 1 ? "habit" : "habits"} done ·{" "}
          {current.goals} {current.goals === 1 ? "goal" : "goals"} completed
        </Text>
      </View>
      <Text style={s.hint}>Tap a day for details. A dash means no rating.</Text>
    </View>
  );
}
