import type { ExperiencedSongEntry, PlayPart, SkillAxis, Song, SongCorrection, SongFields, SongRecord } from '../types.ts';
import type { Growth, Skill } from './growth.ts';
import type { QuestState } from './quest.ts';
import type { SongMeters } from './challenge.ts';
import { axes, mapTags, rootLabel } from '../../supabase/functions/_shared/genres.ts';

export const axisLabels = ['ピッキング','左手','コード','リズム','リード','表現'];
export const parts: Record<PlayPart,string> = { both:'両方', backing:'バッキング', lead:'リード' };
const multipliers = { backing:[.8,.8,1,1,.4,.8], lead:[1,1,.6,.9,1,.9], both:[1,1,1,1,1,1] };
const groups = ['ピッキング・右手','フィンガリング・左手','コード','リズム','リードギター','音楽性'];
function groupAxis(skill: Skill) {
  const index = groups.indexOf(skill.group_name);
  return index !== -1 ? index : skill.group_name === 'カッティング' ? 3 : skill.group_name === '基礎' ? 0 : 5;
}
function vector(fn: (axis: SkillAxis, index: number) => number) {
  return Object.fromEntries(axes.map((axis,i) => [axis,fn(axis,i)])) as Record<SkillAxis, number>;
}

export function songRecord(fields: SongFields, skills: Skill[], meta: Partial<SongRecord> = {}): Song {
  const lv = fields.Lv;
  const roots = meta.roots ?? mapTags(fields.ルーツ.map(name => ({name})));
  // Curated songs have skill links but no six-axis ratings. Linked groups carry
  // the full requirement, with smaller supporting demands for the other axes.
  const name = fields.主スキル + '・' + fields.習得スキル;
  const patterns = [/ピッキ|アルペジオ/, /左手|フィンガ|ハンマ|プリング|スライド/, /コード|バレー/, /リズム|ビート|カッティング|ストローク/, /ソロ|リード|チョーキング|速弾/, /表現|音作り|ビブラート/];
  const base = [.65,.65,.45,.7,.25,.4];
  const requirements = vector((_, i) => {
    const primary = skills.some(k => groupAxis(k) === i) || patterns[i].test(name);
    return +(lv * (primary ? 1 : base[i])).toFixed(2);
  });
  return {
    ...fields, id:String(fields.No), title:fields.曲名, artist:fields.アーティスト,
    difficulty:lv, category:fields.推奨ルート, isEtude:fields.No <= 99,
    etudeSuitability:fields.エチュード適性 * 20, standardScore:fields.ジャンル定番度 * 20,
    skillIds:skills.map(k=>k.code), axisRequirements:requirements, roots,
    analysisSource:'curated', rootsSource:'curated', analysisState:'ready',
    updatedAt:'2026-12-26T00:00:00Z', ...meta,
  };
}

export function correctedSong(song: Song, edit?: SongCorrection): Song {
  if (!edit) return song;
  const difficulty = edit.difficulty ?? song.difficulty;
  const roots = edit.roots ?? song.roots;
  return { ...song, difficulty, Lv:difficulty, 演奏難易度:difficulty, roots, ルーツ:roots.map(rootLabel),
    rootsSource:edit.roots ? 'manual' : song.rootsSource, updatedAt:edit.updatedAt,
    analysisSource:edit.difficulty ? 'manual' : song.analysisSource,
    axisRequirements: vector(axis => Math.min(8,(song.axisRequirements[axis] ?? 0)*difficulty/song.difficulty)),
  };
}

export function experienceEntries(state: Pick<QuestState,'experiencedSongs'|'experiencedSongNos'>): ExperiencedSongEntry[] {
  return state.experiencedSongs ?? (state.experiencedSongNos ?? []).map(no => ({
    songId:String(no),part:'both',addedAt:new Date(0).toISOString(),
  }));
}
export const meterTotal = (m: SongMeters) => m.remember + m.fingers + m.listen;
export function readinessFactor(experienced: boolean, meters?: SongMeters) {
  if (!meters) return experienced ? .78 : 0;
  const total = meterTotal(meters);
  return experienced ? Math.max(.5, .45 + .55 * total / 15) : total >= 6 ? total / 15 : 0;
}
export function topThree(values: number[]) {
  const top = [...values].sort((a,b) => b-a).slice(0,3);
  const weights = [[], [1], [.65,.35], [.5,.3,.2]][top.length];
  return top.reduce((sum,n,i)=>sum+weights[i]*n,0);
}

export function estimate(data: Growth, state: QuestState, songs: Song[]) {
  const byId = new Map(experienceEntries(state).map(e=>[e.songId,e]));
  const contributions = axes.map(()=>[] as number[]);
  const practice = new Map<string,number>();
  const weak = new Map<string, keyof SongMeters>();
  const seen = new Set<string>();
  const strength = new Set<string>();
  const evidence = new Set<number>();
  const inferred = new Map<string,{songs:Set<number>;stable:Set<number>;level:number}>();
  const skillAxes = new Map(data.skills.map(k=>[k.code,groupAxis(k)]));
  const weakest = (m:SongMeters) => (['remember','fingers','listen'] as const).reduce((a,b)=>m[a]<=m[b]?a:b);
  for (const song of songs) {
    const entry = byId.get(song.id);
    const meters = state.songMetersBySongId?.[song.id];
    const total = meters ? meterTotal(meters) : 0;
    const factor = readinessFactor(!!entry, meters);
    const part = entry?.part ?? state.songCorrections?.[song.id]?.part ?? 'both';
    const edits = state.songCorrections?.[song.id];
    if (factor) {
      evidence.add(song.No);
      if (song.analysisState==='ready' || edits?.difficulty) {
        axes.forEach((axis,i)=>{
          const req = song.axisRequirements[axis] ?? 0;
          if (req>0) contributions[i].push(req * factor * multipliers[part][i]);
        });
      }
    }
    for (const code of song.skillIds) {
      if (meters && total < 10 && (total>0 || entry || state.sessions?.some(s=>s.songNo===song.No && s.meters)))
        weak.set(code,weakest(meters));
      if (!factor) continue;
      seen.add(code);
      const skill = inferred.get(code) ?? {songs:new Set<number>(),stable:new Set<number>(),level:0};
      const index = skillAxes.get(code) ?? 0;
      skill.songs.add(song.No);
      const demand = song.axisRequirements[axes[index]] ?? song.difficulty;
      skill.level = Math.max(skill.level, Math.round(demand*factor*multipliers[part][index]));
      practice.set(code,Math.max(practice.get(code) ?? 0, meters ? total/15 : .6));
      if (total >= 10 && multipliers[part][index]>=.6) {
        strength.add(code);
        skill.stable.add(song.No);
      }
      inferred.set(code,skill);
    }
  }
  const manual = axes.map(()=>0);
  for (const skill of data.skills) {
    const stats = data.stats[skill.code];
    const i = groupAxis(skill);
    const stage = Math.max(0,...data.ratings.filter(r=>r.code===skill.code).map(r=>r.stage));
    const level = Math.max(stats?.skill_level ?? 0, state.skillLevels?.[skill.name] ?? 0, i===5 ? stage*2 : 0);
    manual[i] = Math.max(manual[i], level);
    if (level || stage || stats?.practice_minutes || stats?.experienced_songs) seen.add(skill.code);
    if (stats?.confirmed_level || stats?.mastered_songs || stage>=4 || (skill.category==='スタイル' && stage)) strength.add(skill.code);
    practice.set(skill.code,Math.max(practice.get(skill.code) ?? 0,strength.has(skill.code)?1:stage/4));
  }
  const estimatedAxisLevels = vector((_,i)=>Math.min(8,Math.round(10*Math.max(manual[i],topThree(contributions[i])))/10));
  // The strongest demonstrated axis determines the ceiling for the next step.
  const estimatedOverallLevel = Math.max(1,Math.round(Math.max(...Object.values(estimatedAxisLevels))));
  return { estimatedAxisLevels,estimatedOverallLevel,inferred,seen,strength,practice,weak,evidence,byId,
    beginner: !evidence.size && !manual.some(Boolean) && !data.ratings.some(r=>r.stage>0) };
}
