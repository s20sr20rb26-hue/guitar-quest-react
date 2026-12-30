import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { getAppHistoryState, pushAppHistoryView, returnFromAppHistoryView } from '@/lib/appHistory';
import { SongArtwork } from './SongArtwork';
import { wholeLive } from '@/lib/challenge';
import { dayNumber, practiceWeek } from '@/lib/practiceWeek';
import type { QuestState } from '@/lib/quest';

export function SheetHeader({ title, close, disabled, id, actions, badge }: {
  title: string;
  close: () => void;
  disabled?: boolean;
  id?: string;
  actions?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="sheet-top">
      <div className="handle" />
      <div className="between">
        <h2 className="row" id={id}>{title}{badge}</h2>
        <div className="row">
          {actions}
          <button type="button" className="circle tool" onClick={close} disabled={disabled} aria-label="閉じる" title="閉じる">
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function PracticeSheet({
  title,
  children,
  actions,
  badge,
  close,
  view = 'quest-sheet',
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  badge?: ReactNode;
  view?: 'quest-sheet' | 'timeline-note-compose';
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (getAppHistoryState().guitarQuestView !== view) pushAppHistoryView(view);
    const back = () => dismiss.current();
    window.addEventListener('popstate', back);
    document.documentElement.style.setProperty('--sheet-origin', window.scrollY + window.innerHeight / 2 + 'px');
    el.showModal();
    return () => {
      window.removeEventListener('popstate', back);
      el.close();
    };
  }, [view]);
  useLayoutEffect(() => {
    dialog.current?.querySelector('.sheet')?.scrollTo(0, 0);
  }, [title]);
  function cancel() {
    if (!returnFromAppHistoryView(view)) close();
  }
  return (
    <dialog
      className="studio studio-dialog"
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <div className="sheet">
        <SheetHeader title={title} close={cancel} actions={actions} badge={badge} />
        {children}
      </div>
    </dialog>
  );
}

export function WeekHistory({
  state,
  close,
  openHistory,
}: {
  state: QuestState;
  close: () => void;
  openHistory: () => void;
}) {
  const today = dayNumber(new Date());
  const { recent } = practiceWeek(state, today);
  return (
    <PracticeSheet title="今週の練習履歴" close={close}>
      <div className="card listcard">
        {!recent.length && <p className="empty">直近7日間の練習記録はありません</p>}
        {recent.map((s) => {
          const ago = today - dayNumber(s.date);
          return (
            <div key={s.id} className="row skill">
              <div className="album grid place-items-center">
                {wholeLive(s) ? (
                  <CalendarDays />
                ) : (
                  <SongArtwork
                    title={s.songName}
                    artist={s.artist}
                    src={s.artworkUrl}
                    fallback={<CalendarDays size={22} />}
                  />
                )}
              </div>
              <div className="copy">
                <strong>{s.songName}</strong>
                <small>{[ago ? ago + '日前' : '今日', s.focus].filter(Boolean).join('・')}</small>
              </div>
              <b>{s.durationMin}分</b>
            </div>
          );
        })}
      </div>
      <button className="secondary" onClick={openHistory}>
        記録をすべて見る
      </button>
    </PracticeSheet>
  );
}
