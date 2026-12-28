// Run with Node 22.18+ (native TypeScript stripping): node --test scripts/challenge.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activate, calendarDay, dateKey, defaultPlan, emptyMeters, forgetPractice, latestMeters, lowestMeter, linkLive,
  pastLive, readinessPct, recordPractice, revisePlan, scheduledDays, setlist, songId,
} from '../src/lib/challenge.ts';
import { practiceWeek } from '../src/lib/practiceWeek.ts';

const today = calendarDay('2026-12-28');
const track = { songNo: 13, songName: '曲A', artist: 'テスト' };
const songs = [13, 1, 2].map((No, i) => ({ No, 曲名: ['曲A', '曲B', '曲C'][i], アーティスト: 'テスト' }));
const plan = { id: 'show', songNos: [13, 2, 1], externalSongs: [], date: '2027-01-03' };
const good = { remember: 4, fingers: 3, listen: 5 };
const partial = { remember: 1, fingers: 2, listen: 1 };
function start() {
  return activate({
    livePlans: [plan], songMetersBySongId: {}, challengePlansBySongId: {},
  }, 'etude', null, '13', today);
}
function session(id, d = 0) {
  return { ...track, id, durationMin: 30, date: dateKey(today + d) + 'T10:00:00' };
}

test('calendar boundaries and optional practice dates', () => {
  assert.equal(defaultPlan(today).endDate, '2027-01-03');
  assert.deepEqual(scheduledDays(today, today + 6, [1, 5]), ['2026-12-28', '2027-01-01']);
  assert.deepEqual(scheduledDays(today, today, [1]), ['2026-12-28']);
  assert.deepEqual(scheduledDays(today, today, [5]), []);
  assert.equal(pastLive(plan, today + 6), false);
  assert.equal(pastLive(plan, today + 7), true);
});
test('one day for multiple sessions, date edits, trimming, deletion and fresh starts', () => {
  let state = start();
  for (const s of [session('a'), session('b'), session('c', 1), session('d', 7)]) {
    state = recordPractice(state, track, s, partial);
  }
  const current = () => state.challengePlansBySongId['13'];
  assert.deepEqual(current().completedDates, ['2026-12-28', '2026-12-29']);
  state = forgetPractice(state, 'a');
  assert.equal(current().completedDates.length, 2);
  state = recordPractice(state, { ...track, edit: session('b') }, session('b', 2), good);
  assert.deepEqual(current().completedDates, ['2026-12-29', '2026-12-30']);
  const edited = revisePlan(current(), { startDate: '2026-12-30', endDate: '2026-12-30', targetDays: 1 });
  assert.deepEqual(edited.completedDates, ['2026-12-30']);
  const next = defaultPlan(today, state.songMetersBySongId['13']);
  assert.deepEqual(next.completedDates, []);
  assert.deepEqual(next.startSnapshot, good);
  assert.deepEqual(current().startSnapshot, emptyMeters);
});
test('readiness and tie-breaking follow set order across modes', () => {
  assert.equal(readinessPct(partial), 27);
  assert.equal(readinessPct(good), 80);
  const state = recordPractice(start(), track, session('a'), good);
  const linked = linkLive(state, songs, today, 'show');
  assert.equal(linked.activeSongId, '2');
  assert.equal(linked.etudeSongId, '13');
  const list = setlist(plan, songs, linked);
  assert.equal(list.average, 27);
  assert.deepEqual(list.tracks.map(list.tone), ['ready', 'priority', 'priority']);
  const finished = setlist(plan, songs, { ...linked, songMetersBySongId: { 13: good, 1: good, 2: good } });
  assert.deepEqual(finished.tracks.map(finished.tone), ['ready', 'ready', 'ready']);
  assert.equal(setlist({ ...plan, songNos: [] }, songs, linked).average, 0);
});
test('matched and unmatched external tracks have stable identities', () => {
  const list = setlist({ ...plan, songNos: [], externalSongs: [
    { id: 'live-entry', title: '曲Ａ', artist: 'テスト' },
    { id: 'custom', title: 'Original', artist: 'Band' },
  ] }, songs, start());
  assert.equal(list.tracks[0].id, '13');
  assert.equal(list.tracks[1].id, songId({ songNo: 0, songName: ' original ', artist: 'band' }));
  assert.equal(songId({ ...track, livePlanId: 'show' }), null);
});
test('the personal seven-day report is independent of the selected song and goal', () => {
  const sessions = [session('a', -7), session('b', -6), { ...session('c'), songNo: 2 }, session('d')];
  const result = practiceWeek({ ...start(), sessions }, today);
  assert.deepEqual(result.minutes, [30, 0, 0, 0, 0, 0, 60]);
  assert.equal(result.total, 90);
});

test('assessments follow practice dates, including backdated edits and deletion', () => {
  const current = { ...session('today'), meters: good };
  const older = { ...session('older', -2), meters: partial };
  const fallback = { 13: emptyMeters, 2: good };
  assert.deepEqual(latestMeters(fallback, [older, current]), { 13: good, 2: good });
  assert.deepEqual(latestMeters(fallback, [current, older, session('legacy')]), { 13: good, 2: good });
  assert.deepEqual(latestMeters(fallback, [older]), { 13: partial, 2: good });
  assert.deepEqual(latestMeters(fallback, [{ ...current, livePlanId: 'show' }]), fallback);
  assert.equal(lowestMeter(emptyMeters), 'remember');
  assert.equal(lowestMeter({ remember: 5, fingers: 1, listen: 1 }), 'fingers');
});

test('editing an unmeasured legacy log preserves current meters and corrects its day', () => {
  const first = session('legacy');
  const initial = recordPractice(start(), track, first, good);
  const edited = recordPractice(initial, { ...track, edit: first }, session('legacy', 1));
  assert.deepEqual(edited.songMetersBySongId[13], good);
  assert.deepEqual(edited.challengePlansBySongId[13].completedDates, [dateKey(today + 1)]);
});
