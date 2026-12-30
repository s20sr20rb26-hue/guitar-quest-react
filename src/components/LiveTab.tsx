import { RegisterTrack } from './SongMetadata';
import { useState } from 'react';
import { Archive, ArchiveRestore, ArrowLeft, CalendarDays, ChevronDown, ChevronUp, ListMusic, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Song } from '@/types';
import type { LivePlan, QuestState } from '@/lib/quest';
import { appendSong, calendarDay, setlistKey, compactTime, planMinutes, liveCountdown, pastLive, setlist, songId, type Track } from '@/lib/challenge';
import { resolveSong } from '@/lib/growth';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import { searchItunesSongs, type ItunesTrack } from '@/lib/itunes';
import { Heading, Numbers, SongInfo } from './SongCard';
import { PracticeSheet } from './PracticeSheet';
import { SongArtwork } from './SongArtwork';
import { LiveForm, LiveList, Ring, SetlistRows } from './LiveShared';

interface LiveTabProps {
  state: QuestState;
  today: number;
  songs: Song[];
  detailId?: string;
  onDetail: (id: string) => void;
  onBack: () => void;
  onPractice: (id: string, song?: string) => void;
  onCreateLivePlan: (title: string, date: string) => void;
  onUpdateLivePlan: (id: string, patch: Partial<LivePlan>) => void;
  onArchiveLivePlan: (id: string) => void;
  onDeleteLivePlan: (id: string) => void;
  onAddExternalSong: (id: string, title: string, artist: string, url: string, artworkUrl?: string, album?: string) => void;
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
      props.onAddExternalSong(plan.id, title.trim(), artist.trim(), url.trim());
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
          props.onUpdateLivePlan(plan.id, appendSong(plan, id)); setQ('');
          setStatus('セットリストに追加しました');
        }}/>}
        {matches.map(s => {
          const added = tracks.some(t => t.id === String(s.No));
          return <button className="music w-full" key={s.No} disabled={added}
            onClick={() => props.onUpdateLivePlan(plan.id, appendSong(plan, s.No))}>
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
              onClick={() => props.onAddExternalSong(plan.id, t.trackName, t.artistName, t.trackViewUrl, t.artworkUrl100, t.collectionName)}>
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

const panels = {
  create: 'ライブを作成', edit: 'ライブを編集', setlist: 'セトリを編集',
  add: 'セットリストに追加', delete: 'ライブを削除',
};

export function LiveTab(props: LiveTabProps) {
  const { state, songs, today, onPractice, onBack } = props;
  const [panel, setPanel] = useState<keyof typeof panels | null>(null);
  const plan = state.livePlans.find(p => p.id === props.detailId);
  if (!plan) return <div className="studio live">
    <button className="secondary create-live" onClick={() => setPanel('create')}><Plus size={18} />ライブを作成</button>
    <LiveList state={state} songs={songs} today={today} select={props.onDetail} />
    {panel === 'create' && <PracticeSheet title={panels.create} close={() => setPanel(null)}>
      <LiveForm save={props.onCreateLivePlan} />
    </PracticeSheet>}
  </div>;

  const list = setlist(plan, songs, state);
  const { tracks, average, ready } = list;
  const past = pastLive(plan, today);
  const linked = state.activeLiveId === plan.id;
  const onUpdateLivePlan = (patch: Partial<LivePlan>) => props.onUpdateLivePlan(plan.id, patch);
  const dismiss = () => {
    setPanel(null);
    returnFromAppHistoryView('quest-sheet');
  };
  const move = (index: number, offset: number) => {
    const keys = tracks.map(setlistKey);
    const other = index + offset;
    [keys[other], keys[index]] = [keys[index], keys[other]];
    onUpdateLivePlan({ trackOrder: keys });
  };
  const remove = (track: Track) => {
    const { externalSongId, songNo } = track.target;
    onUpdateLivePlan({
      trackOrder: tracks.filter(t => t !== track).map(setlistKey),
      ...(externalSongId ? { externalSongs: plan.externalSongs.filter(t => t.id !== externalSongId) }
        : { songNos: plan.songNos.filter(n => n !== songNo) }),
    });
  };
  const add = <button className="action-pill" onClick={() => setPanel('add')}>
    <Plus size={18} />セトリに曲を追加
  </button>;

  return <div className="studio live">
    <div className="row live-header">
      <button className="circle tool" onClick={onBack} aria-label="ライブ一覧へ"><ArrowLeft size={18} /></button>
      <h2 className="copy">{past ? '過去のライブ' : 'ライブ詳細'}</h2>
      <button className="circle tool" aria-label="ライブを編集" onClick={() => setPanel('edit')}><Pencil size={16} /></button>
    </div>
    <div className="card live-summary">
      <div className="row">
        <div className="copy">
          <small>{plan.date ? plan.date.replace(/-/g, '/') + ' · ' : ''}{liveCountdown(plan, today)}</small>
          <strong>{plan.title}</strong>
          <small>練習 {compactTime(planMinutes(plan, state, tracks))}</small>
        </div>
        <Ring value={average} label="全体練度" />
      </div>
      <Numbers values={[
        ['曲数', tracks.length], ['仕上がり', ready + '曲'],
        ['残り日数', past || !plan.date ? '—' : calendarDay(plan.date) - today + '日', CalendarDays],
      ]} />
      {tracks.length ? <button className="action-pill" onClick={() => onPractice(plan.id)}>
        このライブで練習する
      </button> : add}
    </div>
    <Heading title="セットリスト" action={{ label: '曲を追加', icon: Plus, onClick: () => setPanel('add') }} />
    {tracks.length ? <>
      <SetlistRows list={list} selectedId={linked ? state.activeLiveSongId : null}
        select={id => onPractice(plan.id, id)} />
      <button className="secondary" onClick={() => setPanel('setlist')}><ListMusic size={17} />セトリを編集</button>
    </> : <p className="card empty">{plan.songNos.length ? '登録した曲の読み込みを待っています' : 'まだ曲がありません'}</p>}
    {plan.archivedAt ?
      <button className="secondary" onClick={() => onUpdateLivePlan({ archivedAt: undefined })}><ArchiveRestore size={17}/>ライブを復元</button> :
      !past && <button className="secondary" onClick={() => { props.onArchiveLivePlan(plan.id); onBack(); }}>
        <Archive size={17}/>過去のライブに移す
      </button>}
    <button className="secondary" onClick={() => setPanel('delete')}><Trash2 size={17}/>ライブを削除</button>
    {panel && <PracticeSheet title={panels[panel]} close={() => setPanel(null)}>
      {panel === 'edit' && <LiveForm plan={plan} save={(title, date) => { onUpdateLivePlan({ title, date }); dismiss(); }} />}
      {panel === 'setlist' && <>
        {tracks.length > 0 && <div className="card listcard">
          {tracks.map((t, i) => <div key={setlistKey(t)} className="row skill setlist-edit">
            <small>{String(i + 1).padStart(2, '0')}</small>
            <span className="copy"><strong>{t.target.songName}</strong><small>{t.target.artist}</small></span>
            <button aria-label={t.target.songName + 'を上へ'} disabled={!i} onClick={() => move(i, -1)}><ChevronUp size={17}/></button>
            <button aria-label={t.target.songName + 'を下へ'} disabled={i === tracks.length - 1} onClick={() => move(i, 1)}><ChevronDown size={17}/></button>
            <button aria-label={t.target.songName + 'をセトリから外す'} onClick={() => remove(t)}><X size={17}/></button>
          </div>)}
        </div>}
        {add}
      </>}
      {panel === 'add' && <AddTrack props={props} plan={plan} tracks={tracks} />}
      {panel === 'delete' && <>
        <p className="card live-info">「{plan.title}」を削除しますか？ 練習記録は残ります。</p>
        <button className="action-pill" onClick={() => { props.onDeleteLivePlan(plan.id); setPanel(null); onBack(); }}>削除する</button>
      </>}
    </PracticeSheet>}
  </div>;
}
