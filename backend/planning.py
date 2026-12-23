"""Pure planning functions shared by LangGraph and the local MCP server."""
from accounts import Clock, Goal, Habit, Input, Reminder, Schedule

TIMES = dict(shower="07:00", breakfast="08:00", plan="09:00", water="11:00",
             lunch="13:00", snack="16:00", dinner="19:30", reflect="21:00")


class Move(Input):
    habit: Habit
    time: Clock


def draft_goal(title: str) -> dict:
    """Validate a proposed goal title without writing account data."""
    return Goal(title=" ".join(title.split())).model_dump()


def suggest_reminder(habit: Habit, time: Clock, schedule: Schedule) -> dict:
    """Find a free daily slot at or after the requested local time."""
    move = Move(habit=habit, time=time)
    occupied = set()
    for name, standard in TIMES.items():
        item = schedule.items.get(name, Reminder(time=standard, enabled=True))
        if name != habit and item.enabled:
            occupied.add(item.time)
    a, b = schedule.quietStart, schedule.quietEnd
    hour, minute = map(int, move.time.split(":"))
    start = hour * 60 + minute
    for step in range(1440):
        slot = (start + step) % 1440
        candidate = f"{slot // 60:02}:{slot % 60:02}"
        quiet = a <= candidate < b if a <= b else candidate >= a or candidate < b
        if not quiet and candidate not in occupied:
            return {"habit": habit, "requested": time, "time": candidate}
    raise ValueError("No free reminder time")
