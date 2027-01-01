import { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronRight, ChevronUp, Plus, Search } from 'lucide-react';
import type { Song } from '@/types';
import { compactTime, wholeLive } from '@/lib/challenge';
import { resolveSong, type Growth } from '@/lib/growth';
import { searchItunesSongs, type ItunesTrack } from '@/lib/itunes';
import { practiceHistory, practiceWeek } from '@/lib/practiceWeek';
import { canPlaySong, type PracticeSession, type PracticeTarget, type QuestState } from '@/lib/quest';
import { defaultFilters, searchSongs } from '@/lib/songSearch';
import { PracticeSheet } from './PracticeSheet';
import { WeekChart } from './PracticeWeek';
import { SkillAnalysisLink } from './SkillSummary';
import { SongArtwork } from './SongArtwork';
import { Album, Numbers } from './SongCard';

interface HistoryTabProps {
  onRecord: (target: PracticeTarget) => void;
  onEdit: (session: PracticeSession) => void;
  onAnalysis: () => void;
  state: QuestState;
  growth: Growth | null;
  today: number;
  songs: Song[];
}

function formatGroupDate(day: number) {
  const date = new Date(day * 86400000);
  return (date.getUTCMonth() + 1) + '月' + date.getUTCDate() + '日（' + '日月火水木金土'[date.getUTCDay()] + '）';
}

function FindPracticeSong({ songs, close, choose }: {
  songs: Song[];
  close: () => void;
  choose: HistoryTabProps['onRecord'];
}) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ItunesTrack[]>([]);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');
  const matches = searchSongs(songs, query, { ...defaultFilters, allSongs: true }, []);
  async function search() {
    if (!query.trim() || busy) return;
    setBusy(true);
    try {
      const tracks = await searchItunesSongs(query.trim());
      setItems(tracks);
      setHint(tracks.length ? '' : 'iTunesに該当する曲がありません');
    } catch {
      setItems([]);
      setHint('iTunesで検索できませんでした');
    } finally { setBusy(false); }
  }
  function record(target: PracticeTarget) {
    close();
    choose(target);
  }
  return <PracticeSheet title="練習した曲を選ぶ" close={close}>
    <form className="row mb-3" onSubmit={e => { e.preventDefault(); void search(); }}>
      <input autoFocus className="field" placeholder="曲名・アーティストで検索" aria-label="曲名またはアーティスト名"
        disabled={busy} value={query} onChange={e => { setQuery(e.target.value); setItems([]); setHint(''); }} />
      <button className="circle tool" aria-label="iTunesで検索" disabled={busy || !query.trim()}><Search size={17}/></button>
    </form>
    <div className="card listcard">
      {busy || hint ? <p className="empty">{busy ? '検索中…' : hint}</p> : null}
      {items.map(track =>
        <button key={track.trackId} className="row skill" onClick={() => record({
          songNo: 0, songName: track.trackName, artist: track.artistName,
          externalSongId: 'itunes-' + track.trackId, artworkUrl: track.artworkUrl100,
        })}>
          <span className="album"><SongArtwork title={track.trackName} artist={track.artistName} src={track.artworkUrl100}/></span>
          <span className="copy"><strong>{track.trackName}</strong><small>{track.artistName}</small></span>
          <ChevronRight size={17}/>
        </button>)}
      {matches.map(song =>
        <button key={'song-' + song.No} className="row skill" onClick={() => record({
          songNo: song.No, songName: song.曲名, artist: song.アーティスト,
        })}>
          <Album song={song} />
          <span className="copy"><strong>{song.曲名}</strong><small>{song.アーティスト}</small></span>
          <ChevronRight size={17}/>
        </button>)}
      {!items.length && !hint && !busy && query.trim() &&
        <button className="link w-full" onClick={() => void search()}>iTunesで「{query.trim()}」を検索</button>}
    </div>
  </PracticeSheet>;
}

function HistoryRow({ session, state, songs, onEdit }: Pick<HistoryTabProps, 'songs' | 'state' | 'onEdit'> & {
  session: PracticeSession;
}) {
  const whole = wholeLive(session);
  const no = session.songNo || (!whole && resolveSong(songs, session.songName, session.artist ?? ''));
  const song = songs.find(s => s.No === no);
  const external = session.externalSongId
    ? state.livePlans.flatMap(p => p.externalSongs).find(t => t.id === session.externalSongId) : undefined;
  const artwork = session.artworkUrl || external?.artworkUrl;
  const quest = state.quests.find(q => q.songNo === no);
  const origin = session.livePlanId || external ? 'ライブ' : quest?.origin ?? (song?.isEtude ? 'エチュード' : '個人練');
  const meta = [session.focus, session.rating && session.rating + '/5', origin].filter(Boolean).join(' · ');
  return (
    <button className="row skill history-entry" title="練習記録を編集" aria-haspopup="dialog" onClick={() => onEdit(session)}>
      {song && !artwork ? <Album song={song} /> : (
        <span className="album">
          {whole ? <CalendarDays size={18} /> :
            <SongArtwork title={session.songName} artist={session.artist || song?.artist || external?.artist} src={artwork} />}
        </span>
      )}
      <span className="copy">
        <strong>{session.songName}</strong>
        <small>{meta}</small>
      </span>
      <b>{compactTime(session.durationMin)}</b>
    </button>
  );
}

const previewCount = 5;

export function HistoryTab({ state, today, songs, growth, onEdit, onRecord, onAnalysis }: HistoryTabProps) {
  const [searching, setSearching] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const count = state.sessions.length;
  const { groups, totalMinutes } = practiceHistory(state.sessions, expanded ? count : previewCount);
  const week = practiceWeek(state, today);
  const etudes = songs.filter(s => s.isEtude);
  const completed = etudes.filter(song => state.completedSongNos.includes(song.No)).length;
  const playable = etudes.filter(song => canPlaySong(song, state.skillLevels).ok).length;
  const learned = Object.entries(state.skillLevels).filter(([name, level]) => level > 0 &&
    (!growth || growth.skills.some(k => k.name === name && k.category === '演奏技術'))).length;

  return (
    <>
      <section className="practice-history" aria-labelledby="history-heading">
        <div className="section">
          <h2 id="history-heading">練習履歴 <small>{count}件</small></h2>
          <button className="circle tool" aria-label="記録を追加" aria-haspopup="dialog"
            onClick={() => setSearching(true)}><Plus size={17} /></button>
        </div>
        {searching && <FindPracticeSong songs={songs} close={() => setSearching(false)} choose={onRecord} />}
        {count === 0 && <div className="card history-empty">
          <p>まだ練習記録がありません</p>
          <button className="action-pill" aria-haspopup="dialog" onClick={() => setSearching(true)}>
            <Plus size={17} />記録を追加
          </button>
        </div>}
        {groups.map(({ day, minutes, entries }, index) => (
          <div key={day} className="history-day">
            <div className="between">
              <h3>{formatGroupDate(day)}</h3>
              <small>合計 {compactTime(minutes)}</small>
            </div>
            <div className="card listcard">
              {entries.map(session =>
                <HistoryRow key={session.id} session={session} state={state} songs={songs} onEdit={onEdit} />)}
              {index === groups.length - 1 && count > previewCount &&
                <button className="link history-expand" aria-expanded={expanded} onClick={() => {
                  if (expanded) document.getElementById('history-heading')?.scrollIntoView({ block: 'center' });
                  setExpanded(!expanded);
                }}>
                  {expanded ? <>直近{previewCount}件に戻す<ChevronUp size={16} /></> :
                    <>すべて見る（全{count}件）<ChevronDown size={16} /></>}
                </button>}
            </div>
          </div>
        ))}
      </section>

      <section className="card week report" aria-labelledby="report-heading">
        <div className="between mb-4">
          <h2 id="report-heading">練習レポート</h2>
          <small>直近7日 · {week.activeDays}日</small>
        </div>
        <Numbers values={[
          ['直近7日', compactTime(week.total)], ['累計', compactTime(totalMinutes)], ['練習回数', count + '回'],
        ]} />
        <WeekChart week={week} dates />
      </section>

      <SkillAnalysisLink open={onAnalysis}>
        習得 {completed}/{etudes.length} · 演奏可 {playable} · スキル {learned}
      </SkillAnalysisLink>
    </>
  );
}
