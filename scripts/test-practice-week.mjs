// Run with Node 24: node scripts/test-practice-week.mjs
import assert from 'node:assert/strict';
import { dayNumber, practiceHistory, practiceWeek, periodXP } from '../src/lib/practiceWeek.ts';

const day = new Date(2026, 2, 10, 0, 15);
const today = dayNumber(day);
const date = (offset) => new Date(2026, 2, 10 + offset, 23, 55).toISOString();
assert.equal(dayNumber(date(-1)) + 1, today);

const state = {
  weeklySongNo: 13,
  weekStartedAt: date(-8),
  sessions: [-7, -5, -4, -3, -2, -1, 0, 0].map((i) => ({ date: date(i), songNo: 13, durationMin: 30 })),
};
state.sessions.push({ date: date(-6), songNo: 0, durationMin: 120 });
const week = practiceWeek(state, today);
assert.deepEqual(week.minutes, [120, 30, 30, 30, 30, 30, 60]);
assert.equal(week.total, 330);
assert.equal(week.activeDays, 7);
assert.equal(week.recent.length, 8);
assert.deepEqual(practiceWeek({ ...state, weekStartedAt: date(-2), weeklySongNo: 1 }, today), week);
const combined = practiceWeek({ sessions: [
  { date: date(-2), songNo: 13, durationMin: 30 },
  { date: date(0), songNo: 13, livePlanId: 'show', durationMin: 15 },
  { date: date(0), songNo: 0, livePlanId: 'show', durationMin: 20 },
  { date: date(0), songNo: 1, durationMin: 10 },
] }, today);
assert.equal(combined.activeDays, 2);
assert.equal(combined.total, 75);
assert.equal(combined.minutes[6], 45);

// The last visible group can have additional records beyond the preview.
const sessions = [-8, -1, -1, -1, -1, -1, 0].map((offset, id) => ({ id, date: date(offset), durationMin: 30 }));
const preview = practiceHistory(sessions);
assert.equal(preview.totalMinutes, 210);
assert.deepEqual(preview.groups.map(g => [g.day, g.minutes, g.entries.length]), [[today, 30, 1], [today - 1, 150, 4]]);
assert.deepEqual(practiceHistory(sessions, sessions.length).groups.map(g => g.entries.length), [1, 5, 1]);
assert.equal(sessions[0].id, 0); // No in-place sorting of shared data.
assert.deepEqual(practiceHistory([]), { groups: [], totalMinutes: 0 });

function checkReport(records, expected) {
  const report = practiceHistory(records, records.length);
  const weekly = practiceWeek({ sessions: records }, today);
  assert.deepEqual([weekly.total, weekly.activeDays, report.totalMinutes, records.length], expected);
  assert.deepEqual(weekly.minutes, weekly.days.map(day => report.groups.find(g => g.day === day)?.minutes ?? 0));
}
const added = [...sessions, { date: date(-6), durationMin: 45, livePlanId: 'live' }];
checkReport(added, [225, 3, 255, 8]);
const edited = added.map((s, i) => i === 7 ? { ...s, date: date(-7), durationMin: 10 } : s);
checkReport(edited, [180, 2, 220, 8]);
checkReport(edited.filter(s => s.id !== 6), [150, 1, 190, 7]);

const data = {
  config: { main_xp: 100, rates: [0, 10, 40, 70, 100] },
  links: [
    { song_id: 13, code: 'a', roles: ['主'] },
    { song_id: 13, code: 'b', roles: ['習得'], xp_override: 50 },
  ],
  ratings: [{ earned_xp: 70 }, { earned_xp: 50 }],
};
const checks = [
  { seq: 1, code: 'a', song_id: 13, stage: 1, verified_at: date(-20) },
  { seq: 2, code: 'a', song_id: 13, stage: 2, verified_at: date(-7) },
  { seq: 3, code: 'b', song_id: 13, stage: 4, verified_at: date(-8) },
  { seq: 4, code: 'a', song_id: 13, stage: 3, verified_at: date(-6) },
];
assert.equal(periodXP(data, checks, today), 30);
assert.equal(periodXP(data, checks.reverse(), today + 1), 0);
console.log('Practice week, combined practice days and assessment deltas passed.');
