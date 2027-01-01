import { useRef, useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { RootId, Song } from '@/types';
import { SKILL_CATEGORIES } from '@/data/songs';
import { rootLabel } from '../../supabase/functions/_shared/genres';
import { parseRoots } from '@/lib/roots';
import type { Skill } from '@/lib/growth';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import { activeFilters, defaultFilters, levels, searchSongs, type SongFilters } from '@/lib/songSearch';
import { RegisterTrack } from './SongMetadata';
import { RootChoices } from './RootChoices';
import { SongList, type SongActions } from './SongCard';
import { PracticeSheet } from './PracticeSheet';

interface LibraryProps {
  songs: Song[];
  actions: SongActions;
  skills: Skill[];
  startRoot?: RootId;
  startSkill?: string;
  allSongs?: boolean;
  children: ReactNode;
}

function FilterSheet({ songs, skills, completed, query, filters, close, apply }: {
  songs: Song[];
  skills: Skill[];
  completed: number[];
  query: string;
  filters: SongFilters;
  close: () => void;
  apply: (next: SongFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const patch = (changes: Partial<SongFilters>) => setDraft(prev => ({ ...prev, ...changes }));
  const count = searchSongs(songs, query, draft, completed).length;
  const categories = [...new Set(songs.map(s => s.category).filter(Boolean))];
  const roots = parseRoots(songs.flatMap(s => s.roots.map(rootLabel))).sort((a,b) => a.localeCompare(b, 'ja'));
  const groups = SKILL_CATEGORIES.filter(group => group.key !== 'all');
  const exact = skills.map(skill => ({ key: skill.code, label: skill.name }));
  return <PracticeSheet title="絞り込み" close={close}>
    <div className="song-filters">
      <fieldset>
        <legend>対象範囲</legend>
        <div className="scope-options">
          <button className="chip" aria-pressed={!draft.allSongs} onClick={() => patch({ allSongs: false })}>エチュード</button>
          <button className="chip" aria-pressed={draft.allSongs} onClick={() => patch({ allSongs: true })}>すべて（記録曲含む）</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>演奏難易度</legend>
        <div className="level-options">
          <button className="chip" aria-pressed={!draft.level} onClick={() => patch({ level: undefined })}>すべて</button>
          {levels.map(level => <button key={level[0]} className="chip" aria-pressed={draft.level === level}
            onClick={() => patch({ level: draft.level === level ? undefined : level })}>Lv.{level.join('–')}</button>)}
        </div>
      </fieldset>
      <label>カテゴリ
        <select className="field" value={draft.category} onChange={e => patch({ category: e.target.value })}>
          <option value="">全カテゴリ</option>
          {categories.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label>スキル
        <select className="field" value={draft.skill?.key ?? ''} onChange={e => {
          const key = e.target.value;
          patch({ skill: groups.find(s => s.key === key) ?? exact.find(s => s.key === key) });
        }}>
          <option value="">全スキル</option>
          <optgroup label="スキルの種類">
            {groups.map(s => <option value={s.key} key={s.key}>{s.label}</option>)}
          </optgroup>
          {exact.length > 0 && <optgroup label="個別のスキル">
            {exact.map(s => <option value={s.key} key={s.key}>{s.label}</option>)}
          </optgroup>}
        </select>
      </label>
      <label className="row">
        <input type="checkbox" checked={draft.hideCompleted} onChange={e => patch({ hideCompleted: e.target.checked })} />
        習得済みを隠す
      </label>
      <RootChoices choices={roots} selected={draft.roots} onChange={roots => patch({ roots })} hint="いずれかに一致" />
    </div>
    <footer className="sheet-footer filter-actions">
      <button className="secondary" onClick={() => setDraft(defaultFilters)}>条件をクリア</button>
      <button className="action-pill" onClick={() => apply(draft)}>表示する（{count}曲）</button>
    </footer>
  </PracticeSheet>;
}

export function CoursesTab({ songs, actions, skills, startRoot, startSkill, allSongs, children }: LibraryProps) {
  const input = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [registered, setRegistered] = useState<number>();
  const [editing, setEditing] = useState(false);
  const [filters, setFilters] = useState<SongFilters>(() => ({
    ...defaultFilters,
    allSongs: Boolean(allSongs),
    roots: startRoot ? [rootLabel(startRoot)] : [],
    skill: startSkill ? { key: startSkill, label: skills.find(s => s.code === startSkill)?.name ?? startSkill } : undefined,
  }));
  const chips = activeFilters(filters);
  const query = search.trim();
  const searching = Boolean(query || chips.length);
  const completed = actions.state.completedSongNos;
  const matches = searching ? searchSongs(songs, query, filters, completed) : [];
  if (registered) matches.sort((a,b) => Number(b.No === registered) - Number(a.No === registered));
  const changeSearch = (value: string) => {
    setRegistered(undefined);
    setSearch(value);
  };
  const apply = (next: SongFilters) => {
    setRegistered(undefined);
    setFilters(next);
    if (editing) {
      setEditing(false);
      returnFromAppHistoryView('quest-sheet');
    }
  };
  return <>
    <div className="library-search row" role="search">
      <div className="row search">
        <Search size={18} aria-hidden />
        <input type="search" ref={input} autoFocus={allSongs} value={search}
          onChange={e => changeSearch(e.target.value)}
          aria-label="曲名・アーティスト・技術・ルーツで検索" placeholder="曲名・技術・ルーツなど" />
        {search && <button className="clear-search" aria-label="検索語をクリア" onClick={() => {
          changeSearch('');
          input.current?.focus();
        }}><X size={17} /></button>}
      </div>
      <button className="circle tool filter-toggle" aria-label="絞り込み" title="絞り込み" aria-haspopup="dialog"
        aria-expanded={editing} onClick={() => setEditing(true)}>
        <SlidersHorizontal size={17} />
        {chips.length > 0 && <span className="filter-dot" role="img" aria-label="条件を適用中" />}
      </button>
    </div>
    {chips.length > 0 && <div className="scroll-pills applied-filters" role="group" aria-label="適用中の条件">
      {chips.map(({ label, clear }) => <button key={label} className="chip" aria-label={label + 'を解除'}
        onClick={() => apply({ ...filters, ...clear })}>{label}<X size={13} /></button>)}
    </div>}
    {searching ? <div key="results" className="enter search-results">
      <p className={registered ? 'muted mb-3 text-sm' : 'sr-only'} role="status">
        {registered ? '登録曲を先頭に表示しました' : matches.length + '曲'}
      </p>
      {matches.length ? <SongList songs={matches} actions={actions} /> :
        <div className="card listcard no-matches">
          <p className="empty">該当する曲がありません</p>
          {query && <RegisterTrack key={query} query={query} added={id => {
            setSearch('');
            setFilters({ ...defaultFilters, allSongs: true });
            setRegistered(id);
          }} />}
        </div>}
    </div> : <div key="recommendations" className="enter">{children}</div>}
    {editing && <FilterSheet songs={songs} skills={skills} completed={completed} query={query} filters={filters}
      close={() => setEditing(false)} apply={apply} />}
  </>;
}
