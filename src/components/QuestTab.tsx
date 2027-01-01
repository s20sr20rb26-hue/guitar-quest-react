import { useState } from 'react';
import { Ellipsis, Guitar, Music, Radar } from 'lucide-react';
import type { Song, ExperiencedSongEntry } from '@/types';
import { SKILL_CATEGORIES } from '@/data/songs';
import { canPlaySong, recommendNextSongs, type QuestOrigin } from '@/lib/quest';
import { recommendations, type Skill } from '@/lib/growth';
import type { Page } from '@/lib/navigation';
import { PracticeWeek, type WeekProps } from './PracticeWeek';
import { Album, Heading, type SongActions } from './SongCard';
import { PracticeHero, type PracticeActions } from './PracticeHero';
import { songTrack } from '@/lib/challenge';
import { SkillRow } from './SkillSummary';

export interface QuestTabProps extends PracticeActions, WeekProps {
  songs: Song[];
  onToggleComplete: (songNo: number) => void;
  onLogSession: (song: Song) => void;
  onAddToLive: (song: Song, liveId: string) => void;
  onCreateLivePlan: (title: string, date: string, song: Song) => void;
  onSetFavoriteRoutes: (routes: string[]) => void;
  onQuest: (songNo: number, origin: QuestOrigin) => void;
  onRemoveQuest: (songNo: number) => void;
  onExperience: (entries: ExperiencedSongEntry[]) => void;
  onTab: (page: Page, launch?: { startSkill?: string; allSongs?: boolean }) => void;
}

export function Conditions({ props, pick }: { props: QuestTabProps; pick: (song: Song) => void }) {
  const { songs, state, growth } = props;
  const current = songs.find((s) => String(s.No) === state.activeQuestSongId);
  const choices = SKILL_CATEGORIES.filter((c) => c.key !== 'all');
  const [tech, setTech] = useState(
    () => choices.find((c) => c.keywords.some((k) => current?.主スキル.includes(k)))?.key,
  );
  const [genre, setGenre] = useState(current?.推奨ルート || state.favoriteRoutes[0] || '');
  const [message, setMessage] = useState('');
  function suggest() {
    const selected = choices.find((c) => c.key === tech);
    if (!selected || !genre) return;
    const list = songs.filter(
      (s) =>
        s.推奨ルート === genre &&
        selected.keywords.some((k) => [s.主スキル, s.必須スキル, s.習得スキル].some((t) => t.includes(k))),
    );
    const user = { ...state, currentGoal: genre, favoriteRoutes: [genre] };
    const options = growth
      ? recommendations(growth, user, list, 'ステップアップ', undefined, true).map((o) => o.song)
      : recommendNextSongs(list, user, list.length).sort(
          (a, b) => Number(canPlaySong(b, state.skillLevels).ok) - Number(canPlaySong(a, state.skillLevels).ok),
        );
    const next = options.find((s) => s.No !== current?.No);
    if (!next) {
      setMessage('この条件に合う別の曲がありません');
      return;
    }
    props.onSetFavoriteRoutes([genre]);
    pick(next);
  }
  return (
    <>
      <Heading title="身につけたい奏法は？" />
      <div className="chips card">
        {choices.map((c) => (
          <button
            key={c.key}
            className="chip"
            aria-pressed={tech === c.key}
            onClick={() => {
              setTech(c.key);
              setMessage('');
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      <Heading title="やりたいジャンルは？" />
      <div className="chips card">
        {[...new Set(songs.map((s) => s.推奨ルート).filter(Boolean))].map((g) => (
          <button
            className="chip"
            key={g}
            aria-pressed={genre === g}
            onClick={() => {
              setGenre(g);
              setMessage('');
            }}
          >
            {g}
          </button>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
      <button className="action-pill" disabled={!genre || !tech} onClick={suggest}>
        この条件で曲を提案
      </button>
    </>
  );
}

export function QuestTab({ props, actions, options, skill, skills, etudes }: {
  props: QuestTabProps;
  actions: SongActions;
  options: () => void;
  skill: (s: Skill) => void;
  skills: () => void;
  etudes: () => void;
}) {
  const { state, growth, songs } = props;
  const queue = state.quests.flatMap(entry => {
    const song = songs.find(s => s.No === entry.songNo);
    return song ? [{ ...entry, song }] : [];
  });
  const current = queue.find(q => q.song.id === state.activeQuestSongId);
  const song = current?.song;
  const related = song ? [
    ...new Set([song.主スキル, song.習得スキル, song.必須スキル].join('・').split('・').filter(Boolean)),
  ] : [];
  const library = () => props.onTab('etudes', { allSongs: true });
  return (
    <>
      {current && song ? <>
        <div className="between quest-top">
          <small className="quest-origin">{current.origin}</small>
          <button className="circle tool" aria-label="クエストの設定" title="クエストの設定"
            onClick={options}><Ellipsis size={20} /></button>
        </div>
        <PracticeHero actions={props} track={songTrack(song, state)} detail={() => actions.onDetail(song)} />
      </> : state.quests.length > 0 ? (
        <p className="card empty" role="status">登録した曲の読み込みを待っています</p>
      ) : <div className="card quest-empty">
        <button className="action-pill" onClick={etudes}>エチュードから曲を選ぶ</button>
        <button className="secondary" onClick={library}>曲名で探す</button>
      </div>}
      <PracticeWeek {...props} />
      {related.length > 0 && (
        <>
          <Heading title="この曲の技術" action={growth ? { label: 'スキルへ', icon: Radar, onClick: skills } : undefined} />
          <div className="card listcard">
            {related.map((name) => {
              const k = growth?.skills.find((s) => s.name === name);
              return k && growth ? (
                <SkillRow key={name} growth={growth} item={k} open={() => skill(k)} />
              ) : (
                <div key={name} className="row skill">
                  <span className="badge"><Guitar size={20} /></span>
                  <span className="copy">{name}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
      {queue.length > 0 && (
        <>
          <Heading title="クエストリスト" action={{ label: '曲名で探す', icon: Music, onClick: library }} />
          <div className="card listcard">
            {queue.map(item => <button key={item.songNo} className="row skill quest-item"
              aria-pressed={item === current}
              onClick={() => { props.onQuest(item.songNo, item.origin); window.scrollTo(0, 0); }}>
              <Album song={item.song} />
              <span className="copy">
                <strong>{item.song.曲名}</strong><small>{item.song.アーティスト}</small>
              </span>
              <small className="quest-origin">{item.origin}</small>
            </button>)}
          </div>
        </>
      )}
    </>
  );
}
