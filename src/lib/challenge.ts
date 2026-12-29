import type { Song } from '@/types';
import type { LivePlan, PracticeSession, PracticeTarget, QuestState } from './quest';
import { resolveSong } from './growth.ts';
import { dayNumber } from './practiceWeek.ts';

export const meterLabels = { remember: '覚えてる', fingers: '指が動く', listen: '聴けてる' };
export type MeterKey = keyof typeof meterLabels;
export const meterKeys = Object.keys(meterLabels) as MeterKey[];
export type SongMeters = Record<MeterKey, number>;
export const emptyMeters: SongMeters = { remember: 0, fingers: 0, listen: 0 };
export type ChallengePreset = 3 | 5 | 7 | 14 | 'custom';
export type QuestMode = 'live' | 'etude';

export interface ChallengePlan {
  targetMeter: MeterKey | null;
  memo: string;
  preset: ChallengePreset;
  startDate: string;
  endDate: string;
  targetDays: number;
  plannedDates?: string[];
  weekdays?: number[];
  startSnapshot: SongMeters;
  completedDates: string[];
  lastReflectedAt?: string;
  // Track individual entries so editing/deleting one of several sessions keeps the day.
  records: Record<string, string>;
}

export function dateKey(day: number) {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}
export function calendarDay(key: string) {
  return Date.parse(key + 'T00:00:00Z') / 86400000;
}
export function shortDate(key: string) {
  return key.slice(5).split('-').map(Number).join('/');
}
export function defaultPlan(today: number, meters: SongMeters = emptyMeters): ChallengePlan {
  return { targetMeter: null, memo: '', preset: 7, startDate: dateKey(today), endDate: dateKey(today + 6),
    targetDays: 7, startSnapshot: { ...meters }, completedDates: [], records: {} };
}
export function scheduledDays(start: number, end: number, weekdays: number[]) {
  const dates: string[] = [];
  // Return one extra date to signal that the 30-practice-day limit was exceeded.
  if (weekdays.length) {
    for (let day = start; day <= end && dates.length <= 30; day++) {
      if (weekdays.includes(new Date(day * 86400000).getUTCDay())) dates.push(dateKey(day));
    }
  }
  return dates;
}
function withRecords(plan: ChallengePlan, records: Record<string, string>): ChallengePlan {
  const completedDates = [...new Set(Object.values(records).filter(d => d >= plan.startDate && d <= plan.endDate))].sort();
  return { ...plan, records, completedDates };
}
export function revisePlan(plan: ChallengePlan, changes: Partial<ChallengePlan>) {
  return withRecords({ ...plan, ...changes }, plan.records);
}
export function readinessPct(m: SongMeters) {
  return Math.round((m.remember + m.fingers + m.listen) / 15 * 100);
}
export function lowestMeter(m: SongMeters) {
  return meterKeys.reduce((a, b) => m[b] < m[a] ? b : a);
}
export function songId(target: Pick<PracticeTarget, 'songNo' | 'songName' | 'artist' | 'livePlanId'>) {
  if (target.livePlanId) return null;
  if (target.songNo) return String(target.songNo);
  // External IDs belong to a particular live. Match the same recording across setlists.
  const norm = (v: string) => v.normalize('NFKC').toLowerCase().trim();
  return 'external:' + JSON.stringify([norm(target.songName), norm(target.artist || '未設定')]);
}
// Build each song's current value from the most recent dated assessment. Older
// installations may only have a local song snapshot and no per-session meters.
export function latestMeters(saved: QuestState['songMetersBySongId'], sessions: PracticeSession[],
  edits?:QuestState['editedMeters'], songs:Song[] = []) {
  const result = { ...saved };
  const times = new Map<string, number>();
  for(const [id,item] of Object.entries(edits ?? {})) {
    result[id]=item.meters;
    times.set(id,Date.parse(item.at));
  }
  for (const session of sessions) {
    if (!session.meters) continue;
    const id = songId({ ...session, artist: session.artist ?? '' });
    const time = Date.parse(session.date);
    if (!id || time <= (times.get(id) ?? -Infinity)) continue;
    times.set(id, time);
    result[id] = session.meters;
  }
  for(const song of songs) {
    const external = songId({songNo:0,songName:song.曲名,artist:song.アーティスト})!;
    if (result[external] && (!result[song.id] || (times.get(external) ?? 0) > (times.get(song.id) ?? 0))) {
      result[song.id]=result[external];
    }
  }
  return result;
}

export function recordPractice(state: QuestState, target: PracticeTarget, session: PracticeSession, meters?: SongMeters) {
  const id = songId(target);
  if (!id) return state;
  const plan = state.challengePlansBySongId[id];
  const next = meters ? { ...state, songMetersBySongId: { ...state.songMetersBySongId, [id]: meters } } : state;
  if (!plan || (target.edit && !plan.records[session.id])) return next;
  const date = dateKey(dayNumber(session.date));
  const updated = withRecords(plan, { ...plan.records, [session.id]: date });
  return { ...next, challengePlansBySongId: { ...state.challengePlansBySongId, [id]: updated } };
}
export function forgetPractice(state: QuestState, sessionId: string) {
  const plans = { ...state.challengePlansBySongId };
  for (const [id, plan] of Object.entries(plans)) {
    if (!plan.records[sessionId]) continue;
    const records = { ...plan.records };
    delete records[sessionId];
    plans[id] = withRecords(plan, records);
  }
  return { ...state, challengePlansBySongId: plans };
}

export interface Track {
  id: string;
  song?: Song;
  target: PracticeTarget;
  url?: string;
  meters: SongMeters;
  pct: number;
}
function track(target: PracticeTarget, state: QuestState, song?: Song, url?: string): Track {
  const id = songId(target)!;
  const meters = state.songMetersBySongId[id] ?? emptyMeters;
  return { id, song, target, url, meters, pct: readinessPct(meters) };
}
export function songTrack(song: Song, state: QuestState) {
  return track({ songNo: song.No, songName: song.曲名, artist: song.アーティスト }, state, song);
}
export function setlist(plan: LivePlan, songs: Song[], state: QuestState) {
  const tracks = plan.songNos.flatMap(no => {
    const song = songs.find(s => s.No === no);
    return song ? [songTrack(song, state)] : [];
  });
  for (const ext of plan.externalSongs) {
    const no = resolveSong(songs, ext.title, ext.artist);
    tracks.push(track({ songNo: no, songName: ext.title, artist: ext.artist || '未設定',
      artworkUrl: ext.artworkUrl, externalSongId: ext.id }, state, songs.find(s => s.No === no), ext.url));
  }
  const ranked = [...tracks].sort((a, b) => a.pct - b.pct);
  const min = ranked[0]?.pct;
  return {
    tracks, ranked,
    average: tracks.length ? Math.round(tracks.reduce((n, t) => n + t.pct, 0) / tracks.length) : 0,
    ready: tracks.filter(t => t.pct >= 80).length,
    tone: (t: Track) => t.pct >= 80 ? 'ready' : t.pct === min ? 'priority' : 'developing',
  };
}
export function planMinutes(plan: LivePlan, state: QuestState, tracks: Track[]) {
  const ids = new Set(tracks.map(t => t.id));
  const externalIds = new Set(plan.externalSongs.map(s => s.id));
  return state.sessions.reduce((sum, s) => s.livePlanId === plan.id || ids.has(songId({ ...s, artist: s.artist ?? '' }) ?? '') ||
    (s.externalSongId && externalIds.has(s.externalSongId)) ? sum + s.durationMin : sum, 0);
}
export function compactTime(minutes: number) {
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
}

export function pastLive(plan: LivePlan, today: number) {
  return Boolean(plan.archivedAt || (plan.date && calendarDay(plan.date) < today));
}
export function liveCountdown(plan: LivePlan, today: number) {
  if (pastLive(plan, today)) return '過去';
  if (!plan.date) return '日付未定';
  const days = calendarDay(plan.date) - today;
  return days ? 'あと' + days + '日' : '本日';
}
export function activate(state: QuestState, mode: QuestMode, liveId: string | null, id: string | null, today: number) {
  const updated = { ...state, mode, activeLiveId: liveId, activeSongId: id,
    etudeSongId: mode === 'etude' ? id : state.etudeSongId, lastTaskSeen: undefined };
  if (id && !state.challengePlansBySongId[id]) {
    updated.challengePlansBySongId = { ...state.challengePlansBySongId,
      [id]: defaultPlan(today, state.songMetersBySongId[id]) };
  }
  return updated;
}
export function linkLive(state: QuestState, songs: Song[], today: number, liveId: string | null, song?: string) {
  const live = state.livePlans.find(p => p.id === liveId);
  const list = live && setlist(live, songs, state);
  const selected = list?.tracks.find(t => t.id === song) ?? list?.ranked[0];
  return activate(state, 'live', live?.id ?? null, selected?.id ?? null, today);
}

const shades: Record<number, string> = {
  13: '#265249', 26: '#4a303f', 88: '#283a5b', 27: '#443e34',
  4: '#344654', 1: '#293a48', 2: '#593e2a', 89: '#42354f',
};
export function songShade(id: string | null) {
  if (!id) return '#303035';
  const no = Number(id) || Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
  return shades[no] ?? 'hsl(' + ((no * 137) % 360) + ' 35% 22%)';
}
