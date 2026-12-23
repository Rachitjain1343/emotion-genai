export const catalog = {
  shower: ["07:00", "Morning shower", "Ready for a morning shower?"],
  breakfast: ["08:00", "Breakfast", "What sounds good for breakfast today?"],
  plan: ["09:00", "Plan the day", "Choose a goal to focus on today."],
  water: ["11:00", "Water break", "Time for a sip of water?"],
  lunch: [
    "13:00",
    "Lunch",
    "Lunch break? Beans or lentils add both fibre and protein.",
  ],
  snack: [
    "16:00",
    "Afternoon snack",
    "Hungry? Try fruit or yogurt if you like.",
  ],
  dinner: ["19:30", "Dinner", "Take a break for a balanced dinner."],
  reflect: [
    "21:00",
    "Evening reflection",
    "What went well today? Is there a goal you’d like to carry over?",
  ],
} as const;
export type Habit = keyof typeof catalog;
export const keys = Object.keys(catalog) as Habit[];
export type Schedule = {
  quietStart: string;
  quietEnd: string;
  items: Partial<Record<Habit, { time: string; enabled: boolean }>>;
};
export type Mark = {
  day: string;
  habit: Habit;
  status: "done" | "skip" | "later" | "reset";
  snooze?: string;
};
export const defaults: Schedule = {
  quietStart: "22:00",
  quietEnd: "06:00",
  items: {},
};
export const valid = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
const pad = (n: number) => String(n).padStart(2, "0");
export const dayOf = (d: Date) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
export const clock = (d: Date) => pad(d.getHours()) + ":" + pad(d.getMinutes());
export function quiet(s: Schedule, t: string) {
  const { quietStart: a, quietEnd: b } = s;
  return a > b ? t >= a || t < b : t >= a && t < b;
}
export function rows(date: Date, s: Schedule, marks: Mark[]) {
  const day = dayOf(date);
  return keys
    .map((habit) => {
      const mark = marks.find((m) => m.day === day && m.habit === habit);
      const { time, enabled } = s.items[habit] ?? {
        time: catalog[habit][0],
        enabled: true,
      };
      const when = mark?.snooze ?? time;
      const active =
        enabled && !quiet(s, when) && (!mark || mark.status === "later");
      return { habit, day, when, enabled, active, mark };
    })
    .sort((a, b) => a.when.localeCompare(b.when));
}
export function notifications(now: Date, s: Schedule, marks: Mark[]) {
  const pending: { habit: Habit; date: Date }[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const d = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      12,
    );
    for (const { active, when, habit } of rows(d, s, marks)) {
      if (!active) continue;
      const [h, m] = when.split(":").map(Number);
      const date = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
      if (date > now && clock(date) === when) pending.push({ habit, date });
    }
  }
  return pending;
}
