import { RegisterTrack } from './SongMetadata';
import { useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, ChevronDown, ChevronUp, Clock3, Ellipsis, ListMusic, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Song } from '@/types';
import type { LivePlan } from '@/lib/quest';
import { appendSong, setlistKey, compactTime, planMinutes, liveCountdown, meterKeys, pastLive, setlist, songId, upcomingLive, type Track } from '@/lib/challenge';
import { resolveSong } from '@/lib/growth';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import { searchItunesSongs, type ItunesTrack } from '@/lib/itunes';
import { Heading, SongInfo } from './SongCard';
import { PracticeSheet } from './PracticeSheet';
import { SongArtwork } from './SongArtwork';
import { LiveForm, LiveList, LiveSongDetail, Ring, TrackArt } from './LiveShared';
import { PracticeHero, type PracticeActions } from './PracticeHero';

interface LiveTabProps extends PracticeActions {
  songs: Song[];
  onSelect: (id: string, song?: string) => void;
  onCreateLivePlan: (title: string, date: string) => void;
  onUpdateLivePlan: (patch: Partial<LivePlan>) => void;
  onArchiveLivePlan: (id: string) => void;
  onRestoreLivePlan: (id: string) => void;
  onDeleteLivePlan: (id: string) => void;
  onAddExternalSong: (title: string, artist: string, url: string, artworkUrl?: string, album?: string) => void;
  onLogLiveSession: (plan: LivePlan) => void;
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
          props.onUpdateLivePlan(appendSong(plan, id)); setQ('');
          setStatus('セットリストに追加しました');
        }}/>}
        {matches.map(s => {
          const added = tracks.some(t => t.id === String(s.No));
          return <button className="music w-full" key={s.No} disabled={added}
            onClick={() => props.onUpdateLivePlan(appendSong(plan, s.No))}>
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

const panels = {
  choose: 'ライブを選ぶ', past: '過去のライブから選ぶ', create: 'ライブを作成',
  menu: 'ライブの設定', edit: 'ライブを編集', setlist: 'セトリを編集',
  add: 'セットリストに追加', song: '楽曲詳細', delete: 'ライブを削除',
};

export function LiveTab(props: LiveTabProps) {
  const { state, songs, today, onSelect, onUpdateLivePlan } = props;
  const [panel, setPanel] = useState<keyof typeof panels | null>(null);
  const navigation = useRef<HTMLDivElement>(null);
  const plan = state.livePlans.find(p => p.id === state.activeLiveId) ?? upcomingLive(state.livePlans, today);
  const list = plan && setlist(plan, songs, state);
  const tracks = list?.tracks ?? [];
  const selected = tracks.find(t => t.id === state.activeLiveSongId) ?? list?.ranked[0];
  const past = plan && pastLive(plan, today);
  const hasPast = state.livePlans.some(p => pastLive(p, today));
  useEffect(() => {
    const bar = navigation.current;
    const active = bar?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (bar && active) bar.scrollLeft = active.offsetLeft - (bar.clientWidth - active.clientWidth) / 2;
  }, [plan, selected?.id]);
  const dismiss = () => {
    setPanel(null);
    returnFromAppHistoryView('quest-sheet');
  };
  const select = (id: string, song?: string) => {
    if (panel) dismiss();
    onSelect(id, song);
    window.scrollTo(0, 0);
  };
  const move = (index: number, offset: number) => {
    const keys = tracks.map(setlistKey);
    const other = index + offset;
    [keys[other], keys[index]] = [keys[index], keys[other]];
    onUpdateLivePlan({ trackOrder: keys });
  };
  const remove = (track: Track) => {
    if (!plan) return;
    const { externalSongId, songNo } = track.target;
    onUpdateLivePlan({
      trackOrder: tracks.filter(t => t !== track).map(setlistKey),
      ...(externalSongId ? { externalSongs: plan.externalSongs.filter(t => t.id !== externalSongId) }
        : { songNos: plan.songNos.filter(n => n !== songNo) }),
    });
  };
  const create = <button className="action-pill" onClick={() => setPanel('create')}>
    <Plus size={18} />ライブを作成
  </button>;
  const add = <button className="action-pill" onClick={() => setPanel('add')}>
    <Plus size={18} />セトリに曲を追加
  </button>;

  return <div className="studio live">
    {plan && list ? <>
      <div className="row live-controls">
        <button className="chip" onClick={() => setPanel('choose')} aria-label={plan.title + ' · ' + liveCountdown(plan, today) + '、ライブを切り替える'}>
          <span>{plan.title}</span><span>· {liveCountdown(plan, today)}</span><ChevronDown size={14}/>
        </button>
        <button className="circle tool" aria-label="ライブの設定" onClick={() => setPanel('menu')}><Ellipsis size={20} /></button>
        <button className="circle tool" aria-label="ライブを作成" onClick={() => setPanel('create')}><Plus size={18} /></button>
      </div>
      {selected ? <>
        <div className="row live-progress">
          <Ring value={list.average} label="全体練度" />
          <div className="live-count">
            <strong>全{tracks.length}曲</strong>
            <small>仕上がり {list.ready}曲</small>
          </div>
          <div className="scroll-pills track-nav" ref={navigation} role="group" aria-label="セトリの曲を選択">
            {tracks.map((t, i) => <button key={setlistKey(t)} className={'chip ' + list.tone(t)}
              aria-label={(i + 1) + '曲目 ' + t.target.songName + (list.tone(t) === 'priority' ? ' 最優先' : '')}
              aria-pressed={t === selected} onClick={() => select(plan.id, t.id)}>
              {String(i + 1).padStart(2, '0')}
            </button>)}
          </div>
        </div>
        <PracticeHero actions={props} track={selected} detail={() => setPanel('song')}
          concert={past ? undefined : plan.date}
          next={list.ranked.find(t => t !== selected && t.pct < 80)}
          switchTo={t => select(plan.id, t.id)} />
        <Heading title="セットリスト" action={{label:'曲を追加', icon:Plus, onClick:() => setPanel('add')}} />
        <div className="card listcard">
          {tracks.map((t, i) => <button key={setlistKey(t)} className={'row skill track ' + list.tone(t)}
            aria-pressed={t === selected} onClick={() => select(plan.id, t.id)}>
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
        </div>
      </> : <div className="card quest-empty">
        <p role="status">{plan.songNos.length ? '登録した曲の読み込みを待っています' : 'セットリストに曲がありません'}</p>
        {add}
      </div>}
      <button className="secondary" onClick={() => props.onLogLiveSession(plan)}><Clock3 size={17} />ライブ全体の練習を記録</button>
    </> : <div className="card quest-empty">
      <p>開催前のライブはありません</p>
      {create}
      {hasPast && <button className="secondary" onClick={() => setPanel('past')}>過去のライブから選ぶ</button>}
    </div>}

    {panel && <PracticeSheet title={panels[panel]} close={() => setPanel(null)}>
      {(panel === 'choose' || panel === 'past') && <>
        <LiveList state={state} today={today} songs={songs} select={select} pastOnly={panel === 'past'} />
        {create}
      </>}
      {panel === 'create' && <LiveForm save={(title, date) => {
        dismiss();
        props.onCreateLivePlan(title, date);
        window.scrollTo(0, 0);
      }} />}
      {plan && <>
        {panel === 'menu' && <>
          <div className="card live-info">
            <strong>{plan.title}</strong>
            <small>{plan.date || '日付未定'} · {tracks.length}曲 · 練習 {compactTime(planMinutes(plan, state, tracks))}</small>
          </div>
          <button className="secondary" onClick={() => setPanel('edit')}><Pencil size={16}/>ライブを編集</button>
          <button className="secondary" onClick={() => setPanel('setlist')}><ListMusic size={17}/>セトリを編集</button>
          {plan.archivedAt ?
            <button className="secondary" onClick={() => { props.onRestoreLivePlan(plan.id); dismiss(); }}><ArchiveRestore size={17}/>ライブを復元</button> :
            !past && <button className="secondary" onClick={() => { props.onArchiveLivePlan(plan.id); dismiss(); }}>
              <Archive size={17}/>過去のライブに移す
            </button>}
          <button className="secondary" onClick={() => setPanel('delete')}><Trash2 size={17}/>ライブを削除</button>
        </>}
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
          <button className="action-pill" onClick={() => { props.onDeleteLivePlan(plan.id); dismiss(); }}>削除する</button>
        </>}
        {panel === 'song' && selected && <LiveSongDetail track={selected} state={state}
          log={() => { setPanel(null); props.onLogTrack(selected.target); }}
          remove={() => { remove(selected); dismiss(); }} />}
      </>}
    </PracticeSheet>}
  </div>;
}
