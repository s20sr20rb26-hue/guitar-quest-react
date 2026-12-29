import { RegisterTrack } from './SongMetadata';
import { rootLabel } from '../../supabase/functions/_shared/genres';
import { useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { SKILL_CATEGORIES } from '@/data/songs';
import type { Song } from '@/types';
import { matchesRoots, parseRoots } from '@/lib/roots';
import { RootChoices } from './RootChoices';
import { SongList, type SongActions } from './SongCard';

function normalize(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
}

export function CoursesTab({ songs, actions }: { songs: Song[]; actions: SongActions }) {
  const [search, setSearch] = useState('');
  const [registered, setRegistered] = useState<number>();
  const [filters, setFilters] = useState(false);
  const [genre, setGenre] = useState('');
  const [roots, setRoots] = useState<string[]>([]);
  const [tech, setTech] = useState('all');
  const [hide, setHide] = useState(false);
  const category = SKILL_CATEGORIES.find((k) => k.key === tech);
  const terms = normalize(search.trim()).split(/\s+/);
  const matches = songs.filter((s) => {
    if (hide && actions.state.completedSongNos.includes(s.No)) return false;
    if ((genre && s.推奨ルート !== genre) || !matchesRoots(s.roots.map(rootLabel), roots)) return false;
    const skills = [s.主スキル, s.習得スキル, s.必須スキル].join(' ');
    if (category?.keywords.length && !category.keywords.some((k) => skills.includes(k))) return false;
    const haystack = normalize([s.曲名, s.アーティスト, s.推奨ルート, ...s.ルーツ, ...s.roots.map(rootLabel), skills].join(' '));
    return terms.every((t) => haystack.includes(t));
  });
  return (
    <>
      <div className="library-search row">
        <label className="row search">
          <Search size={19} />
          <input
            type="search"
            value={search}
            onChange={(e) => {setRegistered(undefined);setSearch(e.target.value);}}
            aria-label="曲名・アーティスト・技術・ルーツで検索"
            placeholder="曲名・技術・ルーツなど"
          />
        </label>
        <button
          className="circle tool relative"
          aria-expanded={filters}
          aria-label="絞り込み"
          title="絞り込み"
          onClick={() => setFilters(!filters)}
        >
          <SlidersHorizontal size={17} />
          {(genre || roots.length > 0 || tech !== 'all' || hide) && <span className="absolute top-0 right-0 size-1.5 rounded-full bg-white" />}
        </button>
      </div>
      {filters && (
        <div className="card growth grid gap-2">
          <select aria-label="カテゴリ" value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">全カテゴリ</option>
            {[...new Set(songs.map((s) => s.推奨ルート).filter(Boolean))].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <RootChoices
            choices={parseRoots(songs.flatMap((s) => s.roots.map(rootLabel))).sort((a, b) => a.localeCompare(b, 'ja'))}
            selected={roots}
            onChange={setRoots}
            hint="いずれかに一致"
          />
          <select aria-label="スキル" value={tech} onChange={(e) => setTech(e.target.value)}>
            {SKILL_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          <div className="between">
            <label>
              <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> 習得済みを隠す
            </label>
            <button
              className="link"
              onClick={() => {
                setTech('all');
                setRoots([]);
                setGenre('');
                setHide(false);
              }}
            >
              解除
            </button>
          </div>
        </div>
      )}
      {registered && <p className="muted text-sm mb-3" role="status">ライブラリに登録しました</p>}
      {!matches.length && search.trim() && !genre && !roots.length && tech==='all' && !hide ?
        <div className="card listcard"><RegisterTrack key={search} query={search} added={id=>{
          setSearch(''); setRegistered(id);
        }} /></div> :
        <SongList songs={registered ? [...matches].sort((a,b)=>Number(b.No===registered)-Number(a.No===registered)) : matches} actions={actions} />}
    </>
  );
}
