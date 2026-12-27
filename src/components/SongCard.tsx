import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronRight, CircleCheck, Plus, type LucideIcon } from 'lucide-react';
import type { Song } from '@/types';
import type { Growth } from '@/lib/growth';
import { recommendations } from '@/lib/growth';
import { canPlaySong, type QuestState } from '@/lib/quest';
import { SongArtwork } from './SongArtwork';
import coast from '@/assets/coast.svg';

export function Album({ song, hero = false }: { song: Song; hero?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(hero);
  useEffect(() => {
    if (visible || !ref.current) return;
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '100px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);
  const hue = (song.No * 137) % 360;
  const fallback =
    song.No === 13 && song.曲名 === '小さな恋のうた' ? (
      <img src={coast} alt="" />
    ) : (
      <svg
        aria-hidden="true"
        viewBox="0 0 200 200"
        style={{ background: `hsl(${hue} 36% 72%)`, color: `hsl(${hue} 40% 22%)` }}
      >
        {Array.from({ length: 18 }, (_, j) => (
          <circle
            key={j}
            cx={72 + (song.No % 55)}
            cy="100"
            r={j * 7}
            stroke="currentColor"
            fill="none"
            strokeWidth={j % 3 === 0 ? 2 : 0.7}
            opacity=".62"
          />
        ))}
        <text x="100" y="108" textAnchor="middle" fontWeight="800" fontSize="20" fill="currentColor">
          {song.アーティスト.slice(0, 8)}
        </text>
      </svg>
    );
  return (
    <div className={'album' + (hero ? ' hero' : '')} ref={ref}>
      {visible ? (
        <SongArtwork key={song.No} title={song.曲名} artist={song.アーティスト} fallback={fallback} />
      ) : (
        fallback
      )}
    </div>
  );
}

export function Segments({ level, difficulty = false }: { level: number; difficulty?: boolean }) {
  const label = (difficulty ? '難易度' : 'レベル') + level + ' / 8';
  return (
    <span className={'segments' + (difficulty ? ' difficulty' : '')} role="img" aria-label={label} title={label}>
      {Array.from({ length: 8 }, (_, j) => (
        <i key={j} className={j < level ? 'lit' : ''} />
      ))}
    </span>
  );
}

export function Numbers({ values }: { values: [string, ReactNode, LucideIcon?, boolean?][] }) {
  return (
    <div className="stats">
      {values.map(([label, value, Icon, long]) => (
        <div className="stat" key={label}>
          <div className="center">
            {Icon && <Icon size={15} />}
            {label}
          </div>
          <strong className={long ? 'long' : ''}>{value}</strong>
        </div>
      ))}
    </div>
  );
}

export function Heading({ title, link, onClick }: { title: string; link?: string; onClick?: () => void }) {
  return (
    <div className="section">
      <h2>{title}</h2>
      {link && (
        <button className="link" onClick={onClick}>
          {link}
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  );
}

export interface SongActions {
  state: QuestState;
  onQueue: (no: number) => void;
  onDetail: (song: Song) => void;
}

export function QueueButton({
  song,
  actions,
  full = false,
}: {
  song: Song;
  actions: SongActions;
  full?: boolean;
}) {
  const { state, onQueue } = actions;
  const current = state.weeklySongNo === song.No;
  const added = current || state.questQueue?.includes(song.No) || false;
  const title = current ? '挑戦中' : added ? 'クエストリストから外す' : 'クエストに追加';
  return (
    <button
      className={(full ? 'action-pill compact' : 'circle plus') + (added ? ' added' : '')}
      aria-label={song.曲名 + '：' + title}
      title={title}
      aria-pressed={added}
      disabled={current}
      onClick={() => onQueue(song.No)}
    >
      {added ? <Check size={18} /> : <Plus size={18} />}
      {full && (added ? (current ? '挑戦中' : '追加済み') : title)}
    </button>
  );
}

export function SongCard({ song, actions }: { song: Song; actions: SongActions }) {
  return (
    <div className="music">
      <button className="song" onClick={() => actions.onDetail(song)}>
        <Album song={song} />
        <div className="copy">
          <strong>
            {song.曲名}
            {actions.state.completedSongNos.includes(song.No) && (
              <CircleCheck aria-label="習得済み" size={15} className="ml-1 inline" />
            )}
          </strong>
          <small>{song.アーティスト}</small>
          <Segments level={song.Lv} difficulty />
        </div>
      </button>
      <QueueButton song={song} actions={actions} />
    </div>
  );
}

export function Tags({ song }: { song: Song }) {
  const tags = [...new Set([song.主スキル, song.習得スキル].join('・').split('・').filter(Boolean))];
  return (
    <div className="tags">
      {tags.slice(0, 2).map((tag) => (
        <span key={tag}>{tag}</span>
      ))}
    </div>
  );
}

export function SongDetail({
  song,
  state,
  growth,
  onPick,
  onChange,
  onLog,
  onComplete,
}: {
  song: Song;
  state: QuestState;
  growth: Growth | null;
  onPick: () => void;
  onChange: () => void;
  onLog: () => void;
  onComplete: () => void;
}) {
  const current = state.weeklySongNo === song.No;
  const complete = state.completedSongNos.includes(song.No);
  const score = growth
    ? recommendations(growth, state, [song], 'ステップアップ', undefined, true, true)[0]?.score
    : null;
  const xp = growth?.ratings.filter((r) => r.song_id === song.No).reduce((sum, r) => sum + r.earned_xp, 0);
  const missing = canPlaySong(song, state.skillLevels).missing;
  return (
    <>
      <div className="song">
        <Album song={song} hero />
        <div className="copy">
          <strong>{song.曲名}</strong>
          <small>{song.アーティスト}</small>
          <Tags song={song} />
        </div>
      </div>
      <Numbers
        values={[
          ['難易度', 'Lv.' + song.Lv],
          ['獲得XP', xp ?? '－'],
          ['一致度', score == null ? '－' : score + '%'],
        ]}
      />
      <button className="action-pill" onClick={current ? onLog : onPick}>
        {current ? (
          <>
            <i className="rec" />
            練習を記録する
          </>
        ) : (
          'この曲にする'
        )}
      </button>
      <button className="secondary" onClick={current ? onChange : onLog}>
        {current ? '別の曲に変更' : '練習を記録する'}
      </button>
      <button className="row mx-auto my-4 min-h-11" aria-pressed={complete} onClick={onComplete}>
        <CircleCheck size={18} fill={complete ? 'white' : 'none'} color={complete ? 'black' : 'white'} />
        {complete ? '習得済み' : '習得済みにする'}
      </button>
      <details className="pb-2 text-sm">
        <summary className="cursor-pointer py-2">楽曲情報・スキル</summary>
        {[
          ['カテゴリ', song.推奨ルート],
          ['ルーツ', song.ルーツ],
          ['適性', song.エチュード適性],
          ['定番度', song.ジャンル定番度],
          ['主スキル', song.主スキル],
          ['習得スキル', song.習得スキル],
          ['必須スキル', song.必須スキル],
          ['未習得', missing.join('・')],
          ['練習ポイント', song.練習ポイント],
          ['壁', song.壁],
          ['次候補', song.次候補],
        ].map(([k, v]) =>
          v ? (
            <div className="py-1" key={k}>
              <span className="mr-3 text-muted">{k}</span>
              {v}
            </div>
          ) : null,
        )}
        {song.一言説明}
        {song.参考動画URL && (
          <a className="link" href={song.参考動画URL} target="_blank" rel="noopener noreferrer">
            参考動画
          </a>
        )}
      </details>
    </>
  );
}
