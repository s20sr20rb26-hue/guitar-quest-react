import { RegisterTrack } from './SongMetadata';
import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, ArrowLeft, CalendarDays, Clock3, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { Song } from '@/types';
import type { LivePlan, PracticeTarget, QuestState } from '@/lib/quest';
import { calendarDay, compactTime, planMinutes, liveCountdown, meterKeys, pastLive, setlist, songId, type Track } from '@/lib/challenge';
import { resolveSong } from '@/lib/growth';
import { getAppHistoryState, pushAppHistoryView, replaceAppHistoryView, returnFromAppHistoryView } from '@/lib/appHistory';
import { searchItunesSongs, type ItunesTrack } from '@/lib/itunes';
import { Heading, Numbers, SongInfo } from './SongCard';
import { PracticeSheet } from './PracticeSheet';
import { SongArtwork } from './SongArtwork';
import { LiveList, LiveSongDetail, Ring, TrackArt } from './LiveShared';

interface LiveTabProps {
  songs: Song[];
  state: QuestState;
  today: number;
  initial?: string;
  onLink: (id: string, song?: string) => void;
  onLogTrack: (target: PracticeTarget) => void;
  onSelectLivePlan: (id: string) => void;
  onCreateLivePlan: (title: string, date: string) => string;
  onUpdateLivePlan: (patch: Partial<LivePlan>) => void;
  onArchiveLivePlan: (id: string) => void;
  onRestoreLivePlan: (id: string) => void;
  onDeleteLivePlan: (id: string) => void;
  onRemoveLiveSong: (songNo: number) => void;
  onAddExternalSong: (title: string, artist: string, url: string, artworkUrl?: string, album?: string) => void;
  onRemoveExternalSong: (id: string) => void;
  onLogLiveSession: (plan: LivePlan) => void;
  onDetailViewChange: (open: boolean) => void;
}

function AddTrack({ props, plan, tracks }: { props: LiveTabProps; plan: LivePlan; tracks: Track[] }) {
  const [source, setSource] = useState('曲ライブラリ');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<ItunesTrack[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [url, setUrl] = useState('');
  const normalized = (s: string) => s.normalize('NFKC').toLowerCase().trim();
  const matches = props.songs.filter(s => normalized(s.曲名 + ' ' + s.アーティスト).includes(normalized(q)));
  const contains = (name: string, by: string) => {
    const id = songId({ songNo: resolveSong(props.songs, name, by), songName: name, artist: by });
    return tracks.some(t => t.id === id);
  };
  async function search() {
    if (!q.trim() || busy) return;
    setStatus(''); setBusy(true); setResults([]);
    try {
      const found = await searchItunesSongs(q.trim());
      setResults(found);
      if (!found.length) setStatus('該当なし');
    } catch { setStatus('曲を検索できませんでした'); }
    finally { setBusy(false); }
  }
  return <>
    <div className="scroll-pills mb-3">
      {['曲ライブラリ', 'iTunes', 'URL'].map(s => <button key={s} className="chip" aria-pressed={source === s}
        onClick={() => { setSource(s); setStatus(''); }}>{s}</button>)}
    </div>
    {source === 'URL' ? <form className="grid gap-3" onSubmit={e => {
      e.preventDefault();
      if (!title.trim() || !/^https?:\/\//i.test(url.trim()) || contains(title, artist)) return;
      props.onAddExternalSong(title.trim(), artist.trim(), url.trim());
      setArtist(''); setTitle(''); setUrl(''); setStatus('セットリストに追加しました');
    }}>
      <input className="field" placeholder="曲名" value={title} required onChange={e => setTitle(e.target.value)} />
      <input className="field" placeholder="アーティスト" value={artist} onChange={e => setArtist(e.target.value)} />
      <input className="field" type="url" required pattern="https?://.+" placeholder="Spotify / YouTube Music / Apple Music URL"
        value={url} onChange={e => setUrl(e.target.value)} />
      <button className="action-pill" disabled={contains(title, artist)}>{contains(title, artist) ? '追加済み' : '曲を追加'}</button>
    </form> : <>
      <form className="row search" onSubmit={e => { e.preventDefault(); if (source === 'iTunes') void search(); }}>
        <Search size={19} />
        <input className="copy" aria-label="曲を検索" placeholder="曲名・アーティスト" value={q} onChange={e => setQ(e.target.value)} />
        {source === 'iTunes' && <button disabled={!q.trim() || busy}>{busy ? '検索中' : '検索'}</button>}
      </form>
      {source === '曲ライブラリ' ? <div className="card listcard">
        {!matches.length && q.trim() && <RegisterTrack query={q} key={q} added={id=>{
          props.onUpdateLivePlan({songNos:[...new Set([...plan.songNos,id])]}); setQ('');
          setStatus('セットリストに追加しました');
        }}/>}
        {matches.map(s => {
          const added = tracks.some(t => t.id === String(s.No));
          return <button className="music w-full" key={s.No} disabled={added}
            onClick={() => props.onUpdateLivePlan({ songNos: [...plan.songNos, s.No] })}>
            <span className="song"><SongInfo song={s} /></span>
            {added ? <small>追加済み</small> : <Plus size={18} />}
          </button>;
        })}
      </div> : results.length > 0 && <div className="card listcard">
        {results.map(t => {
          const added = contains(t.trackName, t.artistName);
          return <div className="row skill" key={t.trackId}>
            <div className="album"><SongArtwork title={t.trackName} artist={t.artistName} src={t.artworkUrl100} /></div>
            <a className="copy" href={t.trackViewUrl} target="_blank" rel="noopener noreferrer">
              <strong>{t.trackName}</strong><small>{t.artistName} · {t.collectionName}</small>
            </a>
            <button disabled={added} aria-label={t.trackName + 'を追加'}
              onClick={() => props.onAddExternalSong(t.trackName, t.artistName, t.trackViewUrl, t.artworkUrl100, t.collectionName)}>
              {added ? <small>追加済み</small> : <Plus size={18} />}
            </button>
          </div>;
        })}
      </div>}
    </>}
    {source!=='曲ライブラリ' && <p className="muted text-xs mt-2">曲名とアーティスト名がある曲は共有ライブラリで分析します。</p>}
    {status && <p role="status" className="muted mt-2">{status}</p>}
  </>;
}

function LiveForm({ plan, save }: { plan?: LivePlan; save: (title: string, date: string) => void }) {
  const [title, setTitle] = useState(plan?.title ?? '');
  const [date, setDate] = useState(plan?.date ?? '');
  return <form className="grid gap-4" onSubmit={e => { e.preventDefault(); if (title.trim()) save(title.trim(), date); }}>
    <label>ライブ名<input placeholder="ライブ名" className="field mt-1" required value={title} onChange={e => setTitle(e.target.value)} /></label>
    <label>開催日（任意）<input className="field mt-1" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
    <button className="action-pill" disabled={!title.trim()}>{plan ? '変更を保存' : 'ライブを作成'}</button>
  </form>;
}

export function LiveTab(props: LiveTabProps) {
  const { state, today, songs, initial, onDetailViewChange, onSelectLivePlan } = props;
  const [id, setId] = useState(initial === 'create' ? undefined : initial);
  const [panel, setPanel] = useState<'create' | 'edit' | 'add' | 'song' | 'delete' | null>(initial === 'create' ? 'create' : null);
  const [index, setIndex] = useState(0);
  const plan = state.livePlans.find(p => p.id === id);
  const detail = Boolean(plan);
  useEffect(() => {
    onDetailViewChange(detail);
    return () => onDetailViewChange(false);
  }, [detail, onDetailViewChange]);
  useEffect(() => {
    // The song sheet becomes the detail view. Avoid racing history.back() against the new view.
    const view = getAppHistoryState().guitarQuestView;
    if (initial && initial !== 'create' && view !== 'live-detail') {
      const navigate = view === 'quest-sheet' ? replaceAppHistoryView : pushAppHistoryView;
      navigate('live-detail', { livePlanId: initial });
    }
    const back = () => {
      const h = getAppHistoryState();
      if (h.guitarQuestView === 'live-detail' && typeof h.livePlanId === 'string') {
        setId(h.livePlanId); onSelectLivePlan(h.livePlanId);
      } else if (h.guitarQuestView !== 'quest-sheet' && h.guitarQuestView !== 'practice-log') setId(undefined);
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [onSelectLivePlan, initial]);
  function open(livePlanId: string) {
    onSelectLivePlan(livePlanId);
    pushAppHistoryView('live-detail', { livePlanId });
    setId(livePlanId);
    window.scrollTo(0, 0);
  }
  function close() {
    setId(undefined);
    returnFromAppHistoryView('live-detail');
  }
  function dismiss() {
    setPanel(null);
    returnFromAppHistoryView('quest-sheet');
  }
  if (!plan) return <div className="studio live">
    <button className="secondary create-live" onClick={() => setPanel('create')}><Plus size={18} />プレイリスト作成</button>
    <LiveList state={state} songs={songs} today={today} select={open} />
    {panel === 'create' && <PracticeSheet title="ライブを作成" close={() => setPanel(null)}>
      <LiveForm save={(title, date) => {
        const livePlanId = props.onCreateLivePlan(title, date);
        setPanel(null);
        replaceAppHistoryView('live-detail', { livePlanId });
        setId(livePlanId);
        window.scrollTo(0, 0);
      }} />
    </PracticeSheet>}
  </div>;

  const { tracks, average, ready, tone } = setlist(plan, songs, state);
  const past = pastLive(plan, today);
  const linked = state.mode === 'live' && state.activeLiveId === plan.id;
  const selected = tracks[index];
  function link(song?: string) {
    setPanel(null);
    if (getAppHistoryState().guitarQuestView === 'quest-sheet') window.history.go(-2);
    else returnFromAppHistoryView('live-detail');
    if (plan) props.onLink(plan.id, song);
  }
  return <div className="studio live">
    <header className="row live-header">
      <button className="circle tool" onClick={close} aria-label="ライブ一覧へ"><ArrowLeft size={18} /></button>
      <h2 className="copy">{past ? '過去のライブ' : 'ライブ詳細'}</h2>
      {!plan.archivedAt && <button className="circle tool" aria-label="ライブを編集" onClick={() => setPanel('edit')}><Pencil size={16} /></button>}
    </header>
    <div className="card live-summary">
      <div className="row">
        <div className="copy">
          <small>{plan.date || '日付未定'}{!past && plan.date && ' · ' + liveCountdown(plan, today)}</small>
          <strong>{plan.title}</strong>
          <small>練習 {compactTime(planMinutes(plan, state, tracks))}</small>
        </div>
        <Ring value={average} label="全体練度" />
      </div>
      <Numbers values={[
        ['曲数', tracks.length], ['仕上がり', ready + '曲'],
        ['残り日数', past || !plan.date ? '—' : calendarDay(plan.date) - today + '日', CalendarDays],
      ]} />
      <button className="action-pill" onClick={() => link(linked ? state.activeSongId ?? undefined : undefined)}>
        {linked ? 'クエストを開く' : 'クエストに連携する'}
      </button>
    </div>
    <Heading title="セットリスト" action={!plan.archivedAt ? { label: '曲を追加', icon: Plus, onClick: () => setPanel('add') } : undefined} />
    <div className="card listcard">
      {!tracks.length && <p className="empty">まだ曲がありません</p>}
      {tracks.map((t, i) => <button key={i} className={'row skill track ' + tone(t)}
        onClick={() => { setIndex(i); setPanel('song'); }}>
        <small>{String(i + 1).padStart(2, '0')}</small>
        <TrackArt track={t} />
        <span className="copy">
          <strong className="truncate">{t.target.songName}</strong><small className="truncate">{t.target.artist}</small>
        </span>
        <span className="mini-readiness"><b>{t.pct}%</b>
          {meterKeys.map((key, j) => <span key={key} aria-label={['覚え', '指', '聴く'][j] + ' ' + t.meters[key]}>
            {['覚え', '指', '聴く'][j]}<i><i style={{ width: t.meters[key] * 20 + '%' }} /></i>
          </span>)}
        </span>
      </button>)}
    </div>
    {plan.archivedAt ? <>
      <button className="secondary" onClick={() => props.onRestoreLivePlan(plan.id)}><ArchiveRestore size={17} />ライブを復元</button>
      <button className="secondary" onClick={() => setPanel('delete')}><Trash2 size={17} />ライブを削除</button>
    </> : <>
      <button className="secondary" onClick={() => props.onLogLiveSession(plan)}><Clock3 size={17} />ライブ全体の練習を記録</button>
      <button className="secondary" onClick={() => { props.onArchiveLivePlan(plan.id); close(); }}>
        <Archive size={17} />過去のライブに移す
      </button>
    </>}
    {panel && <PracticeSheet title={{ add: 'セットリストに追加', song: '楽曲詳細', edit: 'ライブを編集', delete: 'ライブを削除', create: 'ライブを作成' }[panel]}
      close={() => setPanel(null)}>
      {panel === 'edit' && <LiveForm plan={plan} save={(title, date) => { props.onUpdateLivePlan({ title, date }); dismiss(); }} />}
      {panel === 'add' && <AddTrack props={props} plan={plan} tracks={tracks} />}
      {panel === 'delete' && <>
        <p className="card">「{plan.title}」を削除しますか？ 練習記録は残ります。</p>
        <button className="action-pill" onClick={() => { props.onDeleteLivePlan(plan.id); setPanel(null); setId(undefined); window.history.go(-2); }}>削除する</button>
      </>}
      {panel === 'song' && selected && <LiveSongDetail track={selected} state={state} linked={linked}
        pick={() => link(selected.id)} change={dismiss}
        log={() => { setPanel(null); props.onLogTrack(selected.target); }}
        remove={plan.archivedAt ? undefined : () => {
          const target = selected.target;
          if (target.externalSongId) props.onRemoveExternalSong(target.externalSongId);
          else props.onRemoveLiveSong(target.songNo);
          dismiss();
        }} />}
    </PracticeSheet>}
  </div>;
}
