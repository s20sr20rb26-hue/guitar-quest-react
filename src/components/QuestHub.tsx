import { useState } from 'react';
import { Settings2, X } from 'lucide-react';
import { recommendations, type Mode, type Skill, type Growth } from '@/lib/growth';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import type { Song } from '@/types';
import { Conditions, QuestTab, type QuestTabProps } from './QuestTab';
import { CoursesTab } from './CoursesTab';
import { Album, Heading, QueueButton, Segments, SongCard, SongDetail, Tags, type SongActions } from './SongCard';
import { Experience, SkillSummary } from './SkillSummary';
import { SkillTree } from './SkillTree';
import { PracticeSheet } from './PracticeSheet';
import { GrowthAdmin, type Manage } from './GrowthAdmin';

const tabs = ['クエスト', 'スキル', 'エチュード'];
const modes: [Mode, string][] = [
  ['ステップアップ', 'ステップアップ'],
  ['弱点克服', '弱点'],
  ['新技術開拓', '新技術'],
  ['得意技強化', '得意'],
  ['復習', '復習'],
];
const shades: Record<number, string> = {
  13: '#265249',
  26: '#4a303f',
  88: '#283a5b',
  27: '#443e34',
  4: '#344654',
  1: '#293a48',
  2: '#593e2a',
  89: '#42354f',
};
type Panel = 'options' | 'conditions' | 'tree' | 'list' | 'experience' | 'song' | 'skill';

function Etudes({
  growth,
  songs,
  actions,
  focus,
  clear,
  library,
}: {
  growth: Growth;
  songs: Song[];
  actions: SongActions;
  focus?: Skill;
  clear: () => void;
  library: () => void;
}) {
  const [mode, setMode] = useState<Mode>('ステップアップ');
  const [limit, setLimit] = useState(8);
  const options = recommendations(growth, actions.state, songs, mode, focus?.code);
  const pick = options[0];
  const live = actions.state.livePlans.some((p) => !p.archivedAt && (p.songNos.length || p.externalSongs.length));
  const select = (m: Mode) => {
    setMode(m);
    setLimit(8);
  };
  return (
    <>
      <div className="chips filters" role="group" aria-label="おすすめのカテゴリ">
        {modes.map(([m, label]) => (
          <button key={m} className="chip" aria-pressed={mode === m} onClick={() => select(m)}>
            {label}
          </button>
        ))}
        {live && (
          <button className="chip" aria-pressed={mode === 'ライブ対策'} onClick={() => select('ライブ対策')}>
            ライブ対策
          </button>
        )}
      </div>
      {focus && (
        <button className="chip mb-4" onClick={clear}>
          {focus.name}
          <X size={15} />
        </button>
      )}
      {pick ? (
        <div className="feature card">
          <button className="song" onClick={() => actions.onDetail(pick.song)}>
            <Album song={pick.song} hero />
            <div className="copy">
              <strong>{pick.song.曲名}</strong>
              <small>{pick.song.アーティスト}</small>
              <Segments level={pick.song.Lv} difficulty />
              <Tags song={pick.song} />
            </div>
          </button>
          <div className="between feature-actions">
            <div className="row rating">
              <div className="score">
                <svg className="score-gauge" viewBox="0 0 48 48" fill="none" strokeWidth="3.5" aria-hidden="true">
                  <circle cx="24" cy="24" r="21" stroke="#303036" />
                  <circle
                    cx="24"
                    cy="24"
                    r="21"
                    stroke="currentColor"
                    strokeLinecap="round"
                    pathLength="100"
                    strokeDasharray={pick.score + ' 100'}
                  />
                </svg>
                <strong>
                  {pick.score}
                  <span>%</span>
                </strong>
              </div>
              <small>おすすめ度</small>
            </div>
            <QueueButton song={pick.song} actions={actions} full />
          </div>
        </div>
      ) : (
        <p className="empty">この条件に合う曲はまだありません</p>
      )}
      <Heading title={options.length > 1 ? 'ほかのおすすめ' : ''} link="全曲を見る" onClick={library} />
      {options.slice(1, limit).map((o) => (
        <SongCard key={o.song.No} song={o.song} actions={actions} />
      ))}
      {limit < options.length && (
        <button className="secondary" onClick={() => setLimit(limit + 8)}>
          もっと見る
        </button>
      )}
    </>
  );
}

export function QuestHub(props: QuestTabProps & { library: boolean; manage: Manage }) {
  const { state, growth, songs, library, manage, onTab, onQueue } = props;
  const [view, setView] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [detail, setDetail] = useState<Song>();
  const [skill, setSkill] = useState<Skill>();
  const [focus, setFocus] = useState<Skill>();
  const [admin, setAdmin] = useState(false);
  const current = songs.find((s) => s.No === state.weeklySongNo);
  const suggested =
    current ??
    (growth ? recommendations(growth, state, songs, 'ステップアップ')[0]?.song : undefined) ??
    songs.find((s) => !state.completedSongNos.includes(s.No)) ??
    songs[0];
  const close = () => {
    setPanel(null);
    returnFromAppHistoryView('quest-sheet');
  };
  const changeView = (index: number) => {
    setView(index);
    setAdmin(false);
    window.scrollTo(0, 0);
  };
  const openLibrary = () => {
    close();
    onTab('courses');
  };
  const pick = (song: Song) => {
    if (state.weeklySongNo !== song.No) props.onSetWeeklySong(song.No);
    close();
    if (library) onTab('quest');
    else changeView(0);
  };
  const actions: SongActions = {
    state,
    onQueue,
    onDetail: (s) => {
      setDetail(s);
      setPanel('song');
    },
  };
  const openSkill = (item: Skill) => {
    setSkill(item);
    setPanel('skill');
  };
  const label = {
    options: 'クエストの設定',
    conditions: '条件から選ぶ',
    song: '楽曲詳細',
    experience: '経験曲を登録',
    tree: 'スキルツリー',
    list: 'スキル一覧',
    skill: skill?.name ?? 'スキル',
  };
  if (!suggested) return <p>曲がありません</p>;
  const shade = shades[suggested.No] ?? 'hsl(' + ((suggested.No * 137) % 360) + ' 35% 22%)';
  return (
    <div className="studio" style={{ '--shade': shade } as React.CSSProperties}>
      <div
        className="studio-ambient"
        style={{ background: 'radial-gradient(ellipse 86% 68% at 50% 42%,var(--shade),transparent 95%)' }}
      />
      {library ? (
        <CoursesTab songs={songs} actions={actions} />
      ) : (
        <>
          <div className="tabs" role="tablist" aria-label="クエスト">
            {tabs.map((t, i) => (
              <button key={t} role="tab" aria-selected={i === view && !admin} onClick={() => changeView(i)}>
                <span>{t}</span>
              </button>
            ))}
            {growth?.admin && (
              <button
                style={{ flex: '0 0 36px' }}
                title="スキル管理"
                aria-label="スキル管理"
                aria-pressed={admin}
                onClick={() => setAdmin(!admin)}
              >
                <Settings2 size={18} />
              </button>
            )}
          </div>
          {admin && growth?.admin ? (
            <div className="growth">
              <GrowthAdmin growth={growth} manage={manage} />
            </div>
          ) : (
            <div role="tabpanel" key={view} className="enter">
              {view === 0 && (
                <QuestTab
                  props={props}
                  actions={actions}
                  song={suggested}
                  options={() => setPanel('options')}
                  skill={openSkill}
                  skills={() => changeView(1)}
                />
              )}
              {view !== 0 && !growth && <p className="empty">スキルデータを待っています</p>}
              {view === 1 && growth && (
                <SkillSummary
                  growth={growth}
                  state={state}
                  register={() => setPanel('experience')}
                  tree={(list) => setPanel(list ? 'list' : 'tree')}
                  open={openSkill}
                />
              )}
              {view === 2 && growth && (
                <Etudes
                  growth={growth}
                  songs={songs}
                  actions={actions}
                  focus={focus}
                  clear={() => setFocus(undefined)}
                  library={openLibrary}
                />
              )}
            </div>
          )}
        </>
      )}
      {panel && (
        <PracticeSheet title={label[panel]} close={() => setPanel(null)}>
          {panel === 'song' && detail && (
            <SongDetail
              song={detail}
              state={state}
              growth={growth}
              onPick={() => pick(detail)}
              onChange={openLibrary}
              onLog={() => {
                setPanel(null);
                props.onLogSession(detail);
              }}
              onComplete={() => props.onToggleComplete(detail.No)}
            />
          )}
          {panel === 'options' && (
            <>
              <div className="song">
                <Album song={suggested} />
                <div className="copy">
                  <strong>{suggested.曲名}</strong>
                  <small>{suggested.アーティスト}</small>
                </div>
              </div>
              <button className="action-pill" onClick={openLibrary}>
                別の曲に変更
              </button>
              <button className="secondary" onClick={() => setPanel('conditions')}>
                奏法・ジャンルから選ぶ
              </button>
            </>
          )}
          {panel === 'conditions' && <Conditions props={props} pick={pick} />}
          {panel === 'experience' && growth && (
            <Experience
              state={state}
              growth={growth}
              songs={songs}
              save={(ids) => {
                props.onExperience(ids);
                close();
              }}
            />
          )}
          {(panel === 'tree' || panel === 'list' || panel === 'skill') && growth && growth.skills.length > 0 && (
            <div className="growth">
              <SkillTree
                growth={growth}
                initial={panel === 'skill' ? skill?.code : undefined}
                asList={panel === 'list'}
                onFind={(code) => {
                  setFocus(growth.skills.find((k) => k.code === code));
                  close();
                  changeView(2);
                }}
              />
            </div>
          )}
        </PracticeSheet>
      )}
    </div>
  );
}
