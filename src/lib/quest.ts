import type { Song } from '@/types';
import { DEFAULT_SKILL_LEVELS as GENERATED_SKILL_LEVELS, parseSkillNames } from '@/data/skills';

export interface SkillProgress {
  skill: string;
  level: number;
}

export interface PracticeSession {
  section?: string;
  part?: string;
  codes?: string[];
  shared?: boolean;
  cloud?: boolean;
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
  externalSongs: ExternalSong[];
  createdAt: string;
  archivedAt?: string;
}

export interface QuestState {
  questQueue?: number[];
  experiencedSongNos?: number[];
  lastTaskSeen?: string;
  recentQuests?: number[];
  completedSongNos: number[];
  currentGoal: string | null;
  favoriteRoutes: string[];
  weeklySongNo: number | null;
  weekStartedAt: string | null;
  sessions: PracticeSession[];
  skillLevels: Record<string, number>;
  skillBaselineRemoved: boolean;
  livePlans: LivePlan[];
  activeLivePlanId: string | null;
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
    title: plan.title?.trim() || '次のライブ',
    date: plan.date || '',
    songNos: Array.isArray(plan.songNos) ? plan.songNos : [],
    externalSongs: Array.isArray(plan.externalSongs) ? plan.externalSongs : [],
    createdAt: 'createdAt' in plan && plan.createdAt ? plan.createdAt : new Date(0).toISOString(),
    ...('archivedAt' in plan && plan.archivedAt ? { archivedAt: plan.archivedAt } : {}),
  };
}

function makeInitialLivePlan(): LivePlan {
  return createLivePlan('次のライブ');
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
    questQueue:saved.questQueue,experiencedSongNos:saved.experiencedSongNos,lastTaskSeen:saved.lastTaskSeen,
    completedSongNos:[...new Set([...old.completedSongNos,...saved.completedSongNos])],
    sessions:[...saved.sessions,...old.sessions.filter(s=>!saved.sessions.some(t=>t.id===s.id))],
    livePlans:[...old.livePlans,...saved.livePlans.filter(p=>!old.livePlans.some(t=>t.id===p.id) && (p.title!=='次のライブ'||p.externalSongs.length||p.songNos.length||p.date))],
    weeklySongNo:saved.weeklySongNo??old.weeklySongNo, weekStartedAt:saved.weekStartedAt??old.weekStartedAt,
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
      const livePlans = Array.isArray(parsed.livePlans) && parsed.livePlans.length > 0
        ? parsed.livePlans.map((plan, index) => normalizeLivePlan(plan, `live-${index}`))
        : parsed.livePlan
          ? [normalizeLivePlan(parsed.livePlan, 'live-migrated')]
          : [makeInitialLivePlan()];
      const availableLive = livePlans.find((plan) => !plan.archivedAt);
      const savedActiveLive = livePlans.find(
        (plan) => plan.id === parsed.activeLivePlanId && !plan.archivedAt
      );

      return {
        recentQuests: parsed.recentQuests ?? [],
        questQueue: parsed.questQueue ?? [],
        experiencedSongNos: parsed.experiencedSongNos ?? [],
        lastTaskSeen: parsed.lastTaskSeen,
        completedSongNos: parsed.completedSongNos ?? [],
        currentGoal: parsed.currentGoal ?? null,
        favoriteRoutes: parsed.favoriteRoutes ?? [],
        weeklySongNo: parsed.weeklySongNo ?? null,
        weekStartedAt: parsed.weekStartedAt ?? null,
        sessions: parsed.sessions ?? [],
        skillLevels: { ...DEFAULT_SKILL_LEVELS, ...parsed.skillLevels },
        skillBaselineRemoved: true,
        livePlans,
        activeLivePlanId: savedActiveLive?.id ?? availableLive?.id ?? null,
      };
    }
  } catch {
    // ignore
  }

  const initialLive = makeInitialLivePlan();
  return {
    completedSongNos: [],
    currentGoal: null,
    favoriteRoutes: [],
    weeklySongNo: null,
    weekStartedAt: null,
    sessions: [],
    skillLevels: { ...DEFAULT_SKILL_LEVELS },
    skillBaselineRemoved: true,
    livePlans: [initialLive],
    activeLivePlanId: initialLive.id,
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

export function getWeekProgress(weekStartedAt: string | null): { day: number; percent: number } {
  if (!weekStartedAt) return { day: 1, percent: 14 };
  const start = new Date(weekStartedAt).getTime();
  const diff = Date.now() - start;
  const day = Math.min(7, Math.max(1, Math.floor(diff / 86400000) + 1));
  return { day, percent: Math.round((day / 7) * 100) };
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
