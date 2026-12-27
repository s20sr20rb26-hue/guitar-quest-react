// Run with Node 24: node scripts/test-practice-week.mjs
import assert from 'node:assert/strict';
import { dayNumber, practiceWeek, periodXP } from '../src/lib/practiceWeek.ts';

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
assert.equal(week.count, 7);
assert(week.done);
assert.equal(practiceWeek({ ...state, weekStartedAt: date(-2) }, today).count, 3);
assert.equal(practiceWeek({ ...state, weeklySongNo: 1 }, today).count, 0);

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
console.log('Practice week, challenge days and assessment deltas passed.');
