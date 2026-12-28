import { useState } from 'react';
import { Music, Plus, Settings2, X } from 'lucide-react';
import { recommendations, type Mode, type Skill, type Growth } from '@/lib/growth';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import type { Song } from '@/types';
import { Conditions, QuestTab, type QuestTabProps } from './QuestTab';
import { CoursesTab } from './CoursesTab';
import { Difficulty, Heading, QueueButton, SongDetail, SongInfo, SongList, type SongActions } from './SongCard';
import { Experience, SkillPreview, SkillSummary } from './SkillSummary';
import { SkillTree } from './SkillTree';
import { PracticeSheet } from './PracticeSheet';
import { recommendNextSongs } from '@/lib/quest';
import { Ring } from './LiveShared';
import { songShade } from '@/lib/challenge';
import { GrowthAdmin, type Manage } from './GrowthAdmin';

const tabs = ['クエスト', 'エチュード'];
const modes: [Mode, string][] = [
  ['ステップアップ', 'ステップアップ'],
  ['弱点克服', '弱点'],
  ['新技術開拓', '新技術'],
  ['得意技強化', '得意'],
  ['復習', '復習'],
];
type Panel = 'analysis' | 'options' | 'conditions' | 'tree' | 'list' | 'experience' | 'song' | 'skill';

function Etudes({
  growth,
  songs,
  actions,
  focus,
  clear,
  analysis,
  library,
}: {
  growth: Growth;
  songs: Song[];
  actions: SongActions;
  focus?: Skill;
  clear: () => void;
  analysis: () => void;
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
        <div className="feature card" style={{ '--pick-shade': songShade(String(pick.song.No)) } as React.CSSProperties}>
          <div className="between feature-header">
            <Difficulty level={pick.song.Lv} />
            <div className="row rating">
              <small>おすすめ度</small>
              <Ring value={pick.score} label="おすすめ度" />
            </div>
          </div>
          <button className="song" onClick={() => actions.onDetail(pick.song)}>
            <SongInfo song={pick.song} hero />
          </button>
          <QueueButton song={pick.song} actions={actions} full />
        </div>
      ) : (
        <p className="card empty">この条件に合う曲はまだありません</p>
      )}
      <SkillPreview growth={growth} open={analysis}/>
      {options.length > 1 ? (
        <>
          <Heading title="ほかのおすすめ" action={{ label: '全曲を見る', icon: Music, onClick: library }} />
          <SongList songs={options.slice(1, limit).map((o) => o.song)} actions={actions} />
        </>
      ) : (
        <button className="secondary" onClick={library}>全曲を見る</button>
      )}
      {limit < options.length && (
        <button className="secondary" onClick={() => setLimit(limit + 8)}>
          もっと見る
        </button>
      )}
    </>
  );
}

export function QuestHub(props: QuestTabProps & { library: boolean; startAnalysis: boolean; manage: Manage }) {
  const { state, growth, songs, library, manage, onTab, onQueue } = props;
  const [view, setView] = useState(props.startEtudes ? 1 : 0);
  const [panel, setPanel] = useState<Panel | null>(props.startAnalysis ? 'analysis' : null);
  const [detail, setDetail] = useState<Song>();
  const [skill, setSkill] = useState<Skill>();
  const [focus, setFocus] = useState<Skill>();
  const [admin, setAdmin] = useState(false);
  const current = songs.find(s => String(s.No) === state.activeSongId);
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
    props.onEtude(song.No);
    close();
    if (library) onTab('quest');
    else changeView(0);
  };
  const actions: SongActions = {
    state,
    onQueue: view === 1 && !library ? no => { props.onEtude(no); changeView(0); } : onQueue,
    etudes: view === 1 && !library,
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
    analysis: 'スキル分析',
    options: 'クエストの設定',
    conditions: '条件から選ぶ',
    song: '楽曲詳細',
    experience: '経験曲を登録',
    tree: 'スキルツリー',
    list: 'スキル一覧',
    skill: skill?.name ?? 'スキル',
  };
  const changeSong = () => {
    if (state.mode === 'live' && state.activeLiveId) return props.onManageLive(state.activeLiveId);
    close();
    if (library) props.onOpenEtudes();
    else changeView(1);
  };
  return (
    <div className="studio">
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
                  etudes={() => changeView(1)}
                  options={() => setPanel('options')}
                  skill={openSkill}
                  skills={() => setPanel('analysis')}
                />
              )}
              {view !== 0 && !growth && <p className="empty">スキルデータを待っています</p>}
              {view === 1 && !growth && <SongList songs={recommendNextSongs(songs, state)} actions={actions} />}
              {view === 1 && growth && (
                <Etudes
                  growth={growth}
                  songs={songs}
                  actions={actions}
                  focus={focus}
                  clear={() => setFocus(undefined)}
                  analysis={() => setPanel('analysis')}
                  library={openLibrary}
                />
              )}
            </div>
          )}
        </>
      )}
      {panel && (
        <PracticeSheet title={label[panel]} close={() => setPanel(null)}
          badge={panel === 'analysis' && <span className="beta">β</span>}
          actions={panel === 'analysis' && growth && <button className="circle tool" onClick={() => setPanel('experience')}
            title="経験曲を登録" aria-label="経験曲を登録"><Plus size={18}/></button>}>
          {panel === 'analysis' && (growth ?
            <SkillSummary growth={growth} state={state}
              tree={(list) => setPanel(list ? 'list' : 'tree')} open={openSkill} />
            : <p className="card empty">スキル情報を読み込めません。接続を確認してください。</p>)}
          {panel === 'song' && detail && (
            <SongDetail
              song={detail}
              state={state}
              growth={growth}
              onPick={() => pick(detail)}
              onChange={changeSong}
              onLog={() => {
                setPanel(null);
                props.onLogSession(detail);
              }}
              onComplete={() => props.onToggleComplete(detail.No)}
            />
          )}
          {panel === 'options' && (
            <>
              {current && <div className="card song">
                <SongInfo song={current} hero />
              </div>}
              <button className="action-pill" onClick={changeSong}>
                {current ? "別の曲に変更" : "エチュードから曲を選ぶ"}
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
                setPanel('analysis');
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
                  changeView(1);
                }}
              />
            </div>
          )}
        </PracticeSheet>
      )}
    </div>
  );
}
