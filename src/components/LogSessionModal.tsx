import { CalendarDays, Clock3, Guitar, MessageSquare, Minus, Plus, Star, Target, X } from 'lucide-react';
import { useState } from 'react';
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
    <div className="studio-log fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="練習を記録">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={busy?undefined:onClose} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if(!edit && !review && skills.length) {
            setReview(true);
            event.currentTarget.scrollTop=0;
          } else void save();
        }}
        className="relative max-h-[94vh] max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border-t border-divider bg-surface pb-safe sm:rounded-lg sm:border"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-divider bg-surface px-4 py-3 backdrop-blur sm:px-5">
          <div>
            <h2 className="text-[length:var(--size-title)] font-bold text-primary">{isLivePractice ? 'ライブ練習を記録' : '練習を記録'}</h2>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white/5 hover:text-primary" aria-label="閉じる">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-6 px-4 py-5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-raised text-accent">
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
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-primary">{song.songName}</p>
              <p className="truncate text-sm text-muted">{song.artist}</p>
            </div>
          </div>

          {review ? <div className="growth space-y-4">
            <h3>今日の練習でできるようになったこと</h3>
            {skills.map(k=><section key={k.code}>
              <p className="font-semibold">{k.name} <small>{links.find(l=>l.code===k.code)?.roles.join('・')}</small></p>
              <div className="g-options mt-2" role="group" aria-label={k.name}>
                {stages.slice(0,k.category==='スタイル'?2:5).map((label,i)=>
                  <button type="button" key={label} aria-pressed={(changes[k.code]??previous(k.code))===i}
                    onClick={()=>setChanges({...changes,[k.code]:i})}>{label}</button>)}
              </div>
            </section>)}
            <p className="text-secondary text-sm">安定：別の日にも原速で再現できた</p>
            <button type="button" className="g-control" onClick={()=>setReview(false)}>記録に戻る</button>
          </div> : <>
          <section>
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-secondary">
              <Clock3 className="h-4 w-4 text-accent" />
              練習時間
            </div>
            <div className="flex items-center justify-center gap-2 border-y border-divider py-5 sm:gap-5">
              <button type="button" onClick={() => adjustDuration(-5)} className="flex h-12 w-12 items-center justify-center rounded-full bg-raised text-secondary hover:bg-white/5" aria-label="5分減らす">
                <Minus className="h-5 w-5" />
              </button>
              <div className="min-w-[112px] text-center">
                <span className="text-[length:min(3rem,48px)] font-bold tabular-nums text-primary">{duration}</span>
                <span className="ml-1 text-sm font-bold text-muted">分</span>
              </div>
              <button type="button" onClick={() => adjustDuration(5)} className="flex h-12 w-12 items-center justify-center rounded-full bg-raised text-secondary hover:bg-white/5" aria-label="5分増やす">
                <Plus className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-4 overflow-hidden rounded-lg border border-divider">
              {quickDurations.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => setDuration(minutes)}
                  className={`min-h-11 border-l border-divider text-sm font-bold first:border-l-0 ${duration === minutes ? 'bg-accent text-canvas' : 'bg-raised text-secondary hover:bg-white/5'}`}
                >
                  {minutes}分
                </button>
              ))}
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <label className="min-w-0">
              <span className="mb-2 flex items-center gap-2 text-sm font-bold text-secondary">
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
              <p className="mb-2 flex items-center gap-2 text-sm font-bold text-secondary">
                <Star className="h-4 w-4 text-rating" />
                手応え
              </p>
              <div className="flex min-h-12 items-center justify-between rounded-lg border border-divider bg-raised px-3">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button key={value} type="button" onClick={() => setRating(value)} className={`flex h-11 w-11 items-center justify-center rounded-full ${value <= rating ? 'text-rating' : 'text-muted'}`} aria-label={`手応え${value}`}>
                    <Star className={`h-5 w-5 ${value <= rating ? 'fill-current' : ''}`} />
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section>
            <p className="mb-2 flex items-center gap-2 text-sm font-bold text-secondary">
              <Target className="h-4 w-4 text-secondary" />
              練習内容
            </p>
            <div className="grid grid-cols-3 gap-2">
              {focusOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFocus(option)}
                  className={`min-h-11 rounded-lg border px-2 text-sm font-bold ${focus === option ? 'border-accent bg-raised text-accent' : 'border-divider bg-raised text-muted hover:border-muted'}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </section>

          {growth && <details className="growth" open={Boolean(edit)}>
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
            {skills.length>0 && <div className="g-options mt-3">{skills.map(k=>
              <button key={k.code} type="button" aria-pressed={codes.includes(k.code)}
                onClick={()=>setCodes(codes.includes(k.code)?codes.filter(c=>c!==k.code):[...codes,k.code])}>{k.name}</button>
            )}</div>}
          </details>}
          <label className="block">
            <span className="mb-2 flex items-center gap-2 text-sm font-bold text-secondary">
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

        <footer className="sticky bottom-0 border-t border-divider bg-surface px-4 py-3 backdrop-blur sm:px-5">
          {error && <p role="alert" className="mb-2 text-red-300">{error}</p>}
          {review && <button type="button" disabled={busy} onClick={()=>void save(true)} className="min-h-11 w-full text-secondary">今回はスキップして記録</button>}
          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-full bg-accent px-5 text-base font-semibold text-canvas hover:brightness-110">
            {busy?'保存中…':edit?'変更を保存':review?'評価を更新して記録':formatPracticeDuration(duration)+'を記録する'}
          </button>
        </footer>
      </form>
    </div>
  );
}
