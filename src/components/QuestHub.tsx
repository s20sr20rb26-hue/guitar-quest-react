import { useState } from 'react';
import { BookmarkPlus, Check, Music2, Settings2, X } from 'lucide-react';
import { modes, recommendations, type Mode, type Growth } from '@/lib/growth';
import { QuestTab, type QuestTabProps } from './QuestTab';
import { SongArtwork } from './SongArtwork';
import { SkillTree } from './SkillTree';
import { GrowthAdmin, type Manage } from './GrowthAdmin';

const tabs = ['クエスト', 'スキル', 'エチュード'];
export function QuestHub({ growth, manage, ...props }: QuestTabProps & { growth: Growth | null; manage: Manage }) {
  const { state, songs, onLogSession, onSetWeeklySong } = props;
  const [view, setView] = useState(0);
  const [mode, setMode] = useState<Mode>(modes[0]);
  const [focus, setFocus] = useState('');
  const [admin, setAdmin] = useState(false);
  const [limit, setLimit] = useState(8);
  if (!growth) return <QuestTab {...props} />;
  const options =
    view === 1 || admin
      ? []
      : recommendations(growth, state, songs, view === 0 ? modes[0] : mode, view === 0 ? undefined : focus);
  const live = state.livePlans.some((p) => !p.archivedAt && (p.externalSongs.length || p.songNos.length));
  const pick = (no: number) => {
    if (no !== state.weeklySongNo) onSetWeeklySong(no);
    setView(0);
    window.scrollTo(0, 0);
  };
  const list = (count: number) =>
    options.slice(0, count).map(({ song, score, reason, tags }) => {
      const chosen = song.No === state.weeklySongNo;
      return (
        <article className="g-rec" key={song.No}>
          <div className="flex items-center gap-3">
            <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-raised text-secondary">
              <SongArtwork title={song.曲名} artist={song.アーティスト} />
            </div>
            <div className="min-w-0 flex-1">
              <h3>{song.曲名}</h3>
              <p className="text-sm text-secondary">{song.アーティスト}</p>
            </div>
            <span className="shrink-0 rounded-md bg-raised px-2 py-1 text-sm">Lv.{song.Lv}</span>
          </div>
          <div className="my-3 flex items-center gap-2 text-sm tabular-nums">
            <span>おすすめ度</span>
            <progress max="100" value={score} />
            <b className="text-accent">{score} / 100</b>
          </div>
          <ul className="flex flex-wrap gap-1" aria-label="伸ばせる技術">
            {tags.map((t) => (
              <li key={t} className="rounded-md bg-raised px-2 py-1 text-sm text-secondary">
                {t}
              </li>
            ))}
          </ul>
          <p className="my-3 text-sm leading-relaxed text-secondary">{reason}</p>
          <div className="flex flex-wrap gap-2">
            <button className="g-control primary flex-1" onClick={() => pick(song.No)}>
              {chosen ? <Check size={18} /> : <BookmarkPlus size={18} />}
              {chosen ? '今週の1曲' : 'クエストに追加'}
            </button>
            <button className="g-control" onClick={() => onLogSession(song)}>
              <Music2 size={18} />
              記録
            </button>
          </div>
        </article>
      );
    });
  return (
    <div className="growth mx-auto max-w-3xl">
      <div className="g-tabs">
        {tabs.map((label, i) => (
          <button
            key={label}
            aria-pressed={view === i && !admin}
            onClick={() => {
              setView(i);
              setAdmin(false);
            }}
          >
            {label}
          </button>
        ))}
        {growth.admin && (
          <button aria-label="スキル管理" title="スキル管理" aria-pressed={admin} onClick={() => setAdmin(!admin)}>
            <Settings2 size={19} />
          </button>
        )}
      </div>
      {admin && growth.admin ? (
        <GrowthAdmin growth={growth} manage={manage} />
      ) : (
        <>
          {view === 0 && (
            <>
              {!state.weeklySongNo && options.length > 0 && (
                <section className="mb-6">
                  <h2 className="mb-3">今週のおすすめクエスト</h2>
                  {list(1)}
                </section>
              )}
              <QuestTab
                {...props}
                rank={(choices, user) =>
                  recommendations(growth, user, choices, modes[0], undefined, true).map((v) => v.song)
                }
              />
            </>
          )}
          {view === 1 && (
            <SkillTree
              growth={growth}
              onFind={(code) => {
                setFocus(code);
                setView(2);
                setMode(modes[0]);
                setLimit(8);
                window.scrollTo(0, 0);
              }}
            />
          )}
          {view === 2 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>エチュード</h2>
                <select
                  aria-label="推薦カテゴリ"
                  className="max-w-48"
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value as Mode);
                    setLimit(8);
                  }}
                >
                  {modes
                    .filter((m) => live || m !== 'ライブ対策')
                    .map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                </select>
              </div>
              <div className="my-3 flex flex-wrap items-center gap-2">
                {focus && (
                  <button className="g-control text-accent" onClick={() => setFocus('')}>
                    {growth.skills.find((k) => k.code === focus)?.name}
                    <X size={16} />
                  </button>
                )}
                <span className="text-sm text-muted">{options.length}曲</span>
              </div>
              {options.length === 0 && (
                <p className="my-5 text-secondary">
                  {mode === '復習' ? '復習できる曲はまだありません。' : 'この条件に合う曲はまだありません。'}
                </p>
              )}
              <div className="grid gap-3 md:grid-cols-2">{list(limit)}</div>
              {limit < options.length && (
                <button className="g-control mt-4 w-full" onClick={() => setLimit(limit + 8)}>
                  もっと見る
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
