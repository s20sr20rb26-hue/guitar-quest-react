import { estimate, meterTotal } from './ability.ts';
import { rootLabel, type RootId } from '../../supabase/functions/_shared/genres.ts';
import type { Song, SongRecord, SongCorrection } from '@/types';
import type { QuestState, PracticeSession } from './quest';
import { correctedSong, songRecord } from './ability.ts';
import { parseRoots } from './roots.ts';

export const stages = ['未確認', '経験', '低速', '原速', '安定'];
export const relations = { prerequisite: '前提', development: '発展', branch: '派生', related: '関連', pair: '対' };
export type Role = '主' | '習得' | '必須';
export type Skill = { code: string; name: string; category: string; group_name: string; description?: string };
export type Link = {
  song_id: number;
  code: string;
  roles: Role[];
  xp_override: number | null;
  required_level: number | null;
};
export type Edge = {
  src: string;
  dst: string;
  relation: keyof typeof relations;
  source: string;
  weight: number;
  is_active: boolean;
};
type Row = {
  song_id: number;
  title: string;
  artist: string;
  difficulty: number;
  aptitude: number;
  standard_score: number;
  genre: string;
  roots: string | string[];
  is_etude?: boolean;
  suitability_pct?: number;
  standard_pct?: number;
  raw_tags?: string[];
  roots_source?: SongRecord['rootsSource'];
  analysis_source?: SongRecord['analysisSource'];
  analysis_state?: SongRecord['analysisState'];
  axis_requirements?: SongRecord['axisRequirements'];
  part_difficulty?: SongRecord['partDifficulty'];
  tuning?: string;
  updated_at?: string;
};
type Stats = {
  skill_level: number;
  confirmed_level: number;
  estimated: boolean;
  total_xp: number;
  experienced_songs: number;
  mastered_songs: number;
  practice_minutes: number;
  last_practiced_at: string | null;
};
export type PracticeRow = {
  id: string;
  song_id: number | null;
  title: string;
  artist: string;
  practiced_at: string;
  duration_min: number;
  memo: string;
  focus: string;
  rating: number;
  codes: string[];
  section: string;
  part: string;
  meters?: PracticeSession['meters'] | null;
  artwork?: string;
  external_id?: string;
  live_id?: string;
};
export type Growth = {
  admin: boolean;
  config: {
    main_xp: number;
    learn_xp: number;
    required_xp: number;
    stable_count: number;
    rates: number[];
    weights: number[];
  };
  skills: Skill[];
  songs: Row[];
  edges: Edge[];
  links: Link[];
  aliases: Record<string, string>;
  stats: Record<string, Stats>;
  history: PracticeRow[];
  showcase: Record<string, string>;
  ratings: {
    song_id: number;
    code: string;
    stage: number;
    earned_xp: number;
    verified_at: string;
    technical_level: number | null;
  }[];
};
export type PracticeDetails = { section: string; part: string; codes: string[]; };
export function toSession(p: PracticeRow): PracticeSession {
  return {
    id: p.id,
    songNo: p.song_id ?? 0,
    songName: p.title,
    artist: p.artist,
    date: p.practiced_at,
    durationMin: p.duration_min,
    focus: p.focus,
    memo: p.memo,
    rating: p.rating,
    artworkUrl: p.artwork,
    externalSongId: p.external_id,
    livePlanId: p.live_id,
    codes: p.codes,
    section: p.section,
    part: p.part,
    meters: p.meters ?? undefined,
    cloud: true,
  };
}

export function catalog(data: Growth, edits?: Record<string,SongCorrection>): Song[] {
  const names = new Map(data.skills.map((k) => [k.code, k.name]));
  return data.songs.map((s) => {
    const tags = (role: Role) =>
      data.links
        .filter((l) => l.song_id === s.song_id && l.roles.includes(role))
        .map((l) => names.get(l.code))
        .filter(Boolean)
        .join('・');
    const skills = data.links.filter(l=>l.song_id===s.song_id).flatMap(l=>data.skills.filter(k=>k.code===l.code));
    return correctedSong(songRecord({
      No: s.song_id,
      曲名: s.title,
      アーティスト: s.artist,
      演奏難易度: s.difficulty,
      Lv: s.difficulty,
      エチュード適性: s.aptitude,
      ジャンル定番度: s.standard_score,
      推奨ルート: s.genre,
      ルーツ: parseRoots(s.roots),
      主スキル: tags('主'),
      必須スキル: tags('必須'),
      習得スキル: tags('習得'),
      壁: '',
      次候補: '',
      一言説明: '',
      練習ポイント: '',
      参考動画URL: '',
    }, skills, {
      isEtude:s.is_etude ?? s.song_id<=99,
      etudeSuitability:s.suitability_pct ?? s.aptitude*20,
      standardScore:s.standard_pct ?? s.standard_score*20,
      rawTags:s.raw_tags, tuning:s.tuning, partDifficulty:s.part_difficulty,
      ...(s.axis_requirements && Object.keys(s.axis_requirements).length ? {axisRequirements:s.axis_requirements}:{}),
      rootsSource:s.roots_source ?? 'curated', analysisSource:s.analysis_source ?? 'curated',
      aiEstimated:s.analysis_source==='llm', analysisState:s.analysis_state ?? 'ready',
      ...(s.updated_at ? {updatedAt:s.updated_at}:{}),
    }), edits?.[s.song_id]);
  });
}

export function resolveSong(songs: Song[], title: string, artist: string) {
  const norm = (text: string) => text.normalize('NFKC').trim().toLowerCase();
  const matches = songs.filter((s) => norm(s.曲名) === norm(title) && norm(s.アーティスト) === norm(artist));
  return matches.length === 1 ? matches[0].No : 0;
}

export const modes = ['ステップアップ', '弱点克服', '得意技強化', '新技術開拓', '復習', 'ライブ対策'] as const;
export type Mode = (typeof modes)[number];
export const RECOMMENDATION_WEIGHTS = [25,25,20,15,10,5] as const;
export function recommendationWeights(weights: number[]) {
  return weights.length===6 && weights.every(v=>v>=0) && weights.reduce((a,b)=>a+b,0)===100
    ? [...weights] : [...RECOMMENDATION_WEIGHTS] as number[];
}
const meterNames = {remember:'覚えてる', fingers:'指が動く', listen:'聴けてる'};
const concise = (s:string, fallback:string, max=10) =>
  [...s].reduce((sum,ch)=>sum+(ch.charCodeAt(0)>127 ? 1 : .6),0)<=max ? s : fallback;
const timestamp = (s?:string|null)=>s ? Date.parse(s) || 0 : 0;

export function recommendations(
  data: Growth,
  state: QuestState,
  songs: Song[],
  mode: Mode,
  focus?: string,
  manual = false,
  includeLearned = false,
  root?: RootId,
) {
  // An individual detail or filtered list must still use the full evidence base.
  const all = songs.length===data.songs.length ? songs : catalog(data, state.songCorrections);
  const ability = estimate(data,state,all);
  const {estimatedOverallLevel:level, beginner, strength, seen, weak, evidence, byId} = ability;
  const completed = new Set(state.completedSongNos);
  const sessions = state.sessions;
  const recent = new Set([...evidence,...sessions.slice(0,20).map(s=>s.songNo), ...completed]);
  const history = all.filter(s=>recent.has(s.No));
  const genres = new Set([...state.favoriteRoutes,...history.map(s=>s.category)]);
  const roots = new Set(history.flatMap(s=>s.roots));
  const liveIds = new Set(state.livePlans
    .filter(p=>!p.archivedAt && (!p.date || p.date>=new Date().toLocaleDateString('sv-SE')))
    .flatMap(p=>[...p.songNos,...p.externalSongs.map(s=>resolveSong(all,s.title,s.artist))]));
  const liveSongs = all.filter(s=>liveIds.has(s.No));
  const names = new Map(data.skills.map(k=>[k.code,k.name]));
  const styles = new Set(data.skills.filter(k=>k.category==='スタイル').map(k=>k.code));
  const weights = recommendationWeights(data.config.weights);
  if (beginner) {
    const shift = Math.max(0,Math.min(5,10-weights[5],weights[2]));
    weights[2]-=shift;
    weights[5]+=shift;
  }
  const scoreList = songs.flatMap(song=>{
    const review = mode==='復習';
    const entry = byId.get(song.id);
    const meters = state.songMetersBySongId?.[song.id];
    const recorded = entry || completed.has(song.No) || (meters && meterTotal(meters)>0) ||
      sessions.some(s=>s.songNo===song.No) || data.ratings.some(r=>r.song_id===song.No && r.stage>0);
    if (!song.isEtude && (!review || !recorded || root)) return [];
    if (root && !song.roots.includes(root)) return [];
    const links = data.links.filter(l=>l.song_id===song.No);
    if (focus && !song.skillIds.includes(focus)) return [];
    const targets = links.filter(l=>l.roles.includes('主') || l.roles.includes('習得')).map(l=>l.code);
    const prerequisites = links.filter(l=>l.roles.includes('必須'));
    const learned = completed.has(song.No) || (targets.length>0 && targets.every(code=>
      data.ratings.some(r=>r.song_id===song.No && r.code===code && r.stage>=(styles.has(code)?1:4))));
    if (learned && !review && !includeLearned && !root) return [];
    if (entry && mode==='ステップアップ' && !manual && !focus && !root) return [];
    const last = Math.max(timestamp(entry?.addedAt),...sessions.filter(p=>p.songNo===song.No).map(p=>timestamp(p.date)),
      ...data.ratings.filter(r=>r.song_id===song.No && r.stage>0).map(r=>timestamp(r.verified_at)));
    const techniqueAge = Math.max(0,...song.skillIds.filter(k=>strength.has(k)).map(k=>timestamp(data.stats[k]?.last_practiced_at)));
    const stale = Date.now()-7*86400000;
    if (review && ((last || techniqueAge)>stale || !(learned || entry || (meters && meterTotal(meters)>=10) || techniqueAge))) return [];
    const missing = targets.filter(k=>!seen.has(k));
    const gaps = targets.filter(k=>!strength.has(k) || weak.has(k));
    const weakness = song.skillIds.find(k=>weak.has(k)) ??
      song.skillIds.find(k=>seen.has(k) && !strength.has(k) && !styles.has(k));
    const best = song.skillIds.find(k=>strength.has(k));
    const overlap = song.roots.find(r=>roots.has(r));
    const live = (mode==='ライブ対策' ? liveSongs : []).map(source=>({
      source, code:source.skillIds.find(k=>song.skillIds.includes(k)), common:source.roots.find(r=>song.roots.includes(r)),
    })).filter(x=>x.code || x.common).sort((a,b)=>Number(!!b.common)+Number(!!b.code)-Number(!!a.common)-Number(!!a.code))[0];
    if ((mode==='弱点克服' && !weakness) || (mode==='得意技強化' && !best) ||
        (mode==='新技術開拓' && !missing.length) || (mode==='ライブ対策' && !live)) return [];
    const diff = song.difficulty-level;
    if (beginner && !manual && !focus && !root && mode==='ステップアップ' && song.difficulty>3) return [];
    const ready = prerequisites.length ? prerequisites.reduce((sum,l)=>sum+(ability.practice.get(l.code) ?? 0),0)/prerequisites.length : 1;
    const fit = beginner && song.difficulty<=3 ? 1 : Math.max(0,1-.32*Math.max(0,-diff,diff-1));
    const novelty = gaps.length / Math.max(1,targets.length);
    const categoryMatch = genres.has(song.category);
    const rootMatch = mode==='ライブ対策' ? !!live?.common : !!overlap;
    const factors = [ready,fit,novelty,song.etudeSuitability/100,
      (Number(categoryMatch)+Number(rootMatch))/2,song.standardScore/100];
    const score = Math.max(0,Math.min(100,Math.round(factors.reduce((sum,v,i)=>sum+v*weights[i],0))));
    const code = focus ?? (mode==='弱点克服' ? weakness : mode==='得意技強化' ? best :
      mode==='ライブ対策' ? live?.code : mode==='新技術開拓' ? missing[0] : gaps[0]) ?? targets[0];
    const skill = concise(names.get(code) || song.主スキル.split('・')[0] || 'フレーズ','演奏技術');
    const low = weakness && weak.get(weakness);
    const common = root ?? overlap;
    const reason = mode==='ライブ対策' && liveIds.has(song.No)
      ? '本番に向けて'+skill+'を確認'
      : mode==='ライブ対策' && live
      ? (live.code ? '「'+concise(live.source.title,'ライブ曲',7)+'」と共通の'+skill : rootLabel(live.common!)+'でライブ曲を先取り')
      : review ? '久しぶりの'+skill+'を復習'
      : mode==='弱点克服' ? (low ? meterNames[low]+'を強化 · ' : '苦手を克服 · ')+skill
      : mode==='得意技強化' ? '得意な'+skill+'に磨きをかける'
      : common ? rootLabel(common)+'の源流 · '+skill
      : mode==='新技術開拓' ? '初めての'+skill+'に挑戦'
      : beginner ? (song.standardScore>=80?'定番曲で':'入門曲で')+skill+'を練習'
      : diff===1 ? '今の実力＋1段階 · '+skill
      : skill+'の'+(diff>1?'ステップアップ':'基礎固め');
    const next = targets.some(k=>data.edges.some(e=>e.is_active && e.dst===k && strength.has(e.src) && e.relation!=='related'));
    const priority = mode==='ライブ対策' ? 12*Number(!!live?.code)+12*Number(!!live?.common)+5*Number(liveIds.has(song.No))
      : mode==='弱点克服' ? 12*Number(!!low)+7*Number(!!overlap)
      : mode==='得意技強化' ? 12*Number(categoryMatch)+8*song.skillIds.filter(k=>strength.has(k)).length/Math.max(1,song.skillIds.length)
      : mode==='新技術開拓' ? 16*Number(!!overlap)
      : mode==='ステップアップ' ? (beginner ? song.standardScore*.15 : diff>=0 && diff<=1.5 ? 18 : 0)+song.etudeSuitability*.04
      : 0;
    return [{song,score,reason,last:last||techniqueAge,tags:targets.map(k=>names.get(k)),live:liveIds.has(song.No),next,rank:score+priority}];
  }).sort((a,b)=>(mode==='復習'?a.last-b.last:0) || b.rank-a.rank || Number(b.next)-Number(a.next) || a.song.No-b.song.No);
  if (!beginner || mode!=='ステップアップ' || manual || root || focus) return scoreList;
  const levels = new Set<number>();
  const first = scoreList.filter(o=>!levels.has(o.song.difficulty) && levels.add(o.song.difficulty));
  return [...first,...scoreList.filter(o=>!first.includes(o))];
}

export function profileItems(data: Growth, state: QuestState, songs: Song[]) {
  const earned = data.skills.filter((k) => data.stats[k.code]?.experienced_songs);
  const best = earned
    .filter((k) => data.stats[k.code].skill_level > 0)
    .sort(
      (a, b) =>
        data.stats[b.code].confirmed_level - data.stats[a.code].confirmed_level ||
        data.stats[b.code].skill_level - data.stats[a.code].skill_level,
    );
  const active = data.skills.filter(
    (k) =>
      k.category !== 'スタイル' &&
      !data.stats[k.code]?.confirmed_level &&
      (data.stats[k.code]?.practice_minutes || data.stats[k.code]?.experienced_songs),
  );
  const genres = [
    ...new Set([
      ...earned.filter((k) => k.category === 'スタイル').map((k) => k.name),
      ...songs.filter((s) => state.sessions.some((p) => p.songNo === s.No)).map((s) => s.推奨ルート),
    ]),
  ];
  return {
    得意な技術: best
      .slice(0, 3)
      .map((k) => k.name)
      .join('、'),
    習得中: active
      .slice(0, 5)
      .map((k) => k.name)
      .join('、'),
    経験ジャンル: genres.join('、'),
    習得楽曲数: state.completedSongNos.length + '曲',
    最近達成したクエスト: (state.recentQuests ?? [])
      .map((no) => songs.find((s) => s.No === no)?.曲名)
      .filter(Boolean)
      .join('、'),
  };
}
