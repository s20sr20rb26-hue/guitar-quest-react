// Run with Node 22.18+ (native TypeScript stripping): node --test scripts/challenge.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendSong, chooseQuest, removeQuest, reconcileTracks, calendarDay, dateKey, defaultPlan, emptyMeters, forgetPractice, latestMeters, lowestMeter, selectLive,
  pastLive, readinessPct, recordPractice, revisePlan, scheduledDays, setlist, songId,
} from '../src/lib/challenge.ts';
import { dockPage, initialNavigation, navigate, topTabs } from '../src/lib/navigation.ts';
import { practiceWeek } from '../src/lib/practiceWeek.ts';

const today = calendarDay('2026-12-28');
const track = { songNo: 13, songName: '曲A', artist: 'テスト' };
const songs = [13, 1, 2].map((No, i) => ({ No, 曲名: ['曲A', '曲B', '曲C'][i], アーティスト: 'テスト' }));
const plan = { id: 'show', songNos: [13, 2, 1], externalSongs: [], date: '2027-01-03' };
const good = { remember: 4, fingers: 3, listen: 5 };
const partial = { remember: 1, fingers: 2, listen: 1 };
function start() {
  return chooseQuest({
    quests: [],
    livePlans: [plan], songMetersBySongId: {}, challengePlansBySongId: {},
  }, 13, 'エチュード', today);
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
test('readiness and tie-breaking follow set order on the live dock', () => {
  assert.equal(readinessPct(partial), 27);
  assert.equal(readinessPct(good), 80);
  const state = recordPractice(start(), track, session('a'), good);
  const linked = selectLive(state, songs, today, 'show');
  assert.equal(linked.activeLiveSongId, '2');
  assert.equal(linked.activeQuestSongId, '13');
  const list = setlist(plan, songs, linked);
  assert.equal(list.average, 27);
  assert.deepEqual(list.tracks.map(list.tone), ['ready', 'priority', 'developing']);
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
  assert.equal(songId({ ...track, songNo: 0, livePlanId: 'show' }), null);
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
  assert.deepEqual(latestMeters(fallback, [{ ...current, livePlanId: 'show' }])[13], good);
  assert.deepEqual(latestMeters(fallback, [{ ...current, songNo: 0, livePlanId: 'show' }]), fallback);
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

test('personal queue keeps origin, selection and history independent from the setlist', () => {
  let state = selectLive(start(), songs, today, 'show', '2');
  state = chooseQuest(state, 1, '個人練', today);
  state = chooseQuest(state, 13, '個人練', today);
  assert.deepEqual(state.quests, [{songNo:13, origin:'エチュード'}, {songNo:1, origin:'個人練'}]);
  assert.equal(state.activeLiveSongId, '2');
  state = removeQuest(state, 13, today);
  assert.equal(state.activeQuestSongId, '1');
  assert.equal(state.activeLiveSongId, '2');
  assert.equal(removeQuest(state, 1, today).activeQuestSongId, null);
  assert.ok(state.challengePlansBySongId['13']);
});

test('live song and personal practice share meters and challenge days, unlike whole-show logs', () => {
  let state = selectLive(start(), songs, today, 'show', '13');
  const liveTrack = setlist(plan, songs, state).tracks[0];
  assert.equal(liveTrack.target.livePlanId, 'show');
  assert.equal(songId(liveTrack.target), '13');
  const live = { ...session('onstage'), ...liveTrack.target };
  state = recordPractice(state, liveTrack.target, live, partial);
  const personal = session('solo', 1);
  state = recordPractice(state, track, personal, good);
  const group = { ...session('band', 1), songNo:0, livePlanId:'show', artist:'ライブ全体' };
  assert.equal(recordPractice(state, group, group), state);
  assert.equal(setlist(plan, songs, state).tracks[0].pct, 80);
  assert.equal(state.challengePlansBySongId[13].completedDates.length, 2);
  const report = practiceWeek({sessions:[live,personal,group]}, today+1);
  assert.equal(report.total, 90);
  assert.equal(report.activeDays, 2);
});

test('nearest upcoming concert, explicit past choice, sorted tracks and stable selection', () => {
  const first = {...plan, id:'first', date:dateKey(today+1), trackOrder:['1','13','2']};
  const past = {...plan, id:'last', date:dateKey(today-1)};
  const base = {...start(), livePlans:[plan, past, first]};
  const selected = selectLive(base,songs,today);
  assert.equal(selected.activeLiveId, first.id);
  assert.equal(selected.activeLiveSongId, '1');
  assert.equal(selectLive(selected,songs,today,'last').activeLiveId, 'last');
  assert.equal(selectLive({...base,livePlans:[past]},songs,today).activeLiveId, null);
  const chosen = selectLive(selected,songs,today,'first','2');
  assert.equal(selectLive(chosen,songs,today,'first'), chosen);
});

test('external recording retains its challenge when a library ID becomes available', () => {
  const external = { id:'entry', title:'Original', artist:'Band' };
  const concert = {...plan, songNos:[], externalSongs:[external]};
  const initial = selectLive({...start(),livePlans:[concert]},songs,today,'show');
  const track = setlist(concert,songs,initial).tracks[0];
  const logged = recordPractice(initial, track.target, session('ext'), partial);
  const catalog = [{id:'111', No:111, 曲名:external.title, アーティスト:external.artist}];
  const synced = reconcileTracks(logged,catalog);
  assert.equal(synced.activeLiveSongId, '111');
  assert.equal(synced.challengePlansBySongId[111].records.ext, dateKey(today));
  assert.equal(synced.challengePlansBySongId[track.id], undefined);
  assert.deepEqual(latestMeters(synced.songMetersBySongId,[],{},catalog)[111], partial);
});

test('new selections use current assessments and preserve mixed setlist order', () => {
  const meters = { 13: good, 2: partial, 1: good };
  const state = selectLive(start(), songs, today, 'show', undefined, meters);
  assert.equal(state.activeLiveSongId, '2');
  assert.deepEqual(state.challengePlansBySongId[2].startSnapshot, partial);
  const mixed = { ...plan, songNos: [13], externalSongs: [{ id: 'ext', title: 'Original', artist: 'Band' }] };
  const added = appendSong(mixed, 1);
  assert.deepEqual(setlist(added, songs, state).tracks.map(t => t.target.songName), ['曲A', 'Original', '曲B']);
  assert.equal(appendSong(added, 1), added);
});

test('the five docks keep practice and discovery tabs independent', () => {
  assert.deepEqual(topTabs.quest.map(([, label]) => label), ['ライブ', 'クエスト']);
  assert.deepEqual(topTabs.courses.map(([, label]) => label), ['エチュード', '曲']);
  let nav = initialNavigation;
  assert.equal(dockPage(nav), 'practice-live');
  assert.equal(dockPage(nav, 'courses'), 'etudes');
  for (const dest of ['courses', 'quest', 'live', 'history', 'timeline']) {
    nav = navigate(nav, dest);
    assert.equal(dockPage(nav), dest);
  }
  assert.equal(dockPage(nav, 'quest'), 'quest');
  assert.equal(dockPage(nav, 'courses'), 'courses');
  nav = navigate(nav, 'etudes');
  assert.equal(nav.dock, 'courses');
  assert.equal(dockPage(nav, 'quest'), 'quest');
  nav = navigate(nav, 'practice-live');
  assert.equal(nav.dock, 'quest');
  assert.equal(dockPage(nav, 'courses'), 'etudes');
});
