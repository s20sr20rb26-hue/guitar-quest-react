import { useState } from 'react';
import {
  ArrowUpRight,
  AudioLines,
  ChevronRight,
  Crown,
  Disc3,
  Drum,
  GitFork,
  Guitar,
  List,
  Radar as RadarIcon,
  Search,
  Trophy,
  Zap,
} from 'lucide-react';
import type { Skill, Growth } from '@/lib/growth';
import type { QuestState } from '@/lib/quest';
import type { Song } from '@/types';
import { Heading, NumberCard, Segments, SongInfo } from './SongCard';

const axes = ['ピッキング', '左手', 'コード', 'リズム', 'リード', '表現'];
const groups = [
  ['ピッキング・右手', '基礎'],
  ['フィンガリング・左手'],
  ['コード'],
  ['リズム', 'カッティング'],
  ['リードギター'],
  ['音楽性', '音作り'],
];

function axisLevels(growth: Growth) {
  return groups.map((names, i) =>
    Math.max(
      0,
      ...growth.skills
        .filter((s) => names.includes(s.group_name))
        .map((s) => {
          const stat = growth.stats[s.code];
          // Expression uses confirmed stages rather than inventing a technical level for non-technical skills.
          if (i === 5)
            return Math.max(0, ...growth.ratings.filter((r) => r.code === s.code).map((r) => r.stage * 2));
          return stat?.skill_level ?? 0;
        }),
    ),
  );
}

export function SkillPreview({ growth, open }: { growth: Growth; open: () => void }) {
  const levels = axisLevels(growth);
  const best = levels.indexOf(Math.max(...levels));
  const low = levels.indexOf(Math.min(...levels));
  return <button className="card row analysis-link" onClick={open}>
    <span className="badge"><RadarIcon size={20}/></span>
    <span className="copy">
      <strong>スキル分析 <span className="beta">β</span></strong>
      <small>{levels[best] ? <>強み {axes[best]} · <span className="next">次へ {best === low ? '基礎' : axes[low]}</span></>
        : '経験曲を登録して弱点を見る'}</small>
    </span>
    <ChevronRight size={17}/>
  </button>;
}

function Radar({ growth }: { growth: Growth }) {
  const levels = axisLevels(growth);
  const point = (i: number, r: number) => [
    166 + Math.sin((i * Math.PI) / 3) * r,
    132 - Math.cos((i * Math.PI) / 3) * r,
  ];
  const points = (values: number[]) => values.map((v, i) => point(i, v * 10.7).join(',')).join(' ');
  const best = levels.indexOf(Math.max(...levels));
  const low = levels.indexOf(Math.min(...levels));
  return (
    <figure className="card radar-card">
      <svg
        className="radar"
        role="img"
        aria-label={axes.map((a, i) => a + ' Lv.' + levels[i]).join('、')}
        viewBox="0 0 332 264"
      >
        <defs>
          <linearGradient id="balance" x2="0" y2="1">
            <stop stopColor="#fff" stopOpacity=".36" />
            <stop offset="1" stopColor="#ddd" stopOpacity=".09" />
          </linearGradient>
        </defs>
        <g stroke="#3e3e45" fill="none">
          {[2, 4, 6, 8].map((v) => (
            <polygon key={v} points={points(axes.map(() => v))} />
          ))}
          {axes.map((name, i) => (
            <path key={name} d={'M166 132L' + point(i, 85.6).join(' ')} />
          ))}
        </g>
        <polygon
          points={points(levels)}
          fill="url(#balance)"
          stroke="#f5f5f7"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {axes.map((name, i) => {
          const [x, y] = point(i, levels[i] * 10.7),
            [a, b] = point(i, 110);
          const tx = a + Math.sign(Math.round(a - 166)) * 19;
          return (
            <g key={name}>
              <circle cx={x} cy={y} r="4" fill="white" stroke="#38383e" strokeWidth="1.5" />
              <text x={tx} y={b - 3} textAnchor="middle">
                {name}
              </text>
              <text className="level" x={tx} y={b + 13} textAnchor="middle">
                {'Lv.' + levels[i]}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="radar-caption">
        <div className="center">
          <Crown size={18} />
          <span>強み</span>
          <strong>{levels[best] ? axes[best] : '－'}</strong>
        </div>
        <div className="center next">
          <ArrowUpRight size={19} />
          <span>次へ</span>
          <strong>{best === low ? '基礎' : axes[low]}</strong>
        </div>
      </figcaption>
    </figure>
  );
}

export function SkillRow({
  item,
  growth,
  open,
  doing = false,
}: {
  item: Skill;
  growth: Growth;
  open: () => void;
  doing?: boolean;
}) {
  const level = growth.stats[item.code]?.skill_level ?? 0;
  const Symbol = item.group_name === 'リズム' ? Drum : item.group_name === 'カッティング' ? AudioLines : Guitar;
  const technical = item.category === '演奏技術';
  const stage = Math.max(0, ...growth.ratings.filter((r) => r.code === item.code).map((r) => r.stage));
  return (
    <button className={'row skill' + (doing ? ' doing' : '')} onClick={open}>
      <span className="badge">
        <Symbol size={20} />
      </span>
      <span className="copy">
        <span className="between">
          <strong>{item.name}</strong>
          <span className="level">{technical ? 'Lv.' + level : stage ? '経験あり' : '未経験'}</span>
        </span>
        {technical ? <Segments level={level} /> : <small>{item.category}</small>}
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

function knownSongs(state: QuestState, growth: Growth) {
  return new Set([
    ...state.completedSongNos,
    ...state.sessions.map((s) => s.songNo).filter(Boolean),
    ...growth.ratings.filter((r) => r.stage > 0).map((r) => r.song_id),
  ]);
}

export function Experience({
  songs,
  state,
  growth,
  save,
}: {
  songs: Song[];
  state: QuestState;
  growth: Growth;
  save: (ids: number[]) => void;
}) {
  const [selected, setSelected] = useState(state.experiencedSongNos ?? []);
  const [search, setSearch] = useState('');
  const known = knownSongs(state, growth);
  const matches = songs.filter((s) => (s.曲名 + ' ' + s.アーティスト).toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      <label className="row search">
        <Search size={18} />
        <input
          type="search"
          placeholder="曲名・アーティスト"
          value={search}
          aria-label="経験曲を検索"
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="card listcard">
        {!matches.length && <p className="empty" role="status">該当なし</p>}
        {matches.map((s) => (
          <label className="music" key={s.No}>
            <div className="song">
              <SongInfo song={s} />
            </div>
            <input
              type="checkbox"
              disabled={known.has(s.No)}
              checked={known.has(s.No) || selected.includes(s.No)}
              onChange={(e) =>
                setSelected(e.target.checked ? [...selected, s.No] : selected.filter((n) => n !== s.No))
              }
            />
          </label>
        ))}
      </div>
      <div className="sheet-footer">
        <button className="action-pill" onClick={() => save(selected)}>
          選択した曲を登録
        </button>
      </div>
    </>
  );
}

export function SkillSummary({
  growth,
  state,
  tree,
  open,
}: {
  growth: Growth;
  state: QuestState;
  tree: (list: boolean) => void;
  open: (skill: Skill) => void;
}) {
  const { stats, skills } = growth;
  const learned = (s: Skill) =>
    s.category === '演奏技術'
      ? Boolean(stats[s.code]?.confirmed_level)
      : s.category !== 'スタイル' && stats[s.code]?.mastered_songs >= growth.config.stable_count;
  const practiced = (code: string) => stats[code]?.practice_minutes || stats[code]?.experienced_songs;
  const active = skills
    .filter((s) => s.category !== 'スタイル' && practiced(s.code) && !learned(s))
    .sort((a, b) => (stats[b.code].last_practiced_at ?? '').localeCompare(stats[a.code].last_practiced_at ?? ''));
  const candidates = skills.filter(
    (s) =>
      !practiced(s.code) &&
      s.category === '演奏技術' &&
      growth.links.some((l) => l.code === s.code) &&
      !growth.edges.some(
        (e) => e.is_active && e.dst === s.code && e.relation === 'prerequisite' && !stats[e.src]?.mastered_songs,
      ),
  );
  const next =
    candidates.find((s) => growth.edges.some((e) => e.is_active && e.dst === s.code && practiced(e.src))) ??
    candidates[0];
  const xp = Object.values(stats).reduce((sum, s) => sum + s.total_xp, 0);
  const count = new Set([...knownSongs(state, growth), ...(state.experiencedSongNos ?? [])]).size;
  return (
    <>
      <Radar growth={growth} />
      <NumberCard
        values={[
          ['経験曲', <>{count}<span>曲</span></>, Disc3],
          ['習得', <>{skills.filter(learned).length}<span>種</span></>, Trophy],
          ['累計XP', xp.toLocaleString('ja-JP'), Zap, xp >= 10000],
        ]}
      />
      <button className="card tree-link row" onClick={() => tree(false)}>
        <span className="badge"><GitFork size={20} /></span>
        <strong className="copy">スキルツリー</strong>
        <svg className="mini" viewBox="0 0 115 50" aria-hidden="true">
          <path
            d="M8 25H27Q34 25 34 18V15Q34 8 41 8H104M27 25Q34 25 34 32V35Q34 42 41 42H104"
            stroke="#62626a"
            strokeWidth="1.7"
            fill="none"
          />
          <g fill="#fff">
            <circle cx="8" cy="25" r="5" />
            <circle cx="60" cy="8" r="5" fill="var(--action)" />
            <circle cx="60" cy="42" r="5" />
          </g>
          <circle cx="104" cy="8" r="5" fill="var(--next)" />
          <circle cx="104" cy="42" r="4.5" fill="var(--card)" stroke="#676770" strokeWidth="1.8" />
        </svg>
        <ChevronRight size={17} />
      </button>
      <Heading title="練習中のスキル" action={{ label: 'スキル一覧', icon: List, onClick: () => tree(true) }} />
      <div className="card listcard">
        {active.length ? active.slice(0, 3).map((k) => (
          <SkillRow key={k.code} item={k} growth={growth} doing open={() => open(k)} />
        )) : <p className="empty">練習中のスキルはまだありません</p>}
      </div>
      {next && (
        <>
          <Heading title="次の挑戦" />
          <button className="card row skill next" onClick={() => open(next)}>
            <span className="badge">
              <ArrowUpRight />
            </span>
            <span className="copy">
              <strong>{next.name}</strong>
              <small>{next.group_name}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        </>
      )}
    </>
  );
}
