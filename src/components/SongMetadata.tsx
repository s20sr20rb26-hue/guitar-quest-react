import { Fragment, useContext, useState } from 'react';
import type { PlayPart, RootId, Song } from '@/types';
import type { QuestState } from '@/lib/quest';
import { emptyMeters, type SongMeters } from '@/lib/challenge';
import { LibraryContext } from '@/lib/songLibrary';
import { experienceEntries, parts } from '@/lib/ability';
import { rootIds, rootLabel } from '../../supabase/functions/_shared/genres';
import { MeterControls } from './Challenge';
import { RootChoices } from './RootChoices';

export function PartPicker({part,change}:{part:PlayPart; change:(part:PlayPart)=>void}) {
  return <div className="chips part-picker" role="group" aria-label="担当パート">
    {(['backing','lead','both'] as const).map(id=>
      <button className="chip" type="button" key={id} aria-pressed={part===id} onClick={()=>change(id)}>{parts[id]}</button>)}
  </div>;
}

export function RegisterTrack({query,added}:{query:string;added:(id:number)=>void}) {
  const library=useContext(LibraryContext)!;
  const [open,setOpen]=useState(false);
  const [title,setTitle]=useState(query.trim());
  const [artist,setArtist]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  return !open ? <button className="register-track" onClick={()=>setOpen(true)}>
    ＋「{query.trim()}」をAI推定で追加
  </button> : <form className="new-track grid gap-2" onSubmit={async e=>{
    e.preventDefault();
    if (busy || !title.trim() || !artist.trim()) return;
    setBusy(true);
    try {
      const id=await library.register(title,artist);
      added(id);
      setOpen(false);
    } catch { setMessage('登録できませんでした。接続を確認して再試行してください。'); }
    finally { setBusy(false); }
  }}>
    <input className="field" aria-label="登録する曲名" placeholder="曲名" required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} />
    <input className="field" aria-label="登録するアーティスト" placeholder="アーティスト" required maxLength={160}
      value={artist} onChange={e=>setArtist(e.target.value)} />
    <small className="muted">曲名とアーティスト名を共有ライブラリに登録し、Last.fmとAIで分析します。練習記録は非公開です。</small>
    {message && <small role="alert">{message}</small>}
    <div className="row">
      <button className="chip" type="button" disabled={busy} onClick={()=>setOpen(false)}>戻る</button>
      <button className="chip flex-1" aria-pressed="true" disabled={busy || !title.trim() || !artist.trim()}>{busy?'登録中…':'曲を登録'}</button>
    </div>
  </form>;
}

export function SongMetadata({song,state}:{song:Song;state:QuestState}) {
  const library=useContext(LibraryContext)!;
  const correction=state.songCorrections?.[song.id];
  const savedPart=experienceEntries(state).find(e=>e.songId===song.id)?.part ?? correction?.part;
  const [editing,setEditing]=useState(false);
  const [level,setLevel]=useState(song.difficulty);
  const [part,setPart]=useState<PlayPart>(savedPart ?? 'both');
  const [roots,setRoots]=useState<RootId[]>(song.roots);
  const [meters,setMeters]=useState<SongMeters>();
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const needsAnalysis=song.analysisState!=='ready';
  const pending=song.analysisState==='pending' && Date.now()-Date.parse(song.updatedAt)<45000;
  function edit(){
    setPart(savedPart ?? 'both'); setLevel(song.difficulty); setRoots(song.roots); setMeters(undefined);
    setEditing(true); setStatus('');
  }
  return <section className="card song-metadata">
    <div className="between">
      <div className="row">
        <span className="muted">{song.category}</span>
        {song.aiEstimated && <button className="ai-pill" onClick={edit}>AI推定</button>}
        {needsAnalysis && <span className="ai-pill">{pending?'分析中':song.analysisState==='partial'?'タグのみ':'未分析'}</span>}
        {savedPart && <span className="ai-pill">{parts[savedPart]}</span>}
      </div>
      {!editing && <button className="link" onClick={edit}>編集</button>}
    </div>
    {!editing && <div className="root-links">
      <span className="muted">ルーツ</span>
      {song.roots.length ? song.roots.map((id,i)=><Fragment key={id}>
        {i>0 && <span aria-hidden> · </span>}
        <button onClick={()=>library.explore(id)}>{rootLabel(id)}</button>
      </Fragment>) : <span className="muted">未設定</span>}
    </div>}
    {needsAnalysis && !editing && <button className="link" disabled={busy} onClick={async()=>{
      setBusy(true);
      const ok=await library.retry(song);
      setStatus(ok?'':'分析できない場合は手動で編集できます。再試行は45秒以上空けてください。');
      setBusy(false);
    }}>{busy?'問い合わせ中…':pending?'分析状況を更新':'分析を再取得'}</button>}
    {status && <p role="status" className="muted">{status}</p>}
    {editing && <div className="grid gap-3 mt-3">
      <label className="between">演奏難易度
        <select className="field" aria-label="演奏難易度" value={level} onChange={e=>setLevel(Number(e.target.value))}>
          {[1,2,3,4,5,6,7,8].map(n=><option value={n} key={n}>Lv.{n}</option>)}
        </select>
      </label>
      <PartPicker part={part} change={setPart}/>
      <MeterControls meters={meters ?? state.songMetersBySongId[song.id] ?? emptyMeters} onChange={setMeters}/>
      <RootChoices choices={rootIds.map(rootLabel)} selected={roots.map(rootLabel)} max={3}
        onChange={names=>setRoots(names.map(name=>rootIds.find(id=>rootLabel(id)===name)!))} hint="最大3つ"/>
      <small className="muted">変更はこの端末の自分の評価だけに反映します。</small>
      <div className="row">
        <button className="chip" onClick={()=>setEditing(false)}>戻る</button>
        <button className="chip flex-1" aria-pressed="true" onClick={()=>{
          library.correct(song,{
            ...correction, part, updatedAt:new Date().toISOString(),
            ...(level!==song.difficulty || (needsAnalysis && !pending) ? {difficulty:level} : {}),
            ...(roots.join()!==song.roots.join() ? {roots} : {}),
          },meters);
          setEditing(false);
        }}>変更を保存</button>
      </div>
    </div>}
  </section>;
}
