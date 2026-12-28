import { useState } from 'react';
import { ChevronDown, ChevronRight, Pencil } from 'lucide-react';
import {
  calendarDay, dateKey, defaultPlan, lowestMeter, meterKeys, meterLabels, revisePlan,
  scheduledDays, shortDate, type ChallengePlan, type MeterKey, type SongMeters, type Track,
} from '@/lib/challenge';
import { Heading } from './SongCard';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import { PracticeSheet } from './PracticeSheet';

export function MeterControls({ meters, plan, onChange, review = false }: {
  meters: SongMeters;
  plan?: ChallengePlan;
  onChange?: (meters: SongMeters) => void;
  review?: boolean;
}) {
  const weakest = lowestMeter(meters);
  return (
    <div className="meters">
      {meterKeys.map(key => {
        const start = plan?.startSnapshot[key] ?? 0;
        const value = meters[key];
        const delta = value - start;
        const low = (weakest === key && value < 5) || (review && delta <= 0);
        return (
          <div className={'meter' + (low ? ' weak' : '')} key={key}>
            <span className="meter-name">{meterLabels[key]}{plan?.targetMeter === key &&
              <i className="rec" aria-label="目標" role="img" />}</span>
            <div className="blocks" role="group" aria-label={meterLabels[key]}>
              {[1, 2, 3, 4, 5].map(n => {
                const block = <i className={n <= value ? 'filled' : ''} />;
                return onChange ? (
                  <button key={n} type="button" aria-pressed={n === value} aria-label={meterLabels[key] + ' ' + n}
                    onClick={() => onChange({ ...meters, [key]: n === value ? 0 : n })}>{block}</button>
                ) : <span key={n}>{block}</span>;
              })}
              {plan && <i className="ghost" title={'開始時 ' + start} style={{ left: start * 20 + '%' }} />}
            </div>
            {review ? <span className="delta">{start} → {value} <b>{delta > 0 ? '+' + delta : delta || '→'}</b></span>
              : <span className="meter-value">{value}<small>/5</small></span>}
          </div>
        );
      })}
    </div>
  );
}

function PlanEditor({ plan, today, meters, concert, review, save }: {
  plan: ChallengePlan; today: number; meters: SongMeters; concert?: string;
  review: boolean; save: (plan: ChallengePlan) => void;
}) {
  const weak = lowestMeter(meters);
  const initial = review ? defaultPlan(today, meters) : plan;
  const [target, setTarget] = useState<MeterKey>(initial.targetMeter ?? weak);
  const [memo, setMemo] = useState(initial.memo);
  const [preset, setPreset] = useState(initial.preset);
  const [start, setStart] = useState(initial.startDate);
  const [end, setEnd] = useState(initial.endDate);
  const [scheduled, setScheduled] = useState(Boolean(initial.plannedDates));
  const [weekdays, setWeekdays] = useState(initial.weekdays ?? []);
  const [specific, setSpecific] = useState<string[] | null>(initial.weekdays ? null : initial.plannedDates ?? null);
  const [goal, setGoal] = useState<number | null>(initial.plannedDates ? null : initial.targetDays);
  const from = calendarDay(start), to = calendarDay(end);
  const span = to - from + 1;
  const valid = Boolean(start && end && from <= to);
  const dates = scheduled ? specific?.filter(d => d >= start && d <= end).sort() ?? scheduledDays(from, to, weekdays) : undefined;
  const days = dates?.length ?? goal ?? Math.min(30, span);
  const error = !start || !end ? '開始日と終了日を指定してください' : !valid ? '終了日は開始日以降にしてください'
    : days < 1 ? '練習する日を選んでください' : days > 30 || days > span ? '目標は期間内で最大30日です' : '';
  const showConcert = concert && calendarDay(concert) > today;
  const eve = showConcert ? dateKey(calendarDay(concert) - 1) : '';
  const untilLive = !!eve && end === eve && start === dateKey(today) && preset === 'custom';
  function changePeriod() {
    setGoal(null);
    setSpecific(null);
    setPreset('custom');
  }
  return <form onSubmit={event => {
    event.preventDefault();
    if (error) return;
    save(revisePlan(initial, {
      targetMeter: target, memo: memo.trim(), preset, startDate: start, endDate: end, targetDays: days,
      plannedDates: dates, weekdays: scheduled && !specific ? weekdays : undefined,
      lastReflectedAt: review ? new Date().toISOString() : plan.lastReflectedAt,
    }));
  }}>
    <Heading title={review ? '次のチャレンジ設定' : '伸ばしたい項目'} />
    <div className="target-choices">
      {meterKeys.map(k => <button key={k} className="chip" type="button" aria-pressed={target === k}
        onClick={() => setTarget(k)}>
        {meterLabels[k]}{k === weak && <i className="suggestion" title="おすすめ" aria-label="おすすめ" role="img" />}
      </button>)}
    </div>
    <input className="field mt-3" aria-label="目標メモ" maxLength={100} placeholder="BPM85%で通す（任意）"
      value={memo} onChange={e => setMemo(e.target.value)} />
    <Heading title="期間・日程" />
    <div className="scroll-pills">
      {showConcert && <button type="button" className="chip" aria-pressed={untilLive}
        onClick={() => { changePeriod(); setStart(dateKey(today)); setEnd(eve); }}>本番まで</button>}
      {([3, 5, 7, 14] as const).map(n => <button key={n} type="button" className="chip" aria-pressed={preset === n}
        onClick={() => {
          const base = start ? from : today;
          changePeriod(); setPreset(n); setStart(dateKey(base)); setEnd(dateKey(base + n - 1));
        }}>{n}日</button>)}
      <button className="chip" type="button" aria-pressed={preset === 'custom' && !untilLive}
        onClick={() => { setPreset('custom'); document.querySelector<HTMLInputElement>('dialog .date-pair input')?.focus(); }}>日付指定</button>
    </div>
    <div className="date-pair">
      <label>開始日<input className="field" type="date" required value={start}
        onChange={e => { changePeriod(); setStart(e.target.value); }} /></label>
      <label>終了日<input className="field" type="date" required value={end}
        onChange={e => { changePeriod(); setEnd(e.target.value); }} /></label>
    </div>
    {valid && <div className="between my-3">
      <small>{shortDate(start)} 〜 {shortDate(end)} · {span}日間</small>
      {scheduled ? <strong>目標 {days}日</strong> :
        <label>目標 <select className="goal-days" value={days} onChange={e => setGoal(Number(e.target.value))}>
          {Array.from({ length: Math.min(span, 30) }, (_, i) => <option key={i} value={i + 1}>{i + 1}日</option>)}
        </select></label>}
    </div>}
    <button type="button" className="between w-full py-2" aria-expanded={scheduled}
      onClick={() => setScheduled(!scheduled)}>曜日・日を選ぶ <ChevronDown size={17} className={scheduled ? 'rotate-180' : ''} /></button>
    {scheduled && <div className="schedule">
      <div className="weekday-pills">
        {[1, 2, 3, 4, 5, 6, 0].map(w => <button type="button" className="chip" key={w}
          aria-pressed={!specific && weekdays.includes(w)} onClick={() => {
            setSpecific(null);
            setWeekdays(weekdays.includes(w) ? weekdays.filter(d => d !== w) : [...weekdays, w]);
          }}>{'日月火水木金土'[w]}</button>)}
      </div>
      {valid && span <= 60 && <div className="scroll-pills mt-2">
        {Array.from({ length: span }, (_, i) => dateKey(from + i)).map(d =>
          <button key={d} type="button" className="chip" aria-pressed={dates?.includes(d)} onClick={() => {
            setWeekdays([]);
            setSpecific(dates?.includes(d) ? dates.filter(v => v !== d) : [...(dates ?? []), d]);
          }}>{shortDate(d)}</button>)}
      </div>}
    </div>}
    {error && <small role="alert" className="next">{error}</small>}
    <button className="action-pill mt-4" type="submit" disabled={Boolean(error)}>
      {review ? '次のチャレンジをはじめる' : plan.targetMeter ? '変更を保存' : 'この目標ではじめる'}
    </button>
  </form>;
}

export function Challenge({ track, plan, today, concert, save, log, next, switchTo }: {
  track: Track; plan: ChallengePlan; today: number; concert?: string;
  save: (plan: ChallengePlan) => void; log: (meters?: SongMeters) => void;
  next?: Track; switchTo: (track: Track) => void;
}) {
  const [sheet, setSheet] = useState<'edit' | 'review' | null>(null);
  const { startDate, endDate, targetDays, completedDates, targetMeter, memo } = plan;
  const count = completedDates.length;
  const remaining = calendarDay(endDate) - today + 1;
  const starting = calendarDay(startDate) - today;
  const achieved = count >= targetDays;
  const expired = remaining <= 0;
  const due = starting <= 0 && !expired && !achieved && !completedDates.includes(dateKey(today))
    && (!plan.plannedDates || plan.plannedDates.includes(dateKey(today)));
  const title = plan.plannedDates ? '目標 ' + targetDays + '日'
    : plan.preset === 'custom' ? '〜' + shortDate(endDate) + ' チャレンジ' : plan.preset + '日間チャレンジ';
  const review = sheet === 'review';
  return <section className="card challenge">
    <button type="button" className="between w-full" onClick={() => setSheet('edit')}>
      <h2>{title}</h2>
      <span className="count row" aria-live="polite"><span><b>{count}</b> / {targetDays}日</span><Pencil size={14} /></span>
    </button>
    <small className={remaining <= 1 && !achieved ? 'next' : ''}>
      {shortDate(startDate)} 〜 {shortDate(endDate)} · {achieved ? '達成' : expired ? '期限切れ'
        : starting > 0 ? '開始まで' + starting + '日' : 'あと' + remaining + '日'}
    </small>
    {targetDays <= 14 ?
      <div aria-hidden="true" className={'leds' + (targetDays > 10 ? ' dense' : '')}>
        {Array.from({ length: targetDays }, (_, i) => <i key={i} className={i < count ? 'lit' : due && i === count ? 'current' : ''} />)}
      </div> :
      <div className="long-progress" aria-hidden="true">
        <i className={achieved || expired || starting > 0 ? '' : 'running'} style={{ width: Math.min(100, count / targetDays * 100) + '%' }} />
      </div>}
    <div className="row challenge-actions">
      <button className="row goal-row" onClick={() => setSheet('edit')}>
        <i className="rec" />
        <span className="copy">
          <strong>{targetMeter ? meterLabels[targetMeter] : '目標をたてる'}</strong>
          {memo && <small className="truncate" title={memo}>{memo}</small>}
        </span>
        <ChevronRight size={15} />
      </button>
      <button className="action-pill compact" onClick={() => achieved || expired ? setSheet('review') : log()}>
        {achieved ? 'チャレンジを振り返る' : expired ? '期間を振り返る' : <><i className="rec" />記録する</>}
      </button>
    </div>
    <MeterControls plan={plan} meters={track.meters} onChange={log} />
    {sheet && <PracticeSheet title={review ? 'チャレンジの振り返り' : targetMeter ? '目標を編集' : '目標をたてる'}
      close={() => setSheet(null)}>
      {review && <div className="card comparison">
        <div className="between"><strong>{shortDate(startDate)} 〜 {shortDate(endDate)}</strong>
          <small>{count} / {targetDays}日</small></div>
        {memo && <p className="truncate text-sm mt-2">{memo}</p>}
        <MeterControls plan={plan} meters={track.meters} review />
      </div>}
      <PlanEditor plan={plan} today={today} concert={concert} meters={track.meters} review={review}
        save={updated => { save(updated); setSheet(null); returnFromAppHistoryView('quest-sheet'); }} />
      {review && next && <button className="secondary" onClick={() => {
        setSheet(null); returnFromAppHistoryView('quest-sheet'); switchTo(next);
      }}>次は「{next.target.songName}（{next.pct}%）」に切り替える</button>}
    </PracticeSheet>}
  </section>;
}
