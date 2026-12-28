import { useState } from 'react';
import {
  Award,
  BadgeCheck,
  ChevronDown,
  ChevronRight,
  Music2,
  Target,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { Song } from '@/types';
import type { Growth } from '@/lib/growth';
import type { QuestState } from '@/lib/quest';
import { SongInfo } from './SongCard';
import { canPlaySong } from '@/lib/quest';
interface StatsBarProps {
  growth:Growth|null;
  songs: Song[];
  state: QuestState;
  onAnalysis: () => void;
}

type SongListKey = 'completed' | 'playable';

export function StatsBar({ songs, state, onAnalysis, growth }: StatsBarProps) {
  const [openList, setOpenList] = useState<SongListKey | null>(null);
  const completedNos = new Set(state.completedSongNos);
  const completedSongs = songs.filter((song) => completedNos.has(song.No));
  const playableSongs = songs.filter((song) => canPlaySong(song, state.skillLevels).ok);
  const learnedSkills = Object.entries(state.skillLevels)
    .filter(([skill, level]) => level > 0 && (!growth||growth.skills.some(k=>k.name===skill&&k.category==='演奏技術')));
  const total = songs.length;
  const totalMin = state.sessions.reduce((sum, session) => sum + session.durationMin, 0);
  const totalSessions = state.sessions.length;

  const stats = [
    {
      key: 'completed' as const,
      icon: Award,
      label: '習得曲',
      value: String(completedSongs.length),
      sub: '/ ' + total,
      color: 'text-primary',
    },
    {
      key: 'playable' as const,
      icon: Zap,
      label: '演奏可能',
      value: String(playableSongs.length),
      sub: '曲',
      color: 'text-primary',
    },
    {
      icon: Target,
      label: '練習回数',
      value: String(totalSessions),
      sub: '回',
      color: 'text-primary',
    },
    {
      icon: TrendingUp,
      label: '練習時間',
      value: Math.floor(totalMin / 60) + 'h',
      sub: totalMin % 60 + 'm',
      color: 'text-primary',
    },
  ];

  const listSongs = openList === 'completed' ? completedSongs : playableSongs;
  const listTitle = openList === 'completed' ? '習得曲' : '演奏可能曲';
  const listColor = openList === 'completed' ? 'text-primary' : 'text-primary';

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {stats.map((stat) => {
          const listKey: SongListKey | null = 'key' in stat && stat.key ? stat.key : null;
          const selected = listKey !== null && openList === listKey;
          const content = (
            <>
              <div className="mb-1 flex items-center gap-1.5">
                <stat.icon className={'h-4 w-4 ' + stat.color} />
                <span className="text-[11px] font-medium text-muted">{stat.label}</span>
                {listKey && (
                  <ChevronDown
                    className={
                      'ml-auto h-3.5 w-3.5 text-muted transition-transform ' +
                      (selected ? 'rotate-180' : '')
                    }
                  />
                )}
              </div>
              <div className="flex items-baseline gap-1">
                <span className={'text-xl font-bold sm:text-2xl ' + stat.color}>{stat.value}</span>
                <span className="text-xs text-muted">{stat.sub}</span>
              </div>
            </>
          );

          if (listKey) {
            return (
              <button
                key={stat.label}
                type="button"
                onClick={() => setOpenList(selected ? null : listKey)}
                className="card record-stat text-left"
                aria-expanded={selected}
                aria-controls="record-song-list"
              >
                {content}
              </button>
            );
          }

          return (
            <div key={stat.label} className="card record-stat">
              {content}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onAnalysis}
        className="card row w-full mt-3 text-left"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-primary">
          <BadgeCheck className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-black text-primary">身についたスキル</span>
          <span className="mt-0.5 block text-sm text-secondary">技術と関連曲を確認</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-lg font-black text-primary">{learnedSkills.length}</span>
          <span className="block text-[11px] font-bold text-muted">スキル</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
      </button>

      {openList && (
        <section id="record-song-list" className="mt-3">
          <div className="section">
            <div className="min-w-0">
              <h3 className={'text-base font-black ' + listColor}>{listTitle}</h3>
              <p className="mt-0.5 text-xs text-muted">{listSongs.length}曲</p>
            </div>
            <button
              type="button"
              onClick={() => setOpenList(null)}
              className="circle tool"
              aria-label="一覧を閉じる"
              title="一覧を閉じる"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {listSongs.length === 0 ? (
            <div className="card empty">
              <Music2 className="mx-auto h-7 w-7 text-muted" />
              <p className="mt-3 text-sm font-bold text-muted">
                {openList === 'completed' ? '習得済みの曲はまだありません' : '演奏可能な曲はまだありません'}
              </p>
            </div>
          ) : (
            <div className="card listcard max-h-[min(55vh,30rem)] overflow-y-auto overscroll-contain">
              {listSongs.map(song => <div key={song.No} className="music">
                <div className="song"><SongInfo song={song}/></div>
              </div>)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
