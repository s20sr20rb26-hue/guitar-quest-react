import { useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { SKILL_CATEGORIES } from '@/data/songs';
import type { Song } from '@/types';
import { SongCard, type SongActions } from './SongCard';

function normalize(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
}

export function CoursesTab({ songs, actions }: { songs: Song[]; actions: SongActions }) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(false);
  const [genre, setGenre] = useState('');
  const [root, setRoot] = useState('');
  const [tech, setTech] = useState('all');
  const [hide, setHide] = useState(false);
  const category = SKILL_CATEGORIES.find((k) => k.key === tech);
  const terms = normalize(search.trim()).split(/\s+/);
  const matches = songs.filter((s) => {
    if (hide && actions.state.completedSongNos.includes(s.No)) return false;
    if ((genre && s.推奨ルート !== genre) || (root && s.ルーツ !== root)) return false;
    const skills = [s.主スキル, s.習得スキル, s.必須スキル].join(' ');
    if (category?.keywords.length && !category.keywords.some((k) => skills.includes(k))) return false;
    const haystack = normalize([s.曲名, s.アーティスト, s.推奨ルート, s.ルーツ, skills].join(' '));
    return terms.every((t) => haystack.includes(t));
  });
  return (
    <>
      <div className="between">
        <h1>曲</h1>
        <button
          className="circle"
          aria-expanded={filters}
          aria-label="絞り込み"
          title="絞り込み"
          onClick={() => setFilters(!filters)}
        >
          <SlidersHorizontal size={20} />
          {(genre || root || tech !== 'all' || hide) && <span className="size-1.5 rounded-full bg-white" />}
        </button>
      </div>
      <label className="row search">
        <Search size={19} />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="曲名・アーティスト・技術で検索"
          placeholder="曲名・アーティスト・技術"
        />
      </label>
      {filters && (
        <div className="growth grid gap-2 py-3">
          <select aria-label="カテゴリ" value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">全カテゴリ</option>
            {[...new Set(songs.map((s) => s.推奨ルート).filter(Boolean))].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <select aria-label="ルーツ" value={root} onChange={(e) => setRoot(e.target.value)}>
            <option value="">全ルーツ</option>
            {[...new Set(songs.map((s) => s.ルーツ).filter(Boolean))].sort().map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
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
                setRoot('');
                setGenre('');
                setHide(false);
              }}
            >
              解除
            </button>
          </div>
        </div>
      )}
      <div>
        {matches.map((song) => (
          <SongCard key={song.No} song={song} actions={actions} />
        ))}
      </div>
      {!matches.length && <p className="empty">該当する曲がありません</p>}
    </>
  );
}
