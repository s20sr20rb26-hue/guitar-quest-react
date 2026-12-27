import { CalendarDays, Clock3, Guitar, MessageSquare, Minus, Plus, Star, Target } from 'lucide-react';
import { useState } from 'react';
import { SheetHeader } from './PracticeSheet';
import { SongArtwork } from '@/components/SongArtwork';
import type { PracticeTarget } from '@/lib/quest';
import { stages, type Growth, type PracticeDetails } from '@/lib/growth';

interface LogSessionModalProps {
  song: PracticeTarget;
  onClose: () => void;
  growth: Growth | null;
  onSave: (durationMin: number, memo: string, rating: number, focus: string, practiceDate: string,
    details:PracticeDetails, changes:Record<string,number>, id:string) => Promise<void>;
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

export function LogSessionModal({ song, onClose, onSave, growth }: LogSessionModalProps) {
  const today = localDateValue(new Date());
  const isLivePractice = Boolean(song.livePlanId);
  const quickDurations = isLivePractice ? [30, 60, 90, 120] : [15, 30, 45, 60];
  const focusOptions = isLivePractice ? LIVE_FOCUS_OPTIONS : FOCUS_OPTIONS;
  const {edit}=song;
  const [id]=useState(()=>edit?.id??crypto.randomUUID());
  const [duration, setDuration] = useState(edit?.durationMin??(isLivePractice ? 60 : 30));
  const [memo, setMemo] = useState(edit?.memo??'');
  const [rating, setRating] = useState(edit?.rating??3);
  const [focus, setFocus] = useState(edit?.focus??'通し練習');
  const [practiceDate, setPracticeDate] = useState(edit?localDateValue(new Date(edit.date)):today);
  const [section,setSection]=useState(edit?.section??'');
  const [part,setPart]=useState(edit?.part??'');
  const [codes,setCodes]=useState<string[]>(edit?.codes??[]);
  const [shared,setShared]=useState(edit?.shared??false);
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
    if(busy) return;
    const diff=Object.fromEntries(Object.entries(changes).filter(([code,v])=>!skip && previous(code)!==v));
    if(Object.entries(diff).some(([code,v])=>v<previous(code)) && !window.confirm('前回より低い評価に変更しますか？')) return;
    setBusy(true);
    setError('');
    try {
      await onSave(duration,memo.trim(),rating,focus,practiceDate,{section,part,codes,shared},diff,id);
    } catch {
      setError('保存できませんでした。接続を確認して再試行してください。');
    } finally { setBusy(false); }
  };

  const adjustDuration = (amount: number) => {
    setDuration((current) => Math.min(600, Math.max(5, current + amount)));
  };

  return (
    <div className="studio studio-log form-overlay fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label="練習を記録">
      <div className="absolute inset-0 bg-black/60" onClick={busy?undefined:onClose} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if(!edit && !review && skills.length) {
            setReview(true);
            event.currentTarget.scrollTop=0;
          } else void save();
        }}
        className="sheet relative"
      >
        <SheetHeader title={isLivePractice ? 'ライブ練習を記録' : '練習を記録'} close={onClose} disabled={busy} />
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
          <section>
            <div className="mb-3 row text-base font-bold">
              <Clock3 className="h-4 w-4 text-accent" />
              練習時間
            </div>
            <div className="card center">
              <button type="button" onClick={() => adjustDuration(-5)} className="circle tool" aria-label="5分減らす">
                <Minus className="h-5 w-5" />
              </button>
              <div className="min-w-[112px] text-center">
                <span className="text-[length:min(3rem,48px)] font-bold tabular-nums text-primary">{duration}</span>
                <span className="ml-1 text-sm font-bold text-muted">分</span>
              </div>
              <button type="button" onClick={() => adjustDuration(5)} className="circle tool" aria-label="5分増やす">
                <Plus className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1">
              {quickDurations.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => setDuration(minutes)}
                  className="chip"
                  aria-pressed={duration === minutes}
                >
                  {minutes}分
                </button>
              ))}
            </div>
          </section>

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
          <label className="block">
            <span className="mb-2 row text-base font-bold">
              <MessageSquare className="h-4 w-4 text-accent" />
              メモ
            </span>
            <textarea
              maxLength={1000}
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="できたこと、次に直したいこと"
              rows={3}
              className="w-full resize-none rounded-lg border border-divider bg-raised px-3 py-3 text-base text-primary outline-none placeholder:text-muted focus:border-accent"
            />
          </label>
          {edit ? <p className="text-sm text-secondary">{shared?'タイムラインの投稿も更新されます':'非公開'}</p> :
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-white" checked={shared} onChange={e=>setShared(e.target.checked)}/>練習記録をタイムラインに共有</label>}
          </>}
        </div>

        <footer className="sheet-footer">
          {error && <p role="alert" className="mb-2 font-bold">{error}</p>}
          {review && <button type="button" disabled={busy} onClick={()=>void save(true)} className="secondary mb-2">今回はスキップして記録</button>}
          <button type="submit" disabled={busy} className="action-pill">
            {busy?'保存中…':edit?'変更を保存':review?'評価を更新して記録':formatPracticeDuration(duration)+'を記録する'}
          </button>
        </footer>
      </form>
    </div>
  );
}
