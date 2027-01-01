import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Clock3, History, Zap } from 'lucide-react';
import type { Growth } from '@/lib/growth';
import type { QuestState } from '@/lib/quest';
import { dayNumber, periodXP, practiceWeek, type Assessment } from '@/lib/practiceWeek';
import { supabase, withTimeout } from '@/lib/supabase';
import { Heading, Numbers } from './SongCard';

export interface WeekProps {
  state: QuestState;
  today: number;
  growth: Growth | null;
  recording: boolean;
  onWeek: () => void;
}

function WeekXP({ growth, today }: { growth: Growth | null; today: number }) {
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    if (!growth?.ratings.some((r) => dayNumber(r.verified_at) >= today - 6)) return;
    let active = true;
    // Read only the owner's assessment history (RLS); latest snapshots alone double-count upgrades.
    async function load() {
      const events: Assessment[] = [];
      while (active) {
        const { data, error } = await withTimeout(
          supabase
            .from('gq_checks')
            .select('song_id,code,stage,verified_at,seq')
            .order('seq')
            .range(events.length, events.length + 499),
        );
        if (error || !data) {
          if (active) setValue(null);
          return;
        }
        events.push(...data);
        if (data.length < 500) break;
      }
      if (active && growth) setValue(periodXP(growth, events, today));
    }
    void load().catch(() => {
      if (active) setValue(null);
    });
    return () => {
      active = false;
    };
  }, [growth, today]);
  const xp = growth?.ratings.some((r) => dayNumber(r.verified_at) >= today - 6) ? value : growth ? 0 : null;
  return xp === null ? '－' : (xp > 0 ? '+' : '') + xp.toLocaleString('ja-JP');
}

export function WeekChart({ week, dates = false }: {
  week: ReturnType<typeof practiceWeek>;
  dates?: boolean;
}) {
  const { days, minutes } = week;
  const max = Math.max(45, ...minutes) + 15;
  const height = (value: number) => (value / max) * 100 + '%';
  const labels = days.map((day, i) => {
    const date = new Date(day * 86400000);
    const weekday = '日月火水木金土'[date.getUTCDay()];
    const today = i === days.length - 1;
    const title = (today ? '今日 ' : '') + (date.getUTCMonth() + 1) + '月' + date.getUTCDate() + '日 ' + minutes[i] + '分';
    return { day, weekday, today, title, date: date.getUTCDate() };
  });
  return (
    <figure className="chart" aria-label={labels.map(l => l.title).join('、')}>
      <div className="plot">
        {labels.map(({ today, day, title }, i) => (
          <div key={day} className={'bar' + (today ? ' today' : '') + (!minutes[i] ? ' no-practice' : '')}
            style={{ height: height(minutes[i]) }} title={title} />
        ))}
        <div className="goal" style={{ bottom: height(30) }}><span>目標 30m</span></div>
      </div>
      <div className="days">
        {labels.map(({ day, weekday, today, date }) => (
          <span key={day} aria-current={today ? 'date' : undefined}>
            {dates ? <>{weekday}<br />{date}</> : today ? '今日' : weekday}
          </span>
        ))}
      </div>
    </figure>
  );
}

export function PracticeWeek({ state, today, growth, recording, onWeek }: WeekProps) {
  const week = practiceWeek(state, today);
  const { total, minutes, days, activeDays } = week;
  const todayMin = minutes[6];
  const area = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    if (recording) {
      last.current ??= todayMin;
      setAnimate(true);
      return;
    }
    const saved = last.current != null && todayMin > last.current;
    last.current = null;
    if (!saved) {
      setAnimate(false);
      return;
    }
    // Wait for browser back navigation to finish restoring the previous scroll position.
    const timer = window.setTimeout(() => {
      if (!area.current) return;
      const offset = area.current.getBoundingClientRect().bottom - window.innerHeight + 112;
      if (offset > 0) window.scrollBy(0, offset);
    }, 80);
    const finish = window.setTimeout(() => setAnimate(false), 900);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(finish);
    };
  }, [todayMin, recording]);
  return (
    <div className={animate ? 'recorded' : ''} ref={area}>
      <Heading title="今週の練習" action={{ label: '今週の練習履歴', icon: History, onClick: onWeek }} />
      <section className="card week">
        <Numbers
          values={[
            [
              '練習時間',
              <>
                {Math.floor(total / 60)}
                <span>h</span>
                {total % 60}
                <span>m</span>
              </>,
              Clock3,
              total >= 600,
            ],
            [
              '練習日数',
              <>
                {activeDays}
                <span>/ {days.length}日</span>
              </>,
              CalendarDays,
            ],
            ['獲得XP', <WeekXP growth={growth} today={today} />, Zap],
          ]}
        />
        <WeekChart week={week} />
      </section>
    </div>
  );
}
