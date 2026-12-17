import type { DailyLog } from '../types';

export function toDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toDateKey(dt);
}

export function getDateStrip(centerOrTodayKey: string, daysCount = 7): string[] {
  const result: string[] = [];
  for (let i = -(daysCount - 1); i <= 0; i++) {
    result.push(shiftDateKey(centerOrTodayKey, i));
  }
  return result;
}

const WEEKDAYS_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const MONTHS_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export function formatDayShort(dateKey: string): { weekday: string; dayNum: string } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    weekday: WEEKDAYS_FR[dt.getDay()],
    dayNum: String(d).padStart(2, '0'),
  };
}

export function formatFrenchDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${WEEKDAYS_FR[dt.getDay()]} ${d} ${MONTHS_FR[m - 1]}`;
}

export function computeSleepDurationMinutes(bedtime: string, wakeTime: string): number {
  if (!bedtime || !wakeTime || !bedtime.includes(':') || !wakeTime.includes(':')) {
    return 0;
  }
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  if (Number.isNaN(bh) || Number.isNaN(bm) || Number.isNaN(wh) || Number.isNaN(wm)) {
    return 0;
  }
  const bedMin = bh * 60 + bm;
  const wakeMin = wh * 60 + wm;
  let diff = wakeMin - bedMin;
  if (diff <= 0) {
    diff += 24 * 60;
  }
  return Math.min(1440, Math.max(0, diff));
}

export function formatDurationMinutes(minutes: number): string {
  if (!minutes || minutes <= 0) return '0h 00m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatSecondsClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateHabitStreak(
  habitId: string,
  logsByDate: Record<string, DailyLog>,
  referenceDateKey: string
): number {
  let streak = 0;
  let cursor = referenceDateKey;
  const todayCompleted = logsByDate[cursor]?.completedHabitIds?.includes(habitId);

  if (!todayCompleted) {
    cursor = shiftDateKey(referenceDateKey, -1);
  }

  for (let i = 0; i < 365; i++) {
    const log = logsByDate[cursor];
    if (log && log.completedHabitIds.includes(habitId)) {
      streak += 1;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
