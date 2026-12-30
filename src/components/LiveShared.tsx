import { useState } from 'react';
import { SongMetadata } from './SongMetadata';
import { CalendarDays, ExternalLink, Music } from 'lucide-react';
import { meterKeys, setlistKey, liveCountdown, planMinutes, compactTime, pastLive, setlist, type Track } from '@/lib/challenge';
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

export function LiveList({ state, songs, today, select, pastOnly = false, adding }: {
  state: QuestState; songs: Song[]; today: number; select: (id: string) => void; pastOnly?: boolean; adding?: Song;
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
          const linked = !adding && state.activeLiveId === plan.id;
          const included = adding && tracks.some(t => t.id === adding.id);
          return <button key={plan.id} className="row skill live-item" onClick={() => select(plan.id)}>
            <span className="badge"><CalendarDays size={20} /></span>
            <span className="copy">
              <strong>{linked && <i className="rec" aria-label="選択中" role="img" />}{plan.title}</strong>
              <small>{included && '追加済み · '}{plan.date ? plan.date.replace(/-/g, '/') + ' · ' : ''}{liveCountdown(plan, today)} · {tracks.length}曲</small>
              <small>練習 {compactTime(planMinutes(plan, state, tracks))}</small>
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
export function SetlistRows({ list, selectedId, select }: {
  list: ReturnType<typeof setlist>;
  selectedId?: string | null;
  select: (songId: string) => void;
}) {
  return <div className="card listcard">
    {list.tracks.map((t, i) => <button key={setlistKey(t)} className={'row skill track ' + list.tone(t)}
      aria-pressed={selectedId ? t.id === selectedId : undefined} onClick={() => select(t.id)}>
      <small>{String(i + 1).padStart(2, '0')}</small>
      <TrackArt track={t} />
      <span className="copy">
        <strong>{t.target.songName}</strong><small>{t.target.artist}</small>
      </span>
      <span className="mini-readiness"><b>{t.pct}%</b>
        {meterKeys.map((key, j) => <span key={key} aria-label={['覚え','指','聴く'][j] + ' ' + t.meters[key]}>
          {['覚え','指','聴く'][j]}<i><i style={{ width: t.meters[key] * 20 + '%' }} /></i>
        </span>)}
      </span>
    </button>)}
  </div>;
}

export function LiveForm({ plan, save }: { plan?: LivePlan; save: (title: string, date: string) => void }) {
  const [title, setTitle] = useState(plan?.title ?? '');
  const [date, setDate] = useState(plan?.date ?? '');
  return <form className="grid gap-4" onSubmit={e => { e.preventDefault(); if (title.trim()) save(title.trim(), date); }}>
    <label>ライブ名<input placeholder="ライブ名" className="field mt-1" required value={title} onChange={e => setTitle(e.target.value)} /></label>
    <label>開催日（任意）<input className="field mt-1" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
    <button className="action-pill" disabled={!title.trim()}>{plan ? '変更を保存' : 'ライブを作成'}</button>
  </form>;
}

export function LiveSongDetail({ track, state, log }: {
  track: Track; state: QuestState; log: () => void;
}) {
  return <>
    <div className="song card">
      {track.song ? <SongInfo song={track.song} hero /> : <>
        <TrackArt track={track} />
        <div className="copy"><strong>{track.target.songName}</strong><small>{track.target.artist}</small></div>
      </>}
    </div>
    {track.song && <SongMetadata song={track.song} state={state} />}
    <div className="card">
      <div className="between"><h2>練度</h2><strong>{track.pct}%</strong></div>
      <MeterControls meters={track.meters} plan={state.challengePlansBySongId[track.id]} />
    </div>
    <button className="action-pill" onClick={log}><i className="rec" />練習を記録する</button>
    {track.url && /^https?:\/\//i.test(track.url) &&
      <a className="secondary" href={track.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />曲を開く</a>}
  </>;
}
