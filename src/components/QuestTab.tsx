import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, Clock3, Ellipsis, Guitar, History, Music, Plus, Radar, Zap } from 'lucide-react';
import type { Song, AppTab, ExperiencedSongEntry } from '@/types';
import { SKILL_CATEGORIES } from '@/data/songs';
import { canPlaySong, recommendNextSongs, type PracticeTarget, type QuestState } from '@/lib/quest';
import { recommendations, type Growth, type Skill } from '@/lib/growth';
import { dayNumber, periodXP, practiceWeek, type Assessment } from '@/lib/practiceWeek';
import { supabase, withTimeout } from '@/lib/supabase';
import { Album, Difficulty, Heading, Numbers, SongList, type SongActions } from './SongCard';
import { Challenge } from './Challenge';
import { PracticeSheet } from './PracticeSheet';
import { LiveList, LiveSongDetail, TrackArt } from './LiveShared';
import { defaultPlan, liveCountdown, pastLive, setlist, songTrack, type ChallengePlan, type SongMeters } from '@/lib/challenge';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import { SkillRow } from './SkillSummary';

export interface QuestTabProps {
  songs: Song[];
  state: QuestState;
  growth: Growth | null;
  recording: boolean;
  today: number;
  onToggleComplete: (songNo: number) => void;
  onLogSession: (song: Song) => void;
  startEtudes: boolean;
  onOpenEtudes: () => void;
  onLogTrack: (target: PracticeTarget, meters?: SongMeters) => void;
  onSavePlan: (id: string, plan: ChallengePlan) => void;
  onLive: (liveId: string | null, song?: string) => void;
  onManageLive: (id?: string) => void;
  onSetFavoriteRoutes: (routes: string[]) => void;
  onEtude: (songNo?: number) => void;
  onWeek: () => void;
  onQueue: (no: number) => void;
  onExperience: (entries: ExperiencedSongEntry[]) => void;
  onTab: (tab: AppTab) => void;
}

export function Conditions({ props, pick }: { props: QuestTabProps; pick: (song: Song) => void }) {
  const { songs, state, growth } = props;
  const current = songs.find((s) => String(s.No) === state.activeSongId);
  const choices = SKILL_CATEGORIES.filter((c) => c.key !== 'all');
  const [tech, setTech] = useState(
    () => choices.find((c) => c.keywords.some((k) => current?.主スキル.includes(k)))?.key,
  );
  const [genre, setGenre] = useState(current?.推奨ルート || state.favoriteRoutes[0] || '');
  const [message, setMessage] = useState('');
  function suggest() {
    const selected = choices.find((c) => c.key === tech);
    if (!selected || !genre) return;
    const list = songs.filter(
      (s) =>
        s.推奨ルート === genre &&
        selected.keywords.some((k) => [s.主スキル, s.必須スキル, s.習得スキル].some((t) => t.includes(k))),
    );
    const user = { ...state, currentGoal: genre, favoriteRoutes: [genre] };
    const options = growth
      ? recommendations(growth, user, list, 'ステップアップ', undefined, true).map((o) => o.song)
      : recommendNextSongs(list, user, list.length).sort(
          (a, b) => Number(canPlaySong(b, state.skillLevels).ok) - Number(canPlaySong(a, state.skillLevels).ok),
        );
    const next = options.find((s) => s.No !== current?.No);
    if (!next) {
      setMessage('この条件に合う別の曲がありません');
      return;
    }
    props.onSetFavoriteRoutes([genre]);
    pick(next);
  }
  return (
    <>
      <Heading title="身につけたい奏法は？" />
      <div className="chips card">
        {choices.map((c) => (
          <button
            key={c.key}
            className="chip"
            aria-pressed={tech === c.key}
            onClick={() => {
              setTech(c.key);
              setMessage('');
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      <Heading title="やりたいジャンルは？" />
      <div className="chips card">
        {[...new Set(songs.map((s) => s.推奨ルート).filter(Boolean))].map((g) => (
          <button
            className="chip"
            key={g}
            aria-pressed={genre === g}
            onClick={() => {
              setGenre(g);
              setMessage('');
            }}
          >
            {g}
          </button>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
      <button className="action-pill" disabled={!genre || !tech} onClick={suggest}>
        この条件で曲を提案
      </button>
    </>
  );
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

function Week({ props }: { props: QuestTabProps }) {
  const { state, today, growth, onWeek } = props;
  const { total, minutes, days } = practiceWeek(state, today);
  const todayMin = minutes[6];
  const maxV = Math.max(45, ...minutes) + 15;
  const height = (min: number) => (min / maxV) * 100 + '%';
  const labels = days.map((d, i) => (i === 6 ? '今日' : '日月火水木金土'[new Date(d * 86400000).getUTCDay()]));
  const area = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    if (props.recording) {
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
  }, [todayMin, props.recording]);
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
                {minutes.filter(Boolean).length}
                <span>/ {days.length}日</span>
              </>,
              CalendarDays,
            ],
            ['獲得XP', <WeekXP growth={growth} today={today} />, Zap],
          ]}
        />
        <figure className="chart" aria-label={minutes.map((v, j) => labels[j] + ' ' + v + '分').join('、')}>
          <div className="plot">
            {minutes.map((v, j) => (
              <div
                className={'bar' + (j === 6 ? ' today' : '')}
                key={j}
                style={{ height: height(v) }}
                title={labels[j] + ' ' + v + '分'}
              />
            ))}
            <div className="goal" style={{ bottom: height(30) }}>
              <span>目標 30m</span>
            </div>
          </div>
          <div className="days">
            {labels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </figure>
      </section>
    </div>
  );
}

export function QuestTab({ props, actions, options, skill, skills, etudes }: {
  props: QuestTabProps;
  actions: SongActions;
  options: () => void;
  skill: (s: Skill) => void;
  skills: () => void;
  etudes: () => void;
}) {
  const { state, growth, songs, today, onLive, onManageLive, onEtude, onLogTrack } = props;
  const [panel, setPanel] = useState<'lives' | 'past' | 'song' | null>(null);
  const navigation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = navigation.current;
    const selected = bar?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (bar && selected) {
      bar.scrollLeft = selected.offsetLeft - (bar.clientWidth - selected.clientWidth) / 2;
    }
  }, [state.activeLiveId, state.activeSongId]);
  const liveMode = state.mode === 'live';
  const live = liveMode ? state.livePlans.find(p => p.id === state.activeLiveId) : undefined;
  const list = live && setlist(live, songs, state);
  const current = songs.find(s => String(s.No) === state.activeSongId);
  const track = liveMode ? list?.tracks.find(t => t.id === state.activeSongId) : current && songTrack(current, state);
  const song = track?.song;
  const related = song ? [
    ...new Set([song.主スキル, song.習得スキル, song.必須スキル].join('・').split('・').filter(Boolean)),
  ] : [];
  const queue = songs.filter(s => state.questQueue?.includes(s.No) && s.No !== song?.No);
  const upcoming = state.livePlans.filter(p => !pastLive(p, today)).sort((a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999'));
  function dismiss() {
    setPanel(null);
    returnFromAppHistoryView('quest-sheet');
  }
  return (
    <>
      <div className="between quest-top">
        <div className="mode-switch" role="group" aria-label="クエストの種類">
          <button aria-pressed={liveMode} onClick={() => {
            if (!liveMode) onLive(upcoming[0]?.id ?? null);
            else setPanel('lives');
          }}>ライブ</button>
          <button aria-pressed={!liveMode} onClick={() => onEtude()}>エチュード</button>
        </div>
        <button className="circle tool" aria-label="クエストの設定" title="クエストの設定"
          onClick={liveMode ? () => setPanel('lives') : options}><Ellipsis size={20} /></button>
      </div>
      {live && <div className="live-switch">
        <button className="chip" onClick={() => setPanel('lives')}>
          <span className="truncate">{live.title}</span> · {liveCountdown(live, today)} <ChevronDown size={14} />
        </button>
        {list && list.tracks.length > 0 && <div className="scroll-pills track-nav" ref={navigation}>
          {list.tracks.map((t, i) => <button key={i} className={'chip ' + list.tone(t)}
            title={t.target.songName} aria-label={String(i + 1) + '曲目 ' + t.target.songName}
            aria-pressed={track === t} onClick={() => onLive(live.id, t.id)}>
            {String(i + 1).padStart(2, '0')}
          </button>)}
        </div>}
      </div>}
      {panel && panel !== 'song' && <PracticeSheet title={panel === 'past' ? '過去のライブから選ぶ' : 'ライブを選ぶ'}
        close={() => setPanel(null)}>
        <LiveList state={state} today={today} songs={songs} pastOnly={panel === 'past'}
          select={id => { dismiss(); onLive(id); }} />
        <button className="secondary" onClick={() => { onManageLive(); }}><Plus size={18} />ライブを作成</button>
        {live && <button className="secondary" onClick={() => { onManageLive(live.id); }}>セットリストを見る</button>}
      </PracticeSheet>}
      {panel === 'song' && track && live && <PracticeSheet title="楽曲詳細" close={() => setPanel(null)}>
        <LiveSongDetail state={state} track={track} linked pick={dismiss}
          log={() => { setPanel(null); onLogTrack(track.target); }}
          change={() => { onManageLive(live.id); }} />
      </PracticeSheet>}
      {track ? <>
        <div className="hero-block">
          <button className="cover" aria-label={track.target.songName + 'の楽曲詳細'}
            onClick={() => liveMode ? setPanel('song') : song && actions.onDetail(song)}>
            {song && !track.target.artworkUrl ? <Album song={song} hero /> : <TrackArt track={track} />}
          </button>
          <h1>{track.target.songName}</h1>
          <div className="artist">{track.target.artist}</div>
          {song && <div className="meta">
            <Difficulty level={song.Lv} />
            <span className="name">{related[0] || song.推奨ルート}</span>
          </div>}
        </div>
        <Challenge key={track.id} track={track} plan={state.challengePlansBySongId[track.id] ?? defaultPlan(today, track.meters)}
          today={today} concert={live && !pastLive(live, today) ? live.date : undefined}
          log={meters => onLogTrack(track.target, meters)}
          save={plan => props.onSavePlan(track.id, plan)}
          next={list?.ranked.find(t => t.id !== track.id && t.pct < 80)}
          switchTo={t => live && onLive(live.id, t.id)} />
      </> : <div className="card quest-empty">
        {liveMode ? live ? <>
          <p>セットリストに曲がありません</p>
          <button className="action-pill" onClick={() => onManageLive(live.id)}>セットリストを開く</button>
        </> : <>
          <p>{upcoming.length ? '連携するライブを選んでください' : '開催前のライブはありません'}</p>
          {upcoming.length > 0 && <button className="secondary" onClick={() => setPanel('lives')}>ライブを選ぶ</button>}
          <button className="action-pill" onClick={() => onManageLive()}><Plus size={18} />ライブを作成</button>
          <button className="secondary" onClick={() => setPanel('past')}>過去のライブから選ぶ</button>
          <button className="secondary" onClick={() => onEtude()}>エチュードに切り替え</button>
        </> : <button className="action-pill" onClick={etudes}>エチュードから曲を選ぶ</button>}
      </div>}
      <Week props={props} />
      {related.length > 0 && (
        <>
          <Heading title="この曲の技術" action={growth ? { label: 'スキルへ', icon: Radar, onClick: skills } : undefined} />
          <div className="card listcard">
            {related.map((name) => {
              const k = growth?.skills.find((s) => s.name === name);
              return k && growth ? (
                <SkillRow key={name} growth={growth} item={k} open={() => skill(k)} />
              ) : (
                <div key={name} className="row skill">
                  <span className="badge"><Guitar size={20} /></span>
                  <span className="copy">{name}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
      {queue.length > 0 && (
        <>
          <Heading title="クエストリスト" action={{ label: '曲ライブラリを開く', icon: Music, onClick: () => props.onTab('courses') }} />
          <SongList songs={queue} actions={actions} />
        </>
      )}
    </>
  );
}
