import * as N from "expo-notifications";
import { catalog, notifications, Schedule, Mark } from "./routine";

const channel = "emotion-routine";
N.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});
export async function permission() {
  await N.setNotificationChannelAsync(channel, {
    name: "Daily routine",
    importance: N.AndroidImportance.DEFAULT,
  });
  return (await N.requestPermissionsAsync()).granted;
}

// Serialize replacements so a slow reschedule cannot undo a later cancellation.
let queue = Promise.resolve();
export function schedule(s?: Schedule, marks: Mark[] = []) {
  const replace = async () => {
    const existing = await N.getAllScheduledNotificationsAsync();
    for (const alert of existing) {
      if (alert.content.data?.source === channel)
        await N.cancelScheduledNotificationAsync(alert.identifier);
    }
    if (!s) return;
    if (!(await N.getPermissionsAsync()).granted)
      throw new Error("Permission revoked");
    for (const { date, habit } of notifications(new Date(), s, marks)) {
      if (date.getTime() <= Date.now()) continue;
      await N.scheduleNotificationAsync({
        content: {
          title: "Emotion",
          body: catalog[habit][2],
          data: { source: channel },
        },
        trigger: {
          type: N.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: channel,
        },
      });
    }
  };
  queue = queue.catch(() => {}).then(replace);
  return queue;
}
