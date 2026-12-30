import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Clock3, Ellipsis, Guitar, History, Music, Radar, Zap } from 'lucide-react';
import type { Song, AppTab, ExperiencedSongEntry } from '@/types';
import { SKILL_CATEGORIES } from '@/data/songs';
import { canPlaySong, recommendNextSongs, type QuestOrigin } from '@/lib/quest';
import { recommendations, type Growth, type Skill } from '@/lib/growth';
import { dayNumber, periodXP, practiceWeek, type Assessment } from '@/lib/practiceWeek';
import { supabase, withTimeout } from '@/lib/supabase';
import { Album, Heading, Numbers, type SongActions } from './SongCard';
import { PracticeHero, type PracticeActions } from './PracticeHero';
import { songTrack } from '@/lib/challenge';
import { SkillRow } from './SkillSummary';

export interface QuestTabProps extends PracticeActions {
  songs: Song[];
  growth: Growth | null;
  recording: boolean;
  onToggleComplete: (songNo: number) => void;
  onLogSession: (song: Song) => void;
  startEtudes: boolean;
  onAddToLive: (song: Song, liveId: string) => void;
  onCreateLivePlan: (title: string, date: string, song: Song) => void;
  onSetFavoriteRoutes: (routes: string[]) => void;
  onQuest: (songNo: number, origin: QuestOrigin) => void;
  onRemoveQuest: (songNo: number) => void;
  onWeek: () => void;
  onExperience: (entries: ExperiencedSongEntry[]) => void;
  onTab: (tab: AppTab) => void;
}

export function Conditions({ props, pick }: { props: QuestTabProps; pick: (song: Song) => void }) {
  const { songs, state, growth } = props;
  const current = songs.find((s) => String(s.No) === state.activeQuestSongId);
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
  const { total, minutes, days, activeDays } = practiceWeek(state, today);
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
                {activeDays}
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
  const { state, growth, songs } = props;
  const queue = state.quests.flatMap(entry => {
    const song = songs.find(s => s.No === entry.songNo);
    return song ? [{ ...entry, song }] : [];
  });
  const current = queue.find(q => q.song.id === state.activeQuestSongId);
  const song = current?.song;
  const related = song ? [
    ...new Set([song.主スキル, song.習得スキル, song.必須スキル].join('・').split('・').filter(Boolean)),
  ] : [];
  const library = () => props.onTab('courses');
  return (
    <>
      {current && song ? <>
        <div className="between quest-top">
          <small className="quest-origin">{current.origin}</small>
          <button className="circle tool" aria-label="クエストの設定" title="クエストの設定"
            onClick={options}><Ellipsis size={20} /></button>
        </div>
        <PracticeHero actions={props} track={songTrack(song, state)} detail={() => actions.onDetail(song)} />
      </> : state.quests.length > 0 ? (
        <p className="card empty" role="status">登録した曲の読み込みを待っています</p>
      ) : <div className="card quest-empty">
        <button className="action-pill" onClick={etudes}>エチュードから曲を選ぶ</button>
        <button className="secondary" onClick={library}>曲ライブラリから追加</button>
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
          <Heading title="クエストリスト" action={{ label: '曲ライブラリを開く', icon: Music, onClick: library }} />
          <div className="card listcard">
            {queue.map(item => <button key={item.songNo} className="row skill quest-item"
              aria-pressed={item === current}
              onClick={() => { props.onQuest(item.songNo, item.origin); window.scrollTo(0, 0); }}>
              <Album song={item.song} />
              <span className="copy">
                <strong>{item.song.曲名}</strong><small>{item.song.アーティスト}</small>
              </span>
              <small className="quest-origin">{item.origin}</small>
            </button>)}
          </div>
        </>
      )}
    </>
  );
}
