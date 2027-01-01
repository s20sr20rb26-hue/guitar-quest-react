import type { Growth } from './growth';
import type { QuestState } from './quest';

// Local calendar dates, not elapsed 24-hour intervals (midnight and DST matter).
export function dayNumber(value: string | Date) {
  const d = new Date(value);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}

export function practiceWeek(state: QuestState, today: number) {
  const days = Array.from({ length: 7 }, (_, i) => today - 6 + i);
  const recent = state.sessions.filter((s) => days.includes(dayNumber(s.date)));
  const minutes = days.map((day) =>
    recent.reduce((sum, s) => (dayNumber(s.date) === day ? sum + s.durationMin : sum), 0),
  );
  return {
    recent: recent.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
    days,
    minutes,
    activeDays: minutes.filter(Boolean).length,
    total: minutes.reduce((a, b) => a + b, 0),
  };
}

// Count all sessions for a date, even when the five-entry preview ends mid-day.
export function practiceHistory(sessions: QuestState['sessions'], limit = 5) {
  const groups = new Map<number, { day: number; minutes: number; entries: QuestState['sessions'] }>();
  let totalMinutes = 0;
  const sorted = [...sessions].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  sorted.forEach((entry, index) => {
    totalMinutes += entry.durationMin;
    const day = dayNumber(entry.date);
    if (!groups.has(day) && index < limit) groups.set(day, { day, minutes: 0, entries: [] });
    const group = groups.get(day);
    if (group) {
      group.minutes += entry.durationMin;
      if (index < limit) group.entries.push(entry);
    }
  });
  return { groups: [...groups.values()], totalMinutes };
}

export interface Assessment {
  song_id: number;
  code: string;
  stage: number;
  verified_at: string;
  seq: number;
}

// A new assessment replaces the previous XP for the same song and technique.
export function periodXP(growth: Growth, checks: Assessment[], today: number) {
  const before = new Map<string, Assessment>();
  for (const c of checks) {
    if (dayNumber(c.verified_at) >= today - 6) continue;
    const key = c.song_id + ':' + c.code;
    if ((before.get(key)?.seq ?? -1) < c.seq) before.set(key, c);
  }
  const cfg = growth.config;
  const base = [...before.values()].reduce((sum, c) => {
    const link = growth.links.find((l) => l.song_id === c.song_id && l.code === c.code);
    if (!link) return sum;
    const max =
      link.xp_override ??
      (link.roles.includes('主') ? cfg.main_xp : link.roles.includes('習得') ? cfg.learn_xp : cfg.required_xp);
    return sum + Math.round((max * cfg.rates[c.stage]) / 100);
  }, 0);
  return growth.ratings.reduce((sum, r) => sum + r.earned_xp, 0) - base;
}
