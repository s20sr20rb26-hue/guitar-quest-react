import { CalendarDays, ExternalLink, Music } from 'lucide-react';
import { songId, pastLive, setlist, type Track } from '@/lib/challenge';
import type { LivePlan, QuestState } from '@/lib/quest';
import type { Song } from '@/types';
import { Heading, SongInfo } from './SongCard';
import { SongArtwork } from './SongArtwork';
import { MeterControls } from './Challenge';

export function Ring({ value, label }: { value: number; label: string }) {
  return <div className="score" role="img" aria-label={label + ' ' + value + '%'}>
    <svg className="score-gauge" viewBox="0 0 48 48" fill="none" strokeWidth="3.5" aria-hidden="true">
      <circle cx="24" cy="24" r="21" stroke="#303036" />
      <circle cx="24" cy="24" r="21" stroke="currentColor" strokeLinecap="round" pathLength="100"
        strokeDasharray={value + ' 100'} />
    </svg>
    <strong>{value}<span>%</span></strong>
  </div>;
}

export function planMinutes(plan: LivePlan, state: QuestState, tracks: Track[]) {
  const ids = new Set(tracks.map(t => t.id));
  const externalIds = new Set(plan.externalSongs.map(s => s.id));
  return state.sessions.reduce((sum, s) => s.livePlanId === plan.id || ids.has(songId({ ...s, artist: s.artist ?? '' }) ?? '') ||
    (s.externalSongId && externalIds.has(s.externalSongId)) ? sum + s.durationMin : sum, 0);
}
export function compactTime(minutes: number) {
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
}

export function LiveList({ state, songs, today, select, pastOnly = false }: {
  state: QuestState; songs: Song[]; today: number; select: (id: string) => void; pastOnly?: boolean;
}) {
  return <>{(pastOnly ? [true] : [false, true]).map(past => {
    const plans = state.livePlans.filter(plan => pastLive(plan, today) === past)
      .sort((a, b) => (past ? -1 : 1) * (a.date || '9999').localeCompare(b.date || '9999'));
    return <section key={String(past)}>
      <Heading title={past ? '過去のライブ' : '開催前のライブ'} />
      <div className="card listcard">
        {!plans.length && <p className="empty">{past ? '過去のライブはありません' : '開催前のライブはありません'}</p>}
        {plans.map(plan => {
          const { average, tracks } = setlist(plan, songs, state);
          const linked = state.mode === 'live' && state.activeLiveId === plan.id;
          return <button key={plan.id} className="row skill live-item" onClick={() => select(plan.id)}>
            <span className="badge"><CalendarDays size={20} /></span>
            <span className="copy">
              <strong>{linked && <i className="rec" aria-label="連携中" role="img" />}{plan.title}</strong>
              <small>{plan.date?.replace(/-/g, '/') || '日付未定'} · {tracks.length}曲 · {compactTime(planMinutes(plan, state, tracks))}</small>
            </span>
            <Ring label="全体練度" value={average} />
          </button>;
        })}
      </div>
    </section>;
  })}</>;
}

export function TrackArt({ track }: { track: Track }) {
  const { songName, artist, artworkUrl } = track.target;
  return <div className="album"><SongArtwork title={songName} artist={artist} src={artworkUrl} fallback={<Music size={20} />} /></div>;
}
export function LiveSongDetail({ track, state, pick, change, log, remove, linked }: {
  track: Track; state: QuestState; pick: () => void; change: () => void; log: () => void;
  remove?: () => void; linked: boolean;
}) {
  const current = state.activeSongId === track.id;
  return <>
    <div className="song card">
      {track.song ? <SongInfo song={track.song} hero /> : <>
        <TrackArt track={track} />
        <div className="copy"><strong>{track.target.songName}</strong><small>{track.target.artist}</small></div>
      </>}
    </div>
    <div className="card">
      <div className="between"><h2>練度</h2><strong>{track.pct}%</strong></div>
      <MeterControls meters={track.meters} plan={state.challengePlansBySongId[track.id]} />
    </div>
    <button className="action-pill" onClick={current ? log : pick}>
      {current ? <><i className="rec" />練習を記録する</> : 'この曲をクエストにする'}
    </button>
    {current && <button className="secondary" onClick={change}>別の曲に変更</button>}
    {(!current || !linked) && <button className="secondary" onClick={current ? pick : log}>
      {current ? 'このライブに連携する' : '練習を記録する'}
    </button>}
    {track.url && /^https?:\/\//i.test(track.url) &&
      <a className="secondary" href={track.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />曲を開く</a>}
    {remove && <button className="secondary" onClick={remove}>セットリストから外す</button>}
  </>;
}
