import { defaultPlan, dateKey, type ChallengePlan, type SongMeters } from './challenge';
import { dayNumber } from './practiceWeek';
import type { Song, ExperiencedSongEntry, SongCorrection } from '@/types';
import { DEFAULT_SKILL_LEVELS as GENERATED_SKILL_LEVELS, parseSkillNames } from '@/data/skills';

export interface SkillProgress {
  skill: string;
  level: number;
}

export interface PracticeSession {
  section?: string;
  part?: string;
  codes?: string[];
  meters?: SongMeters;
  cloud?: boolean;
  timelineId?: string; // Only used when sharing a device-only record.
  id: string;
  date: string;
  songNo: number;
  songName: string;
  artist?: string;
  artworkUrl?: string;
  durationMin: number;
  memo: string;
  rating: number;
  focus?: string;
  externalSongId?: string;
  livePlanId?: string;
}

export interface PracticeTarget {
  draftMeters?: SongMeters;
  edit?: PracticeSession;
  songNo: number;
  songName: string;
  artist: string;
  externalSongId?: string;
  livePlanId?: string;
  artworkUrl?: string;
}

export interface ExternalSong {
  id: string;
  title: string;
  artist: string;
  url: string;
  service: 'Spotify' | 'YouTube Music' | 'Apple Music' | 'iTunes' | 'URL';
  artworkUrl?: string;
  album?: string;
}

export interface LivePlan {
  id: string;
  title: string;
  date: string;
  songNos: number[];
  trackOrder?: string[];
  externalSongs: ExternalSong[];
  createdAt: string;
  archivedAt?: string;
}

export type QuestOrigin = '個人練' | 'エチュード';
export interface QuestEntry { songNo: number; origin: QuestOrigin }

export interface QuestState {
  quests: QuestEntry[];
  experiencedSongs?: ExperiencedSongEntry[];
  songCorrections?: Record<string,SongCorrection>;
  editedMeters?: Record<string,{meters:SongMeters; at:string}>;
  experiencedSongNos?: number[];
  lastTaskSeen?: string;
  recentQuests?: number[];
  completedSongNos: number[];
  currentGoal: string | null;
  favoriteRoutes: string[];
  activeQuestSongId: string | null;
  activeLiveId: string | null;
  activeLiveSongId: string | null;
  songMetersBySongId: Record<string, SongMeters>;
  challengePlansBySongId: Record<string, ChallengePlan>;
  migratingSongId?: string;
  sessions: PracticeSession[];
  skillLevels: Record<string, number>;
  skillBaselineRemoved: boolean;
  livePlans: LivePlan[];
}

export const DEFAULT_SKILL_LEVELS: Record<string, number> = GENERATED_SKILL_LEVELS;

const STORAGE_KEY = 'guitar-quest-state-v1';

interface LegacyLivePlan {
  title?: string;
  date?: string;
  songNos?: number[];
  externalSongs?: ExternalSong[];
}

type StoredQuestState = Partial<QuestState> & {
  mode?: 'live' | 'etude';
  activeSongId?: string | null;
  activeLivePlanId?: string | null;
  etudeSongId?: string | null;
  questQueue?: number[];
  weeklySongNo?: number;
  weekStartedAt?: string;
  livePlan?: LegacyLivePlan;
  livePlans?: Partial<LivePlan>[];
};

function makeLiveId(): string {
  return `live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createLivePlan(title: string, date = ''): LivePlan {
  return {
    id: makeLiveId(),
    title: title.trim() || '無題のライブ',
    date,
    songNos: [],
    externalSongs: [],
    createdAt: new Date().toISOString(),
  };
}

function normalizeLivePlan(plan: Partial<LivePlan> | LegacyLivePlan, fallbackId: string): LivePlan {
  return {
    id: 'id' in plan && plan.id ? plan.id : fallbackId,
    trackOrder: 'trackOrder' in plan && Array.isArray(plan.trackOrder) ? plan.trackOrder : undefined,
    title: plan.title?.trim() || '次のライブ',
    date: plan.date || '',
    songNos: Array.isArray(plan.songNos) ? plan.songNos : [],
    externalSongs: Array.isArray(plan.externalSongs) ? plan.externalSongs : [],
    createdAt: 'createdAt' in plan && plan.createdAt ? plan.createdAt : new Date(0).toISOString(),
    ...('archivedAt' in plan && plan.archivedAt ? { archivedAt: plan.archivedAt } : {}),
  };
}

function selection(parsed: StoredQuestState) {
  // The old queue excluded the hero. Only its personal selection belongs here.
  const oldQuest = parsed.etudeSongId ?? (parsed.mode !== 'live' ? parsed.activeSongId : null)
    ?? (parsed.weeklySongNo ? String(parsed.weeklySongNo) : null);
  const quests = parsed.quests ?? [
    ...(oldQuest ? [{songNo: Number(oldQuest), origin: 'エチュード' as const}] : []),
    ...[...new Set(parsed.questQueue)].filter(no => String(no) !== oldQuest)
      .map(songNo => ({songNo, origin: '個人練' as const})),
  ];
  const activeQuestSongId = quests.find(q => String(q.songNo) === parsed.activeQuestSongId)
    ? parsed.activeQuestSongId! : quests.length ? String(quests[0].songNo) : null;
  const plans = parsed.challengePlansBySongId ?? {};
  let migratingSongId = parsed.migratingSongId;
  if (activeQuestSongId && !plans[activeQuestSongId]) {
    const start = parsed.weekStartedAt ? dayNumber(parsed.weekStartedAt) : dayNumber(new Date());
    plans[activeQuestSongId] = defaultPlan(start, parsed.songMetersBySongId?.[activeQuestSongId]);
    if (parsed.weeklySongNo) migratingSongId = activeQuestSongId;
  }
  return {
    quests, activeQuestSongId, migratingSongId,
    activeLiveId: parsed.activeLiveId ?? parsed.activeLivePlanId ?? null,
    activeLiveSongId: parsed.activeLiveSongId ?? (parsed.mode === 'live' ? parsed.activeSongId ?? null : null),
    songMetersBySongId: parsed.songMetersBySongId ?? {}, challengePlansBySongId: plans,
  };
}

export function importPracticeDays(state: QuestState, sessions: PracticeSession[], finish: boolean): QuestState {
  const id = state.migratingSongId;
  if (!id) return state;
  const plan = state.challengePlansBySongId[id];
  if (!plan) return state;
  const records = { ...plan.records };
  for (const session of sessions) {
    if (String(session.songNo) !== id || !session.durationMin) continue;
    const day = dateKey(dayNumber(session.date));
    if (day >= plan.startDate && day <= plan.endDate) records[session.id] = day;
  }
  const completedDates = [...new Set(Object.values(records))].sort();
  return { ...state, migratingSongId: finish ? undefined : id, challengePlansBySongId: {
    ...state.challengePlansBySongId, [id]: { ...plan, completedDates, records },
  } };
}

export function legacyAvailable(userId: string) {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY) && !localStorage.getItem(STORAGE_KEY+':owner') &&
      !localStorage.getItem(STORAGE_KEY+':'+userId+':reviewed'));
  } catch { return false; }
}

export function claimLegacy(userId:string, accept:boolean) {
  if (!legacyAvailable(userId)) return loadState(userId);
  const saved=loadState(userId);
  if (!accept) {
    localStorage.setItem(STORAGE_KEY+':'+userId+':reviewed','1');
    return saved;
  }
  const old=loadState();
  const merged={...old,
    experiencedSongs:saved.experiencedSongs, songCorrections:saved.songCorrections, editedMeters:saved.editedMeters,
    experiencedSongNos:saved.experiencedSongNos,lastTaskSeen:saved.lastTaskSeen,
    completedSongNos:[...new Set([...old.completedSongNos,...saved.completedSongNos])],
    sessions:[...saved.sessions,...old.sessions.filter(s=>!saved.sessions.some(t=>t.id===s.id))],
    livePlans:[...old.livePlans,...saved.livePlans.filter(p=>!old.livePlans.some(t=>t.id===p.id) && (p.title!=='次のライブ'||p.externalSongs.length||p.songNos.length||p.date))],
    quests:[...saved.quests, ...old.quests.filter(q=>!saved.quests.some(t=>t.songNo===q.songNo))],
    activeQuestSongId:saved.activeQuestSongId ?? old.activeQuestSongId,
    activeLiveId:saved.activeLiveId ?? old.activeLiveId,
    activeLiveSongId:saved.activeLiveId ? saved.activeLiveSongId : old.activeLiveSongId,
    migratingSongId:saved.migratingSongId ?? old.migratingSongId,
    songMetersBySongId:{...old.songMetersBySongId,...saved.songMetersBySongId},
    challengePlansBySongId:{...old.challengePlansBySongId,...saved.challengePlansBySongId},
    favoriteRoutes:saved.favoriteRoutes.length?saved.favoriteRoutes:old.favoriteRoutes,
    skillLevels:Object.fromEntries([...new Set([...Object.keys(old.skillLevels),...Object.keys(saved.skillLevels)])]
      .map(name=>[name,Math.max(saved.skillLevels[name]??0,old.skillLevels[name]??0)]))};
  localStorage.setItem(STORAGE_KEY+':'+userId,JSON.stringify(merged));
  localStorage.setItem(STORAGE_KEY+':owner',userId);
  return merged;
}

export function loadState(userId?: string): QuestState {
  try {
    const raw = localStorage.getItem(userId ? STORAGE_KEY+':'+userId : STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredQuestState;
      const livePlans = Array.isArray(parsed.livePlans)
        ? parsed.livePlans.map((plan, index) => normalizeLivePlan(plan, `live-${index}`)).filter(p => parsed.quests || parsed.mode || p.title !== '次のライブ' || p.date || p.songNos.length || p.externalSongs.length || p.archivedAt)
        : parsed.livePlan
          ? [normalizeLivePlan(parsed.livePlan, 'live-migrated')]
          : [];
      return importPracticeDays({
        ...selection(parsed),
        recentQuests: parsed.recentQuests ?? [],
        experiencedSongs: parsed.experiencedSongs,
        songCorrections: parsed.songCorrections,
        editedMeters: parsed.editedMeters,
        experiencedSongNos: parsed.experiencedSongNos ?? [],
        lastTaskSeen: parsed.lastTaskSeen,
        completedSongNos: parsed.completedSongNos ?? [],
        currentGoal: parsed.currentGoal ?? null,
        favoriteRoutes: parsed.favoriteRoutes ?? [],
        sessions: parsed.sessions ?? [],
        skillLevels: { ...DEFAULT_SKILL_LEVELS, ...parsed.skillLevels },
        skillBaselineRemoved: true,
        livePlans,
      }, parsed.sessions ?? [], false);
    }
  } catch {
    // ignore
  }

  return {
    completedSongNos: [],
    currentGoal: null,
    favoriteRoutes: [],
    ...selection({}),
    sessions: [],
    skillLevels: { ...DEFAULT_SKILL_LEVELS },
    skillBaselineRemoved: true,
    livePlans: [],
  };
}

export function saveState(state: QuestState, userId: string): void {
  try {
    localStorage.setItem(STORAGE_KEY+':'+userId, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getRequiredSkills(song: Song): string[] {
  return parseSkillNames(song.必須スキル);
}

export function getAcquiredSkills(song: Song): string[] {
  return parseSkillNames(song.習得スキル);
}

export function canPlaySong(song: Song, skillLevels: Record<string, number>): { ok: boolean; missing: string[] } {
  const required = getRequiredSkills(song);
  const missing: string[] = [];
  for (const skill of required) {
    const level = skillLevels[skill] ?? 0;
    if (level < 1) {
      missing.push(skill);
    }
  }
  return { ok: missing.length === 0, missing };
}

export function getServiceFromUrl(url: string): ExternalSong['service'] {
  const lower = url.toLowerCase();
  if (lower.includes('spotify.com')) return 'Spotify';
  if (lower.includes('music.youtube.com') || lower.includes('youtube.com')) return 'YouTube Music';
  if (lower.includes('itunes.apple.com')) return 'iTunes';
  if (lower.includes('music.apple.com')) return 'Apple Music';
  return 'URL';
}

export function recommendNextSongs(
  songs: Song[],
  state: QuestState,
  limit = 8
): Song[] {
  const completed = new Set(state.completedSongNos);
  const selectedCategories = state.favoriteRoutes.length > 0
    ? state.favoriteRoutes
    : state.currentGoal
      ? [state.currentGoal]
      : [];
  songs = songs.filter(song=>song.isEtude);
  const categorySongs = selectedCategories.length > 0
    ? songs.filter((song) => selectedCategories.includes(song.推奨ルート))
    : songs;
  const incompleteCategorySongs = categorySongs.filter((song) => !completed.has(song.No));
  const candidates = incompleteCategorySongs.length > 0 ? incompleteCategorySongs : categorySongs;

  const scored = candidates.map((song) => {
    const { ok, missing } = canPlaySong(song, state.skillLevels);
    let score = 0;
    if (ok) score += 100;
    score -= missing.length * 15;
    score += song.エチュード適性 * 3;
    score += song.ジャンル定番度 * 2;
    score -= song.演奏難易度 * 2;
    return { song, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.song);
}
