import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { getAppHistoryState, pushAppHistoryView, returnFromAppHistoryView } from '@/lib/appHistory';
import { SongArtwork } from './SongArtwork';
import { dayNumber, practiceWeek } from '@/lib/practiceWeek';
import type { QuestState } from '@/lib/quest';

export function PracticeSheet({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (getAppHistoryState().guitarQuestView !== 'quest-sheet') pushAppHistoryView('quest-sheet');
    const back = () => dismiss.current();
    window.addEventListener('popstate', back);
    document.documentElement.style.setProperty('--sheet-origin', window.scrollY + window.innerHeight / 2 + 'px');
    el.showModal();
    return () => {
      window.removeEventListener('popstate', back);
      el.close();
    };
  }, []);
  useLayoutEffect(() => {
    dialog.current!.scrollTop = 0;
  }, [title]);
  function cancel() {
    if (!returnFromAppHistoryView('quest-sheet')) close();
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
        <div className="sheet-top">
          <div className="handle" />
          <div className="between">
            <h2>{title}</h2>
            <button className="circle" onClick={cancel} aria-label="閉じる" title="閉じる">
              <X size={19} />
            </button>
          </div>
        </div>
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
      <button className="secondary" onClick={openHistory}>
        記録をすべて見る
      </button>
      {!recent.length && <p className="empty">直近7日間の練習記録はありません</p>}
      <div className="sheet-list">
        {recent.map((s) => {
          const ago = today - dayNumber(s.date);
          return (
            <div key={s.id} className="row skill">
              <div className="album grid place-items-center">
                {s.livePlanId ? (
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
    </PracticeSheet>
  );
}
