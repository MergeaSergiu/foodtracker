import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { all, getMeta, onRefresh } from '@/db/db';
import { getStatus } from '@/db/diary';
import { addDays, type Day, today } from '@/lib/dates';
import type { Meal } from '@/lib/nutrition';
import { type DayState, DEFAULT_REMINDERS, planReminders, type ReminderSettings } from '@/lib/reminders';

const CHANNEL = 'remindere';
const supported = Platform.OS !== 'web';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export const reminderSettings = async (): Promise<ReminderSettings> => ({ ...DEFAULT_REMINDERS, ...(await getMeta<Partial<ReminderSettings>>('reminders')) });

/** Se cere abia când pornești prima notificare. */
export async function askPermission(): Promise<boolean> {
  if (!supported) return true;
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Remindere', importance: Notifications.AndroidImportance.DEFAULT });
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

async function schedule(active: boolean) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!active) return;
  const settings = await reminderSettings();
  if (!Object.values(settings).some((r) => r.on)) return;
  const now = today();
  const days = new Map<Day, DayState>();
  const rows = await all<{ day: Day; meal: Meal }>('select distinct day, meal from diary_entries where deleted = 0 and day >= ?', addDays(now, -1));
  for (let i = -1; i < 7; i++) {
    const day = addDays(now, i);
    days.set(day, { meals: rows.filter((r) => r.day === day).map((r) => r.meal), status: await getStatus(day) });
  }
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Remindere', importance: Notifications.AndroidImportance.DEFAULT });
  for (const n of planReminders(settings, days, new Date())) {
    await Notifications.scheduleNotificationAsync({
      content: { title: n.title, body: n.body, data: { url: n.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL },
    });
  }
}

let queue = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | undefined;
let latest = false;
/** Reprogramările se fac pe rând, ca două să nu se amestece și să dubleze notificări. */
function reschedule(active: boolean) {
  latest = active;
  clearTimeout(timer);
  timer = setTimeout(() => {
    queue = queue.then(() => schedule(latest)).catch((error) => console.warn('Notificări', error));
  }, 600);
}

const subscribeResponse = (listener: () => void) => {
  if (!supported) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener(listener);
  return () => sub.remove();
};
const lastResponse = () => (supported ? Notifications.getLastNotificationResponse() : null);

export function useReminders(active: boolean) {
  useEffect(() => {
    if (!supported) return;
    reschedule(active);
    const offData = onRefresh(() => reschedule(active));
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') reschedule(active);
    });
    return () => {
      offData();
      app.remove();
    };
  }, [active]);

  const response = useSyncExternalStore(subscribeResponse, lastResponse, () => null);
  const url = response?.notification.request.content.data?.url;
  const id = response?.notification.request.identifier;
  useEffect(() => {
    if (!active || typeof url !== 'string') return;
    Notifications.clearLastNotificationResponse();
    // Navigatorul se montează odată cu acest ecran, deci așteptăm un cadru.
    const wait = setTimeout(() => router.navigate(url as '/'), 0);
    return () => clearTimeout(wait);
  }, [active, url, id]);
}
