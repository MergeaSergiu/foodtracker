import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { all, getMeta } from '@/db/db';
import { statuses } from '@/db/diary';
import { addDays, type Day, today } from '@/lib/dates';
import type { Meal } from '@/lib/nutrition';
import { type DayState, DEFAULT_REMINDERS, type Planned, planReminders, type ReminderSettings } from '@/lib/reminders';

import { followData } from './follow-data';

const CHANNEL = 'remindere';
const supported = Platform.OS !== 'web';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export const reminderSettings = async (): Promise<ReminderSettings> => ({ ...DEFAULT_REMINDERS, ...(await getMeta<Partial<ReminderSettings>>('reminders')) });

const ensureChannel = () =>
  Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Remindere', importance: Notifications.AndroidImportance.DEFAULT });

/** Se cere abia când pornești prima notificare. */
export async function askPermission(): Promise<boolean> {
  if (!supported) return true;
  await ensureChannel();
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

async function plan(): Promise<Planned[]> {
  const settings = await reminderSettings();
  if (!Object.values(settings).some((r) => r.on)) return [];
  const [from, to] = [addDays(today(), -1), addDays(today(), 6)];
  const rows = await all<{ day: Day; meal: Meal }>('select distinct day, meal from diary_entries where deleted = 0 and day between ? and ?', from, to);
  const marked = await statuses(from, to);
  const days = new Map<Day, DayState>();
  for (let day = from; day <= to; day = addDays(day, 1)) {
    days.set(day, { meals: rows.filter((r) => r.day === day).map((r) => r.meal), status: marked.get(day) });
  }
  return planReminders(settings, days, new Date());
}

/** Ce e programat acum. Majoritatea schimbărilor din jurnal nu schimbă planul, deci nu reprogramăm degeaba. */
let scheduled: string | undefined;

export const followReminders = followData('Notificări', 600, async (active) => {
  const next = active ? await plan() : [];
  const wanted = JSON.stringify(next);
  if (wanted === scheduled) return;
  scheduled = undefined;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (next.length) await ensureChannel();
  for (const n of next) {
    await Notifications.scheduleNotificationAsync({
      content: { title: n.title, body: n.body, data: { url: n.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL },
    });
  }
  scheduled = wanted;
});

const subscribeResponse = (listener: () => void) => {
  if (!supported) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener(listener);
  return () => sub.remove();
};
const lastResponse = () => (supported ? Notifications.getLastNotificationResponse() : null);

export function useReminders(active: boolean) {
  useEffect(() => (supported ? followReminders(active) : undefined), [active]);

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
