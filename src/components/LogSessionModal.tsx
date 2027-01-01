import { CalendarDays, Clock3, Guitar, Lock, Minus, Plus, Star, Target, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MeterControls } from './Challenge';
import { wholeLive, type ChallengePlan, type SongMeters } from '@/lib/challenge';
import { SheetHeader } from './PracticeSheet';
import { SongArtwork } from '@/components/SongArtwork';
import type { PracticeSession, PracticeTarget } from '@/lib/quest';
import { practicePostId, practiceVisibility, type Visibility } from '@/lib/social';
import { stages, type Growth, type PracticeDetails } from '@/lib/growth';

interface LogSessionModalProps {
  song: PracticeTarget;
  owner: string;
  onDelete: (entry: PracticeSession, linked: Visibility | null) => Promise<void>;
  initialMeters: SongMeters;
  plan?: ChallengePlan;
  onClose: () => void;
  growth: Growth | null;
  onSave: (durationMin: number, memo: string, rating: number, focus: string, practiceDate: string,
    details:PracticeDetails, changes:Record<string,number>, id:string, meters?: SongMeters, visibility?: Visibility) => Promise<void>;
}

const FOCUS_OPTIONS = ['通し練習', '苦手部分', 'リフ', 'コード', 'ソロ', 'テンポ'];
const LIVE_FOCUS_OPTIONS = ['通し練習', '曲順確認', '転換', 'MC', '音作り', 'テンポ'];

function formatPracticeDuration(minutes: number): string {
  if (minutes < 60) return minutes + '分';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? hours + '時間' + rest + '分' : hours + '時間';
}

function localDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function LogSessionModal({ song, owner, onDelete, onClose, onSave, growth, initialMeters, plan }: LogSessionModalProps) {
  const today = localDateValue(new Date());
  const isLivePractice = wholeLive(song);
  const quickDurations = isLivePractice ? [30, 60, 90, 120] : [15, 30, 45, 60];
  const focusOptions = isLivePractice ? LIVE_FOCUS_OPTIONS : FOCUS_OPTIONS;
  const { edit } = song;
  const postId = edit && practicePostId(edit);
  const confirmDelete = useRef<HTMLDialogElement>(null);
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [original, setOriginal] = useState<Visibility | null | 'loading' | 'failed'>(postId ? 'loading' : null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!postId) return;
    let active = true;
    practiceVisibility(owner, postId).then(scope => {
      if (active) {
        setOriginal(scope);
        setVisibility(scope ?? 'private');
      }
    }).catch(() => { if (active) setOriginal('failed'); });
    return () => { active = false; };
  }, [owner, postId, retry]);
  const scopeReady = original !== 'loading' && original !== 'failed';
  const title = edit ? '練習記録を編集' : isLivePractice ? 'ライブ練習を記録' : '練習を記録';
  const [meters, setMeters] = useState(initialMeters);
  const [metersChanged, setMetersChanged] = useState(false);
  const [id]=useState(()=>edit?.id??crypto.randomUUID());
  const [duration, setDuration] = useState(edit?.durationMin??(isLivePractice ? 60 : 30));
  const [memo, setMemo] = useState(edit?.memo??'');
  const [rating, setRating] = useState(edit?.rating??3);
  const [focus, setFocus] = useState(edit?.focus??'通し練習');
  const [practiceDate, setPracticeDate] = useState(edit?localDateValue(new Date(edit.date)):today);
  const [section,setSection]=useState(edit?.section??'');
  const [part,setPart]=useState(edit?.part??'');
  const [codes,setCodes]=useState<string[]>(edit?.codes??[]);
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [changes,setChanges]=useState<Record<string,number>>({});
  const links=growth?.links.filter(l=>l.song_id===song.songNo)??[];
  const priority=(code:string)=> {
    const roles=links.find(l=>l.code===code)?.roles??[];
    return roles.includes('主')?0:roles.includes('習得')?1:2;
  };
  const skills=(growth?.skills??[]).filter(k=>links.some(l=>l.code===k.code)).sort((a,b)=>priority(a.code)-priority(b.code));
  const previous=(code:string)=>growth?.ratings.find(r=>r.code===code && r.song_id===song.songNo)?.stage??0;
  const save=async(skip=false)=>{
    if (busy || !scopeReady) return;
    const diff=Object.fromEntries(Object.entries(changes).filter(([code,v])=>!skip && previous(code)!==v));
    if(Object.entries(diff).some(([code,v])=>v<previous(code)) && !window.confirm('前回より低い評価に変更しますか？')) return;
    setBusy(true);
    setError('');
    try {
      // Editing only the memo on a pre-meter log must not record three zeroes.
      const measured = !isLivePractice && (!edit || edit.meters || metersChanged);
      await onSave(duration,memo.trim(),rating,focus,practiceDate,{section,part,codes},diff,id,measured ? meters : undefined,
        visibility === 'ff' || original === 'ff' ? visibility : undefined);
    } catch {
      setError('保存できませんでした。接続を確認して再試行してください。');
    } finally { setBusy(false); }
  };

  const remove = async () => {
    if (busy || !edit || !scopeReady) return;
    setBusy(true);
    setError('');
    try {
      await onDelete(edit, original);
    } catch {
      confirmDelete.current?.close();
      setError('削除できませんでした。接続を確認して再試行してください。');
    } finally { setBusy(false); }
  };

  const adjustDuration = (amount: number) => {
    setDuration((current) => Math.min(600, Math.max(5, current + amount)));
  };

  return (
    <div className="studio studio-log form-overlay fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60" onClick={busy?undefined:onClose} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (event.currentTarget.checkValidity()) void save();
        }}
        className="sheet relative"
      >
        <SheetHeader title={title} close={onClose} disabled={busy}
          actions={scopeReady && <small className="private-label">{visibility === 'ff' ?
            <><Users size={13}/>FF内</> : <><Lock size={13}/>非公開</>}</small>} />
        <div className="space-y-5">
          <div className="song card">
            <div className="album">
              {isLivePractice ? (
                <CalendarDays className="h-6 w-6" />
              ) : (
                <SongArtwork
                  title={song.songName}
                  artist={song.artist}
                  src={song.artworkUrl}
                  fallback={<Guitar className="h-6 w-6" />}
                />
              )}
            </div>
            <div className="copy">
              <strong>{song.songName}</strong>
              <small>{song.artist}</small>
            </div>
          </div>

          {review ? <div className="growth space-y-4">
            <h2>今日の練習でできるようになったこと</h2>
            <div className="card listcard">
              {skills.map(k=><section className="skill" key={k.code}>
                <p className="font-semibold">{k.name} <small>{links.find(l=>l.code===k.code)?.roles.join('・')}</small></p>
                <div className="chips assessment mt-2" role="group" aria-label={k.name}>
                  {stages.slice(0,k.category==='スタイル'?2:5).map((label,i)=>
                    <button className="chip" type="button" key={label} aria-pressed={(changes[k.code]??previous(k.code))===i}
                      onClick={()=>setChanges({...changes,[k.code]:i})}>{label}</button>)}
                </div>
              </section>)}
            </div>
            <p className="text-secondary text-sm">安定：別の日にも原速で再現できた</p>
            <button type="button" className="secondary" onClick={()=>setReview(false)}>記録に戻る</button>
          </div> : <>
          <section className="card quick-record">
            <div className="between">
              <strong className="row"><Clock3 size={16} />練習時間</strong>
              <div className="row">
                <button type="button" onClick={() => adjustDuration(-5)} className="circle tool" aria-label="5分減らす"><Minus size={16} /></button>
                <strong className="min-w-12 text-center">{duration}m</strong>
                <button type="button" onClick={() => adjustDuration(5)} className="circle tool" aria-label="5分増やす"><Plus size={16} /></button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1">
              {quickDurations.map(minutes => <button key={minutes} type="button" onClick={() => setDuration(minutes)}
                className="chip" aria-pressed={duration === minutes}>{minutes}m</button>)}
            </div>
            {!isLivePractice && <MeterControls meters={meters} plan={plan} onChange={next => { setMetersChanged(true); setMeters(next); }} />}
            <input type="text" maxLength={1000} value={memo} onChange={event => setMemo(event.target.value)}
              placeholder="気づいたこと（任意）" aria-label="メモ" className="field mt-2" />
          </section>
          {!edit && skills.length > 0 && <button type="button" className="secondary" onClick={e => {
            if (e.currentTarget.form?.reportValidity()) {
              setReview(true);
              e.currentTarget.form.scrollTop=0;
            }
          }}>スキルを評価する（任意）</button>}
          <details className="record-more" open={Boolean(edit)}>
            <summary className="cursor-pointer mb-3">練習日・手応え・練習内容</summary>
          <section className="grid gap-4 sm:grid-cols-2">
            <label className="min-w-0">
              <span className="mb-2 row text-base font-bold">
                <CalendarDays className="h-4 w-4 text-secondary" />
                練習日
              </span>
              <input
                type="date"
                value={practiceDate}
                max={today}
                onChange={(event) => setPracticeDate(event.target.value)}
                required
                className="min-h-12 w-full min-w-0 rounded-lg border border-divider bg-raised px-3 text-base text-primary outline-none focus:border-accent"
              />
            </label>
            <div>
              <p className="mb-2 row text-base font-bold">
                <Star className="h-4 w-4 text-primary" />
                手応え
              </p>
              <div className="flex min-h-12 items-center justify-between rounded-lg border border-divider bg-raised px-3">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button key={value} type="button" onClick={() => setRating(value)} className={`flex h-11 w-11 items-center justify-center rounded-full ${value <= rating ? 'text-primary' : 'text-muted'}`} aria-label={`手応え${value}`}>
                    <Star className={`h-5 w-5 ${value <= rating ? 'fill-current' : ''}`} />
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section>
            <p className="mb-2 row text-base font-bold">
              <Target className="h-4 w-4 text-secondary" />
              練習内容
            </p>
            <div className="grid grid-cols-3 gap-2">
              {focusOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFocus(option)}
                  className="chip"
                  aria-pressed={focus === option}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>

          {growth && <details className="growth card" open={Boolean(edit)}>
            <summary className="cursor-pointer py-2 font-semibold">セクション・パート{skills.length?'・重点スキル':''}（任意）</summary>
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="セクション" value={section} onChange={e=>setSection(e.target.value)}>
                <option value="">セクション</option>
                {['全体','イントロ','Aメロ','Bメロ','サビ','間奏','ギターソロ','アウトロ','その他'].map(v=><option key={v}>{v}</option>)}
              </select>
              <select aria-label="パート" value={part} onChange={e=>setPart(e.target.value)}>
                <option value="">パート</option>
                {['バッキング','リード','両方','その他'].map(v=><option key={v}>{v}</option>)}
              </select>
            </div>
            {skills.length>0 && <div className="chips mt-3">{skills.map(k=>
              <button className="chip" key={k.code} type="button" aria-pressed={codes.includes(k.code)}
                onClick={()=>setCodes(codes.includes(k.code)?codes.filter(c=>c!==k.code):[...codes,k.code])}>{k.name}</button>
            )}</div>}
          </details>}
          </details>
          {edit && <>
            <section className="record-scope">
              <h3>公開範囲</h3>
              {scopeReady ?
                <>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="公開範囲">
                    <button type="button" className="chip" aria-pressed={visibility === 'private'}
                      onClick={() => setVisibility('private')}><Lock size={15}/>非公開</button>
                    <button type="button" className="chip" aria-pressed={visibility === 'ff'}
                      onClick={() => setVisibility('ff')}><Users size={15}/>FF内</button>
                  </div>
                  {visibility === 'ff' && <small>保存すると、曲名・アーティスト・練習日時・時間・内容・手応え・メモを相互フォローの人に共有します。</small>}
                </> : original === 'loading' ? <small role="status">確認中…</small> :
                <button type="button" className="secondary" onClick={() => {
                  setOriginal('loading');
                  setRetry(n => n + 1);
                }}>公開範囲の取得を再試行</button>}
            </section>
            <button type="button" className="delete-entry" disabled={busy || !scopeReady}
              onClick={() => confirmDelete.current?.showModal()}>この記録を削除</button>
          </>}
          </>}
        </div>

        <footer className="sheet-footer">
          {error && <p role="alert" className="mb-2 font-bold">{error}</p>}
          {review && <button type="button" disabled={busy} onClick={()=>void save(true)} className="secondary mb-2">今回はスキップして記録</button>}
          <button type="submit" disabled={busy || !scopeReady} className="action-pill">
            {busy?'保存中…':edit?'変更を保存':review?'評価を更新して記録':formatPracticeDuration(duration)+'を記録する'}
          </button>
        </footer>
      </form>
      {edit && <dialog ref={confirmDelete} className="card confirm-delete" aria-labelledby="delete-title"
        aria-describedby="delete-detail" onCancel={e => { if (busy) e.preventDefault(); }}>
        <h2 id="delete-title">練習記録を削除しますか？</h2>
        <p id="delete-detail">{localDateValue(new Date(edit.date))}「{edit.songName}」の記録を削除します。
          {original && '関連する投稿も削除されます。'}この操作は取り消せません。</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} className="secondary" onClick={() => confirmDelete.current?.close()}>キャンセル</button>
          <button type="button" disabled={busy} className="action-pill" onClick={() => void remove()}>
            {busy ? '削除中…' : '削除する'}
          </button>
        </div>
      </dialog>}
    </div>
  );
}
