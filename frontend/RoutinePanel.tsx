import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Switch,
  TextInput,
  Platform,
  AppState,
} from "react-native";
import { s, Button, paper } from "./ui";
import {
  catalog,
  keys,
  Schedule,
  Mark,
  dayOf,
  clock,
  quiet,
  valid,
  rows,
} from "./routine";
import { permission, schedule } from "./alerts";

export function useAlerts(settings: Schedule, marks: Mark[], day: string) {
  const [enabled, set] = useState(false);
  const [resume, refresh] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh((n) => n + 1);
    });
    return () => subscription.remove();
  }, [enabled]);
  const [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    schedule(enabled ? settings : undefined, marks)
      .then(() => {
        if (live) warn("");
      })
      .catch(() => {
        if (live)
          warn(
            "Could not update device reminders. Check notification permissions and try again.",
          );
      });
    return () => {
      live = false;
    };
  }, [settings, marks, day, enabled, resume]);
  useEffect(
    () => () => {
      void schedule().catch(() => {});
    },
    [],
  );
  async function toggle() {
    if (enabled) {
      set(false);
      return;
    }
    try {
      if (await permission()) set(true);
      else
        warn(
          "Notifications are off in device settings. In-app reminders still work.",
        );
    } catch {
      warn("Unable to request notification permission.");
    }
  }
  return Platform.OS === "web" ? (
    <Text style={s.hint}>
      Web reminders appear on Home while the app is open.
    </Text>
  ) : (
    <View style={s.stack}>
      <Button
        soft
        onPress={toggle}
        label={
          enabled ? "Turn off device reminders" : "Enable device reminders"
        }
      />
      <Text style={s.hint}>
        Opt in each session. Schedules up to seven days on this device. Signing
        out cancels pending reminders.
      </Text>
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

type Props = { now: Date; settings: Schedule; marks: Mark[] };
export function Summary({
  now,
  settings,
  marks,
  open,
}: Props & { open: () => void }) {
  const daily = rows(now, settings, marks).filter((r) => r.enabled);
  const upcoming = daily.filter((r) => r.active);
  const due = upcoming.filter((r) => r.when <= clock(now)).pop();
  const next = due ?? upcoming[0];
  return (
    <View style={[s.card, { backgroundColor: "#FFEBD7" }]}>
      <Text style={s.tag}>
        DAILY ROUTINE · {daily.filter((r) => r.mark?.status === "done").length}{" "}
        OF {daily.length} DONE
      </Text>
      <Text style={s.h2} accessibilityLiveRegion="polite">
        {quiet(settings, clock(now))
          ? "Quiet hours"
          : next
            ? (due ? "Reminder" : "Up next") +
              " · " +
              next.when +
              " · " +
              catalog[next.habit][1]
            : "No more reminders today"}
      </Text>
      {next && !quiet(settings, clock(now)) && (
        <Text style={s.text}>{catalog[next.habit][2]}</Text>
      )}
      <Button label="View routine" onPress={open} />
    </View>
  );
}

function Time({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
}) {
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      maxLength={5}
      placeholder="HH:MM"
      onChangeText={onChange}
      style={[
        s.text,
        {
          backgroundColor: paper,
          padding: 10,
          width: 82,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: valid(value) ? "#DBDFD5" : "#9C3922",
        },
      ]}
    />
  );
}
export function RoutinePanel({
  now,
  settings,
  marks,
  save,
  mark,
  alerts,
  go,
}: {
  now: Date;
  settings: Schedule;
  marks: Mark[];
  save: (s: Schedule) => Promise<boolean>;
  mark: (m: Mark) => Promise<boolean>;
  alerts: React.ReactNode;
  go: (p: "Goals" | "Journal") => void;
}) {
  const [draft, edit] = useState<Schedule>();
  const later = new Date(now.getTime() + 15 * 60000);
  if (draft) {
    const ok = [
      draft.quietStart,
      draft.quietEnd,
      ...Object.values(draft.items).map((i) => i.time),
    ].every(valid);
    return (
      <View style={s.card}>
        <Text style={s.h2}>Edit reminders</Text>
        <Text style={s.hint}>
          Local time · Use 24-hour HH:MM. Set both quiet times equal to allow
          reminders all day.
        </Text>
        <View style={s.row}>
          <Text style={s.text}>Quiet</Text>
          <Time
            label="Quiet start"
            value={draft.quietStart}
            onChange={(quietStart) => edit({ ...draft, quietStart })}
          />
          <Text>to</Text>
          <Time
            label="Quiet end"
            value={draft.quietEnd}
            onChange={(quietEnd) => edit({ ...draft, quietEnd })}
          />
        </View>
        {keys.map((k) => {
          const [time, label] = catalog[k];
          const item = draft.items[k] ?? { time, enabled: true };
          function update(patch: Partial<typeof item>) {
            if (draft)
              edit({
                ...draft,
                items: { ...draft.items, [k]: { ...item, ...patch } },
              });
          }
          return (
            <View key={k} style={s.row}>
              <Text style={[s.text, { flex: 1 }]}>{label}</Text>
              <Time
                label={label + " time"}
                value={item.time}
                onChange={(time) => update({ time })}
              />
              <Switch
                accessibilityLabel={label}
                value={item.enabled}
                onValueChange={(enabled) => update({ enabled })}
              />
            </View>
          );
        })}
        {!ok && <Text style={s.text}>Enter valid times such as 08:30.</Text>}
        <Button
          label="Save schedule"
          disabled={!ok}
          onPress={async () => {
            if (await save(draft)) edit(undefined);
          }}
        />
        <Button soft label="Cancel" onPress={() => edit(undefined)} />
      </View>
    );
  }
  const today = rows(now, settings, marks).filter((r) => r.enabled);
  return (
    <>
      <View style={s.card}>
        <Text style={s.h2}>
          {today.filter((r) => r.mark?.status === "done").length} of{" "}
          {today.length} habits done
        </Text>
        <Text style={s.hint}>
          {settings.quietStart === settings.quietEnd
            ? "Quiet hours off"
            : "Quiet hours · " +
              settings.quietStart +
              " – " +
              settings.quietEnd}
        </Text>
        <Button label="Edit reminders" onPress={() => edit(settings)} />
        {alerts}
      </View>
      {today.map(({ habit, day, when, mark: m }) => {
        const [, title, body] = catalog[habit];
        const finished = m?.status === "done" || m?.status === "skip";
        return (
          <View key={habit} style={s.card}>
            <Text style={s.tag}>
              {when} ·{" "}
              {finished
                ? m.status === "done"
                  ? "DONE"
                  : "SKIPPED"
                : quiet(settings, when)
                  ? "SILENT"
                  : m
                    ? "SNOOZED"
                    : "PLANNED"}
            </Text>
            <Text style={s.h2}>{title}</Text>
            <Text style={s.text}>{body}</Text>
            {!finished && (habit === "plan" || habit === "reflect") && (
              <Button
                soft
                label={habit === "plan" ? "Review goals" : "Write a reflection"}
                onPress={() => go(habit === "plan" ? "Goals" : "Journal")}
              />
            )}
            {finished ? (
              <Button
                soft
                label="Undo"
                onPress={() => mark({ habit, day, status: "reset" })}
              />
            ) : (
              <View style={[s.row, { flexWrap: "wrap" }]}>
                <Button
                  label="Done"
                  onPress={() => mark({ habit, day, status: "done" })}
                />
                <Button
                  soft
                  label="Skip"
                  onPress={() => mark({ habit, day, status: "skip" })}
                />
                {when <= clock(now) &&
                  dayOf(later) === day &&
                  !quiet(settings, clock(later)) && (
                    <Button
                      soft
                      label="+15 min"
                      onPress={() =>
                        mark({
                          habit,
                          day,
                          status: "later",
                          snooze: clock(later),
                        })
                      }
                    />
                  )}
              </View>
            )}
          </View>
        );
      })}
    </>
  );
}
export function Week({ now, marks }: { now: Date; marks: Mark[] }) {
  return (
    <View style={s.card}>
      <Text style={s.h2}>Habits completed · Last 7 days</Text>
      {Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const done = marks.filter(
          (m) => m.day === dayOf(d) && m.status === "done",
        );
        return (
          <View key={i} style={s.row}>
            <Text style={[s.text, { flex: 1 }]}>
              {i === 0 ? "Today" : d.toLocaleDateString()}
            </Text>
            <Text style={s.h2}>{done.length}</Text>
          </View>
        );
      })}
    </View>
  );
}
