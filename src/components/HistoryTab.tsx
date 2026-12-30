import { PracticeSheet } from './PracticeSheet';
import { searchItunesSongs, type ItunesTrack } from '@/lib/itunes';
import { Numbers } from './SongCard';
import { compactTime as formatDuration, songId, wholeLive } from '@/lib/challenge';
import { BarChart3, CalendarDays, Clock3, Guitar, MessageSquare, Star, Trash2, Pencil, Lock, Plus, Search, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { SongArtwork } from '@/components/SongArtwork';
import type { Song } from '@/types';
import { practiceWeek } from '@/lib/practiceWeek';
import { resolveSong } from '@/lib/growth';
import type { PracticeSession, PracticeTarget, QuestState } from '@/lib/quest';

interface HistoryTabProps {
  onRecord: (target: PracticeTarget) => void;
  onEdit:(session:PracticeSession)=>void;
  names:Record<string,string>;
  state: QuestState;
  today: number;
  songs: Song[];
  onOpenSong: (no: number) => void;
  onOpenLive: (id: string, song?: string) => void;
  onDeleteSession: (id: string) => void;
}

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatGroupDate(key: string, todayKey: string): string {
  if (key === todayKey) return '今日';
  const date = new Date(`${key}T00:00:00`);
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  return `${date.getMonth() + 1}月${date.getDate()}日（${weekdays[date.getDay()]}）`;
}

function FindPracticeSong({ close, choose }: { close: () => void; choose: HistoryTabProps['onRecord'] }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ItunesTrack[]>([]);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('エチュードにない曲も記録できます');
  async function search() {
    if (!query.trim() || busy) return;
    setBusy(true);
    try {
      const tracks = await searchItunesSongs(query.trim());
      setItems(tracks);
      setHint('該当なし');
    } catch {
      setItems([]);
      setHint('曲を検索できませんでした');
    } finally { setBusy(false); }
  }
  return <PracticeSheet title="練習した曲を選ぶ" close={close}>
    <form className="row mb-3" onSubmit={e => { e.preventDefault(); void search(); }}>
      <input autoFocus className="field" placeholder="曲名・アーティストで検索" aria-label="曲名またはアーティスト名"
        value={query} onChange={e => setQuery(e.target.value)}/>
      <button className="circle tool" aria-label="iTunesで検索" disabled={busy || !query.trim()}><Search size={17}/></button>
    </form>
    <div className="card listcard">
      {busy || !items.length ? <p className="empty">{busy ? '検索中…' : hint}</p> : items.map(track =>
        <button key={track.trackId} className="row skill" onClick={() => {
          close();
          choose({ songNo: 0, songName: track.trackName, artist: track.artistName,
            externalSongId: 'itunes-' + track.trackId, artworkUrl: track.artworkUrl100 });
        }}>
          <span className="album"><SongArtwork title={track.trackName} artist={track.artistName} src={track.artworkUrl100}/></span>
          <span className="copy"><strong>{track.trackName}</strong><small>{track.artistName}</small></span>
          <ChevronRight size={17}/>
        </button>)}
    </div>
  </PracticeSheet>;
}

export function HistoryTab({ state, today, songs, onOpenSong, onOpenLive, onDeleteSession, onEdit, onRecord, names }: HistoryTabProps) {
  const [searching, setSearching] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PracticeSession | null>(null);
  const sessions = [...state.sessions].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const externalSongsById = new Map(
    state.livePlans.flatMap((plan) => plan.externalSongs).map((song) => [song.id, song])
  );
  const now = new Date();
  const todayKey = dateKey(now);

  const { days, minutes, total: weekMinutes, activeDays } = practiceWeek(state, today);
  const weeklyDays = days.map((value, i) => {
    const date = new Date(value * 86400000);
    return { key: value, day: date.getUTCDate(), weekday: '日月火水木金土'[date.getUTCDay()],
      minutes: minutes[i], isToday: value === today };
  });

  const todayMinutes = weeklyDays[weeklyDays.length - 1]?.minutes ?? 0;
  const monthMinutes = sessions
    .filter((session) => {
      const date = new Date(session.date);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    })
    .reduce((sum, session) => sum + session.durationMin, 0);
  const totalMinutes = sessions.reduce((sum, session) => sum + session.durationMin, 0);
  const maxDayMinutes = Math.max(30, ...weeklyDays.map((day) => day.minutes));

  const groupedSessions = sessions.reduce<Record<string, PracticeSession[]>>((groups, session) => {
    const key = dateKey(new Date(session.date));
    if (!groups[key]) groups[key] = [];
    groups[key].push(session);
    return groups;
  }, {});

  return (
    <div className="min-w-0 space-y-7">
      <section className="card report">
        <div className="between mb-4">
          <h2>練習レポート</h2>
          <small className="row"><BarChart3 size={15} />直近7日 · {activeDays}日 · {formatDuration(weekMinutes)}</small>
        </div>
        <Numbers values={[
          ['今日', formatDuration(todayMinutes)], ['今月', formatDuration(monthMinutes)], ['累計', formatDuration(totalMinutes)],
        ]} />
        <div className="mt-5 grid h-36 grid-cols-7 gap-2 sm:gap-4" aria-label="直近7日間の練習時間">
          {weeklyDays.map((day) => {
            const height = day.minutes === 0 ? 4 : Math.max(10, Math.round((day.minutes / maxDayMinutes) * 100));
            return (
              <div key={day.key} className="grid min-w-0 grid-rows-[1fr_auto_auto] items-end justify-items-center gap-1">
                <div className="flex h-full w-full items-end justify-center">
                  <div
                    className={`w-full max-w-8 rounded-t-sm ${day.isToday ? 'bg-[var(--action)]' : 'bg-zinc-200'}`}
                    style={{ height: `${height}%` }}
                    title={`${day.weekday}${day.day}日 ${day.minutes}分`}
                  />
                </div>
                <span className={`text-xs font-bold ${day.isToday ? 'text-primary' : 'text-muted'}`}>{day.weekday}</span>
                <span className="text-xs text-muted">{day.day}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="section">
          <h2>練習履歴 <small>{sessions.length}件</small></h2>
          <button className="circle tool" aria-label="曲を検索して記録" title="曲を検索して記録" onClick={() => setSearching(true)}><Plus size={17}/></button>
        </div>
        {searching && <FindPracticeSong close={() => setSearching(false)} choose={onRecord}/>}

        {sessions.length === 0 ? (
          <div className="card text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-zinc-900 text-primary">
              <Guitar className="h-7 w-7" />
            </div>
            <p className="mt-4 text-base font-bold text-zinc-300">まだ練習記録がありません</p>
            <p className="mt-1 text-sm text-muted">右上の「＋」から曲を検索して記録できます</p>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(groupedSessions).map(([key, daySessions]) => {
              const dayTotal = daySessions.reduce((sum, session) => sum + session.durationMin, 0);
              return (
                <div key={key}>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <h3 className="text-sm font-black text-zinc-300">{formatGroupDate(key, todayKey)}</h3>
                    <span className="text-xs font-bold text-muted">合計 {formatDuration(dayTotal)}</span>
                  </div>
                  <div className="space-y-2">
                    {daySessions.map((session) => {
                      const time = new Date(session.date);
                      const timeLabel = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
                      const no = session.songNo || (!wholeLive(session) && resolveSong(songs, session.songName, session.artist ?? ''));
                      const databaseSong = songs.find(song => song.No === no);
                      const live = state.livePlans.find(p => p.id === session.livePlanId ||
                        (!session.livePlanId && p.externalSongs.some(t => t.id === session.externalSongId)));
                      const externalSong = session.externalSongId ? externalSongsById.get(session.externalSongId) : undefined;
                      const isLivePractice = wholeLive(session);
                      const artist = isLivePractice ? 'ライブ全体' : session.artist || databaseSong?.アーティスト || externalSong?.artist || '';
                      const open = live
                        ? () => onOpenLive(live.id, no ? String(no) : songId({ ...session, artist }) ?? undefined)
                        : databaseSong ? () => onOpenSong(databaseSong.No) : undefined;
                      return (
                        <article key={session.id} className="card">
                          <div className="flex items-start gap-3">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-raised text-primary">
                              {isLivePractice ? (
                                <CalendarDays className="h-5 w-5" />
                              ) : (
                                <SongArtwork
                                  title={session.songName}
                                  artist={artist}
                                  src={session.artworkUrl || externalSong?.artworkUrl}
                                  fallback={<Guitar className="h-5 w-5" />}
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  {open ? <button className="history-destination" onClick={open}
                                    aria-label={session.songName + (live ? 'をライブで開く' : 'をクエストで開く')}>
                                    {session.songName}<ChevronRight size={14}/>
                                  </button> : <p className="break-words text-base font-black text-white">{session.songName}</p>}
                                  <p className="mt-0.5 text-xs text-muted">{timeLabel}</p>
                                </div>
                                <p className="shrink-0 text-xl font-black text-primary">{formatDuration(session.durationMin)}</p>
                              </div>

                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                {session.focus && (
                                  <span className="rounded-full bg-raised px-2.5 py-1 text-xs font-bold text-secondary">{session.focus}</span>
                                )}
                                <span className="flex items-center gap-1 text-xs text-secondary">
                                  <Star className="h-3.5 w-3.5 fill-current" />
                                  {session.rating}/5
                                </span>
                                <span className="flex items-center gap-1 text-xs text-muted">
                                  <Clock3 className="h-3.5 w-3.5" />
                                  {session.livePlanId || live ? 'ライブ練習' : '練習記録'}
                                </span>
                              </div>

                              {session.meters && <div className="saved-meters">
                                <span>覚え {session.meters.remember}/5</span><span>指 {session.meters.fingers}/5</span><span>聴く {session.meters.listen}/5</span>
                              </div>}
                              <div className="mt-2 flex flex-wrap items-center gap-1 text-sm text-secondary">
                                <small className="private-label"><Lock size={12}/>非公開</small>
                                {[session.section,session.part,...(session.codes??[]).map(c=>names[c])].filter(Boolean).join(' / ')}
                                <button aria-label={session.songName+'の記録を編集'} title="記録を編集" className="app-action" onClick={()=>onEdit(session)}><Pencil size={17}/></button>
                              </div>
                              {session.memo && (
                                <div className="mt-3 flex items-start gap-2 border-t border-zinc-900 pt-3">
                                  <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                                  <p className="saved-memo text-sm text-secondary">{session.memo}</p>
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(session)}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-raised hover:text-white"
                              title="削除"
                              aria-label={`${session.songName}の記録を削除`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
          role="presentation"
          onClick={() => setDeleteTarget(null)}
        >
          <section
            className="card w-full max-w-md"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-practice-title"
            aria-describedby="delete-practice-description"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="delete-practice-title" className="text-xl font-black text-white">記録を削除しますか？</h3>
            <p id="delete-practice-description" className="mt-2 text-sm leading-relaxed text-zinc-400">
              「{deleteTarget.songName}」の練習記録を削除します。この操作は取り消せません。
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="secondary compact"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteSession(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="action-pill"
              >
                削除する
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
