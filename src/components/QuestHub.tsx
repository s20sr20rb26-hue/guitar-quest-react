import { useState } from 'react';
import { Plus } from 'lucide-react';
import { recommendations, type Mode, type Skill, type Growth } from '@/lib/growth';
import { returnFromAppHistoryView } from '@/lib/appHistory';
import type { Song, RootId } from '@/types';
import { Conditions, QuestTab, type QuestTabProps } from './QuestTab';
import { CoursesTab } from './CoursesTab';
import { Album, Difficulty, Heading, QueueButton, SongDetail, SongInfo, SongList, type SongActions } from './SongCard';
import { Experience, SkillPreview, SkillSummary } from './SkillSummary';
import { SkillTree } from './SkillTree';
import { PracticeSheet } from './PracticeSheet';
import { recommendNextSongs } from '@/lib/quest';
import { LiveForm, LiveList, Ring } from './LiveShared';
import { pastLive, songShade } from '@/lib/challenge';

const modes: [Mode, string][] = [
  ['ステップアップ', 'ステップアップ'],
  ['弱点克服', '弱点'],
  ['新技術開拓', '新技術'],
  ['得意技強化', '得意'],
  ['復習', '復習'],
  ['ライブ対策', 'ライブ対策'],
];
type Panel = 'lives' | 'create' | 'analysis' | 'options' | 'conditions' | 'tree' | 'list' | 'experience' | 'song' | 'skill';

function Recommendations({ growth, songs, actions, today, analysis, library, mode, selectMode }: {
  growth: Growth;
  songs: Song[];
  actions: SongActions;
  today: number;
  analysis: () => void;
  library: () => void;
  mode: Mode;
  selectMode: (mode: Mode) => void;
}) {
  const [limit, setLimit] = useState(8);
  const options = recommendations(growth, actions.state, songs, mode);
  const pick = options[0];
  const live = actions.state.livePlans.some((p) => !pastLive(p,today) && (p.songNos.length || p.externalSongs.length));
  const select = (m: Mode) => {
    selectMode(m);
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
      </div>
      {pick ? (
        <div className="feature card" style={{ '--pick-shade': songShade(String(pick.song.No)) } as React.CSSProperties}>
          <button className="song" onClick={() => actions.onDetail(pick.song)}>
            <Album song={pick.song} hero />
            <div className="copy">
              <strong>{pick.song.title}</strong>
              <small>{pick.song.artist}</small>
              <Difficulty level={pick.song.difficulty}/>
            </div>
            <span className="pick-ring">
              <Ring value={pick.score} label="おすすめ度" />
              <small>おすすめ度</small>
            </span>
          </button>
          <p className="pick-tags">{[pick.song.category,pick.song.主スキル.split('・')[0]].filter(Boolean).join(' · ')}</p>
          <p className="pick-reason">{pick.reason}</p>
          <QueueButton song={pick.song} actions={actions} full />
        </div>
      ) : (
        <p className="card empty">{mode === 'ライブ対策' && !live
          ? '開催前のライブに曲を追加すると、おすすめが表示されます' : 'この条件に合う曲はまだありません'}</p>
      )}
      <SkillPreview growth={growth} state={actions.state} open={analysis}/>
      {options.length > 1 ? (
        <>
          <Heading title="ほかのおすすめ" />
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

export interface HubLaunch {
  startAnalysis?: boolean;
  allSongs?: boolean;
  startRoot?: RootId;
  startDetail?: number;
  startSkill?: string;
}

export function QuestHub(props: QuestTabProps & HubLaunch & { page: 'quest' | 'etudes' }) {
  const { state, growth, songs, page, onTab } = props;
  const [panel, setPanel] = useState<Panel | null>(props.startAnalysis ? 'analysis' : props.startDetail ? 'song' : null);
  const [detailNo, setDetail] = useState(props.startDetail);
  const detail=songs.find(s=>s.No===detailNo);
  const [skill, setSkill] = useState<Skill>();
  const [mode, setMode] = useState<Mode>('ステップアップ');
  const current = songs.find(s => String(s.No) === state.activeQuestSongId);
  const close = () => {
    setPanel(null);
    returnFromAppHistoryView('quest-sheet');
  };
  const openLibrary = () => {
    close();
    onTab('etudes', { allSongs: true });
  };
  const pick = (song: Song) => {
    props.onQuest(song.No, (page === 'etudes' || panel === 'conditions') && song.isEtude ? 'エチュード' : '個人練');
    close();
    onTab('quest');
  };
  const actions: SongActions = {
    state,
    chooseDestination: page === 'etudes',
    onQueue: no => {
      const item = songs.find(s => s.No === no);
      if (item) pick(item);
    },
    onDetail: (s) => {
      setDetail(s.No);
      setPanel('song');
    },
  };
  const openSkill = (item: Skill) => {
    setSkill(item);
    setPanel('skill');
  };
  const label = {
    lives: 'ライブのセトリに追加',
    create: 'ライブを作成',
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
    close();
    onTab('etudes');
  };
  return (
    <div className="studio">
      {page === 'quest' && (
        <QuestTab
          props={props}
          actions={actions}
          etudes={changeSong}
          options={() => setPanel('options')}
          skill={openSkill}
          skills={() => setPanel('analysis')}
        />
      )}
      {page === 'etudes' && (
        <CoursesTab songs={songs} actions={actions} skills={growth?.skills ?? []}
          startRoot={props.startRoot} startSkill={props.startSkill} allSongs={props.allSongs}>
          {growth ? (
            <Recommendations growth={growth} songs={songs} actions={actions} today={props.today}
              analysis={() => setPanel('analysis')} library={openLibrary} mode={mode} selectMode={setMode} />
          ) : <>
            <p className="empty">スキルデータを待っています</p>
            <SongList songs={recommendNextSongs(songs.filter(s => s.isEtude), state)} actions={actions} />
          </>}
        </CoursesTab>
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
              onLive={() => setPanel('lives')}
              onLog={page === 'quest' ? () => {
                setPanel(null);
                props.onLogSession(detail);
              } : undefined}
              onComplete={() => props.onToggleComplete(detail.No)}
            />
          )}
          {panel === 'lives' && detail && <>
            <div className="card song"><SongInfo song={detail} /></div>
            {state.livePlans.length > 0 && <LiveList state={state} songs={songs} today={props.today} adding={detail}
              select={id => { close(); props.onAddToLive(detail, id); }} />}
            <button className="action-pill" onClick={() => setPanel('create')}><Plus size={18} />ライブを作成</button>
          </>}
          {panel === 'create' && detail && <LiveForm save={(title, date) => {
            close();
            props.onCreateLivePlan(title, date, detail);
          }} />}
          {panel === 'options' && (
            <>
              {current && <div className="card song">
                <SongInfo song={current} hero />
              </div>}
              <button className="action-pill" onClick={changeSong}>
                エチュードから曲を選ぶ
              </button>
              <button className="secondary" onClick={openLibrary}>曲名で探す</button>
              {current && <button className="secondary" onClick={() => {
                props.onRemoveQuest(current.No);
                close();
              }}>クエストリストから外す</button>}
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
                state={state}
                growth={growth}
                initial={panel === 'skill' ? skill?.code : undefined}
                asList={panel === 'list'}
                onFind={(code) => {
                  close();
                  onTab('etudes', { startSkill: code });
                }}
              />
            </div>
          )}
        </PracticeSheet>
      )}
    </div>
  );
}
