import { defaultPlan, type ChallengePlan, type SongMeters, type Track } from '@/lib/challenge';
import type { PracticeTarget, QuestState } from '@/lib/quest';
import { Album, Difficulty } from './SongCard';
import { Challenge } from './Challenge';
import { TrackArt } from './LiveShared';

export interface PracticeActions {
  state: QuestState;
  today: number;
  onLogTrack: (target: PracticeTarget, meters?: SongMeters) => void;
  onSavePlan: (id: string, plan: ChallengePlan) => void;
}

export function PracticeHero({ track, actions, detail, concert, next, switchTo }: {
  track: Track;
  actions: PracticeActions;
  detail: () => void;
  concert?: string;
  next?: Track;
  switchTo?: (track: Track) => void;
}) {
  const { song, target, id, meters } = track;
  const { state, today, onLogTrack, onSavePlan } = actions;
  const skill = song && (song.主スキル || song.習得スキル || song.必須スキル).split('・')[0];
  return <>
    <div className="hero-block" key={id}>
      <button className="cover" aria-label={target.songName + 'の楽曲詳細'} onClick={detail}>
        {song && !target.artworkUrl ? <Album song={song} hero /> : <TrackArt track={track} />}
      </button>
      <h1>{target.songName}</h1>
      <div className="artist">{target.artist}</div>
      {song && (song.analysisState === 'ready' || state.songCorrections?.[id]?.difficulty) &&
        <div className="meta">
          <Difficulty level={song.Lv} />
          <span className="name">{skill || song.推奨ルート}</span>
        </div>}
    </div>
    <Challenge key={'challenge-' + id} track={track}
      plan={state.challengePlansBySongId[id] ?? defaultPlan(today, meters)}
      today={today} concert={concert} next={next} switchTo={switchTo}
      log={values => onLogTrack(target, values)}
      save={plan => onSavePlan(id, plan)} />
  </>;
}
