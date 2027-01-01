import type { Song } from '../types.ts';
import { rootLabel } from '../../supabase/functions/_shared/genres.ts';
import { matchesRoots } from './roots.ts';

export const levels = [[1, 3], [4, 6], [7, 8]] as const;
export interface SongFilters {
  allSongs: boolean;
  level?: typeof levels[number];
  category: string;
  roots: string[];
  skill?: { key: string; label: string; keywords?: readonly string[] };
  hideCompleted: boolean;
}

export const defaultFilters: SongFilters = {
  allSongs: false, category: '', roots: [], hideCompleted: false,
};

export function activeFilters(filters: SongFilters) {
  const { allSongs, level, category, roots, skill, hideCompleted } = filters;
  const chips: { label: string; clear: Partial<SongFilters> }[] = [];
  if (allSongs) chips.push({ label: '全曲', clear: { allSongs: false } });
  if (level) chips.push({ label: 'Lv.' + level.join('–'), clear: { level: undefined } });
  if (category) chips.push({ label: 'カテゴリ · ' + category, clear: { category: '' } });
  for (const root of roots) {
    chips.push({ label: 'ルーツ · ' + root, clear: { roots: roots.filter(r => r !== root) } });
  }
  if (skill) chips.push({ label: 'スキル · ' + skill.label, clear: { skill: undefined } });
  if (hideCompleted) chips.push({ label: '習得済みを隠す', clear: { hideCompleted: false } });
  return chips;
}

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
}

export function searchSongs(songs: Song[], query: string, filters: SongFilters, completed: number[]) {
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const { allSongs, level, category, roots, skill, hideCompleted } = filters;
  const excluded = new Set(hideCompleted ? completed : []);
  return songs.filter(song => {
    if ((!allSongs && !song.isEtude) || excluded.has(song.No)) return false;
    if (category && song.category !== category) return false;
    if (level && (song.difficulty < level[0] || song.difficulty > level[1] ||
      (song.analysisState !== 'ready' && song.analysisSource !== 'manual'))) return false;
    const labels = song.roots.map(rootLabel);
    if (!matchesRoots(labels, roots)) return false;
    const techniques = [song.主スキル, song.必須スキル, song.習得スキル].join(' ');
    // The skill tree links to one exact skill, while the library also offers broader groups.
    if (skill && !(skill.keywords
      ? skill.keywords.some(keyword => techniques.includes(keyword))
      : song.skillIds.includes(skill.key))) return false;
    if (!terms.length) return true;
    const haystack = normalize([song.title, song.artist, song.category, ...song.ルーツ, ...labels, techniques].join(' '));
    return terms.every(term => haystack.includes(term));
  });
}
