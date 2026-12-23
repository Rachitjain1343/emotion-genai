import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  dayOf,
  quiet,
  notifications,
  rows,
  clock,
  valid,
} from "./routine.ts";

const now = new Date(2026, 2, 7, 6, 30);
const day = dayOf(now);
test("quiet window includes the start, excludes the end and spans midnight", () => {
  for (const t of ["22:00", "23:59", "00:00", "05:59"])
    assert(quiet(defaults, t));
  assert(!quiet(defaults, "06:00"));
  assert(!quiet({ ...defaults, quietEnd: "22:00" }, "22:01"));
  assert(!valid("24:00"));
  assert(!valid("10:61"));
});
test("completion and skips expire on the next local day", () => {
  const marks = [
    { habit: "breakfast", day, status: "done" },
    { habit: "lunch", day, status: "skip" },
  ];
  const alarms = notifications(now, defaults, marks);
  assert.equal(alarms.length, 54);
  assert.equal(
    dayOf(alarms.find((a) => a.habit === "breakfast").date),
    "2026-03-08",
  );
  assert(
    alarms
      .filter((a) => a.habit === "lunch")
      .every((a) => clock(a.date) === "13:00"),
  );
});
test("snooze replaces an elapsed time today only", () => {
  const alarms = notifications(new Date(2026, 2, 7, 16, 3), defaults, [
    { day, habit: "snack", status: "later", snooze: "16:18" },
  ]);
  assert.equal(clock(alarms[0].date), "16:18");
  assert.equal(
    clock(alarms.filter((a) => a.habit === "snack")[1].date),
    "16:00",
  );
});
test("disabled and silent habits have no alarms", () => {
  const s = {
    ...defaults,
    items: {
      water: { enabled: false, time: "12:00" },
      plan: { enabled: true, time: "23:15" },
    },
  };
  assert.equal(notifications(now, s, []).length, 42);
  assert.equal(rows(now, s, []).filter((r) => r.active).length, 6);
});
test("resuming drops elapsed alarms and does not duplicate the next week", () => {
  const later = new Date(2026, 2, 7, 16, 0);
  const alarms = notifications(later, defaults, []);
  assert(alarms.every(({ date }) => date > later));
  assert.equal(alarms[0].habit, "dinner");
  assert.equal(
    new Set(alarms.map((a) => a.habit + dayOf(a.date))).size,
    alarms.length,
  );
  assert.deepEqual(alarms, notifications(later, defaults, []));
});
