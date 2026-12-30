type Request = { content: { title: string; data: { url: string } }; trigger: { date: Date } };
/** Notificările programate acum pe telefon. */
export const scheduled: Request[] = [];
export const stats = { cancelled: 0 };

export const AndroidImportance = { DEFAULT: 3 };
export const SchedulableTriggerInputTypes = { DATE: 'date' };
export const setNotificationHandler = () => {};
export const setNotificationChannelAsync = async () => null;
export const cancelAllScheduledNotificationsAsync = async () => {
  stats.cancelled++;
  scheduled.length = 0;
};
export const scheduleNotificationAsync = async (request: Request) => void scheduled.push(request);
