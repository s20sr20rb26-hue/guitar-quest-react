import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Clock3, Ellipsis, ListMusic, Plus } from 'lucide-react';
import type { Song } from '@/types';
import type { LivePlan } from '@/lib/quest';
import { liveCountdown, pastLive, setlist, setlistKey, upcomingLive } from '@/lib/challenge';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import { Heading } from './SongCard';
import { LiveForm, LiveList, LiveSongDetail, Ring, SetlistRows } from './LiveShared';
import { PracticeHero, type PracticeActions } from './PracticeHero';
import { PracticeWeek, type WeekProps } from './PracticeWeek';
import { PracticeSheet } from './PracticeSheet';

interface LivePracticeProps extends PracticeActions, WeekProps {
  songs: Song[];
  onSelect: (id: string, song?: string) => void;
  onManage: (id: string) => void;
  onCreate: (title: string, date: string) => void;
  onQuest: () => void;
  onLogLiveSession: (plan: LivePlan) => void;
}

const panels = {
  choose: 'ライブを選ぶ', past: '過去のライブから選ぶ', create: 'ライブを作成',
  menu: 'ライブの設定', song: '楽曲詳細',
};

export function LivePractice(props: LivePracticeProps) {
  const { state, songs, today, onSelect, onManage } = props;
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
  const create = <button className="action-pill" onClick={() => setPanel('create')}>
    <Plus size={18} />ライブを作成
  </button>;
  return <div className="studio live">
    {plan && list ? <>
      <div className="row live-controls">
        <button className="chip" onClick={() => setPanel('choose')} aria-label={plan.title + ' · ' + liveCountdown(plan, today) + '、ライブを切り替える'}>
          <span>{plan.title}</span><span>· {liveCountdown(plan, today)}</span><ChevronDown size={14} />
        </button>
        <button className="circle tool" aria-label="ライブの設定" onClick={() => setPanel('menu')}><Ellipsis size={20} /></button>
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
      </> : <div className="card quest-empty">
        <p role="status">{plan.songNos.length ? '登録した曲の読み込みを待っています' : 'セットリストに曲がありません'}</p>
        <button className="action-pill" onClick={() => onManage(plan.id)}>セトリを管理する</button>
      </div>}
    </> : <div className="card quest-empty">
      <p>開催前のライブはありません</p>
      {create}
      {hasPast && <button className="secondary" onClick={() => setPanel('past')}>過去のライブから選ぶ</button>}
      <button className="secondary" onClick={props.onQuest}>クエストで個人練する</button>
    </div>}
    <PracticeWeek {...props} />
    {plan && list && selected && <>
      <Heading title="セットリスト" action={{ label: 'セトリを管理する', icon: ListMusic, onClick: () => onManage(plan.id) }} />
      <SetlistRows list={list} selectedId={selected.id} select={id => select(plan.id, id)} />
    </>}
    {plan && <button className="secondary" onClick={() => props.onLogLiveSession(plan)}>
      <Clock3 size={17} />ライブ全体の練習を記録
    </button>}
    {panel && <PracticeSheet title={panels[panel]} close={() => setPanel(null)}>
      {(panel === 'choose' || panel === 'past') && <>
        <LiveList state={state} today={today} songs={songs} select={select} pastOnly={panel === 'past'} />
        {create}
      </>}
      {panel === 'create' && <LiveForm save={props.onCreate} />}
      {panel === 'menu' && plan && <>
        <button className="secondary" onClick={() => onManage(plan.id)}><ListMusic size={17}/>ライブ詳細・セトリを編集</button>
        {create}
      </>}
      {panel === 'song' && selected && <LiveSongDetail track={selected} state={state}
        log={() => { setPanel(null); props.onLogTrack(selected.target); }} />}
    </PracticeSheet>}
  </div>;
}
