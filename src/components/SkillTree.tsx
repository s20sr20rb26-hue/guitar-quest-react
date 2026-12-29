import { estimate } from '@/lib/ability';
import type { QuestState } from '@/lib/quest';
import { catalog } from '@/lib/growth';
import { useRef, useState, type PointerEvent } from 'react';
import {
  BadgeCheck,
  Circle,
  GitFork,
  List,
  LocateFixed,
  Minus,
  Plus,
  Sparkles,
  Target,
  TriangleAlert,
} from 'lucide-react';
import { relations, stages, type Growth, type Skill } from '@/lib/growth';
import { Heading, NumberCard, type Metric } from './SongCard';

const states = [
  { text: '習得確認済み', color: '#fff', Icon: BadgeCheck },
  { text: '習得中', color: 'var(--action)', Icon: Target },
  { text: '挑戦推奨', color: 'var(--next)', Icon: Sparkles },
  { text: '未経験', color: '#91959E', Icon: Circle },
  { text: '前提未達', color: '#50545C', Icon: TriangleAlert },
];
const origin = { x: 0, y: 0, z: 1 };
type Point = { x: number; y: number };
function metrics(points: Map<number, Point>) {
  const [a, b = a] = [...points.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
}

export function SkillTree({ growth, state, onFind,initial,asList }: { state:QuestState; growth: Growth; onFind: (id: string) => void; initial?:string;asList?:boolean }) {
  const { skills, stats, ratings, links } = growth;
  const edges = growth.edges.filter((e) => e.is_active).sort((a, b) => b.weight - a.weight);
  const {inferred,seen} = estimate(growth,state,catalog(growth,state.songCorrections));
  const practiced = (code:string)=>seen.has(code);
  const recent = skills
    .filter((k) => practiced(k.code))
    .sort((a, b) => (stats[b.code]?.last_practiced_at ?? '').localeCompare(stats[a.code]?.last_practiced_at ?? ''));
  const [id, setId] = useState(
    () => initial ?? recent.find((k) => !stats[k.code]?.confirmed_level)?.code ?? recent[0]?.code ?? 'SK002',
  );
  const [list, setList] = useState(Boolean(asList));
  const [expanded,setExpanded]=useState(!initial);
  const [more, setMore] = useState(false);
  const [transform, setTransform] = useState(origin);
  const pointers = useRef(new Map<number, Point>());
  const moved = useRef(0);
  const current = skills.find((s) => s.code === id) ?? skills[0];
  const stat = stats[current.code];
  const group = current.group_name;
  const members = skills.filter((k) => k.group_name === group);
  const groups = [...new Set(skills.map((k) => k.group_name))];
  const connected = edges
    .filter((e) => e.src === id || e.dst === id)
    .map((e) => ({
      ...e,
      skill: skills.find((k) => k.code === (id === e.src ? e.dst : e.src))!,
      label: e.dst === id && !['pair', 'related'].includes(e.relation) ? '元の技術' : relations[e.relation],
    }))
    .filter((e) => e.skill);
  const nearby = connected.filter((e) => more || !['related', 'pair'].includes(e.relation));
  const nodes = more ? nearby : (nearby.length ? nearby : connected).slice(0, 4);
  // Two short rows keep the main branches within even a 320px viewport.
  const positions = nodes.map((_, i) => {
    const topCount = Math.ceil(nodes.length / 2);
    const top = i < topCount;
    const col = top ? i : i - topCount;
    return { x: (col - ((top ? topCount : nodes.length - topCount) - 1) / 2) * 144, y: top ? -109 : 109 };
  });
  const contributing = ratings.filter((r) => r.code === id && r.stage > 0);
  const experience=inferred.get(current.code);
  const level=Math.max(stat?.skill_level ?? 0,experience?.level ?? 0);
  const experiencedCount=new Set([...contributing.map(r=>r.song_id),...(experience?.songs ?? [])]).size;
  const stableCount=new Set([...contributing.filter(r=>r.stage===4).map(r=>r.song_id),...(experience?.stable ?? [])]).size;
  const technical = current.category === '演奏技術';
  const metricsForSkill: Metric[] = [
    ['累計XP', (stat?.total_xp ?? 0).toLocaleString('ja-JP'), undefined, stat?.total_xp >= 10000],
    ['経験曲', <>{experiencedCount}<span>曲</span></>],
  ];
  if (current.category !== 'スタイル') {
    metricsForSkill.push(['安定', <>{stableCount}<span>曲</span></>]);
  }
  metricsForSkill.push(['重点練習', <>{Math.floor(stat?.practice_minutes ?? 0)}<span>分</span></>]);
  function status(k: Skill) {
    const s = stats[k.code];
    if (k.category === 'スタイル' && s?.experienced_songs) return { ...states[1], text: '経験あり', color: 'var(--soft)' };
    if (k.category === '演奏技術' ? s?.confirmed_level : s?.mastered_songs >= growth.config.stable_count)
      return states[0];
    if (inferred.get(k.code)?.stable.size) return {...states[0],text:'安定（推定）'};
    if (inferred.has(k.code)) return {...states[1],text:'経験あり',color:'var(--soft)'};
    if (practiced(k.code)) return states[1];
    const parents = edges.filter((e) => e.dst === k.code && e.relation === 'prerequisite');
    if (parents.some((e) => !stats[e.src]?.mastered_songs)) return states[4];
    if (edges.some((e) => e.dst === k.code && practiced(e.src)) || k.code === 'SK001') return states[2];
    return states[3];
  }
  function choose(skill: Skill) {
    setId(skill.code);
    setTransform(origin);
    setMore(false);
  }
  function badge(k: Skill) {
    const { Icon, text, color } = status(k);
    return (
      <span
        className="flex shrink-0 items-center gap-1 text-xs"
        style={{ color: color === '#50545C' ? 'var(--secondary)' : color }}
      >
        <Icon size={14} />
        {text}
      </span>
    );
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const points = pointers.current;
    if (!points.has(e.pointerId)) return;
    const before = metrics(points);
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = metrics(points);
    const dx = after.x - before.x,
      dy = after.y - before.y;
    moved.current += Math.hypot(dx, dy) + Math.abs(after.d - before.d);
    setTransform((t) => ({
      x: t.x + dx,
      y: t.y + dy,
      z: Math.max(0.55, Math.min(2, t.z * (before.d ? after.d / before.d : 1))),
    }));
  }
  function selectView(asList: boolean) {
    setExpanded(true);
    setList(asList);
    setTransform(origin);
  }
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h2>{expanded?'表示':'詳細'}</h2>
        <div className="chips">
          <button className="chip" aria-pressed={expanded&&!list} onClick={() => selectView(false)}>
            <GitFork size={17} />
            ツリー
          </button>
          <button className="chip" aria-pressed={list} onClick={() => selectView(true)}>
            <List size={17} />
            リスト
          </button>
        </div>
      </div>
      {expanded&&<div className="my-3 grid gap-2 sm:grid-cols-2">
        <select
          aria-label="スキル分類"
          value={group}
          onChange={(e) => choose(skills.find((k) => k.group_name === e.target.value)!)}
        >
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        {!list && (
          <select
            aria-label="スキル名"
            value={id}
            onChange={(e) => choose(members.find((k) => k.code === e.target.value)!)}
          >
            {members.map((k) => (
              <option key={k.code} value={k.code}>
                {k.name}
              </option>
            ))}
          </select>
        )}
      </div>}
      {!expanded?null:list ? (
        <div className="card listcard max-h-72 overflow-auto">
          {members.map((k) => (
            <button key={k.code} onClick={() => choose(k)} className="row skill" aria-pressed={k.code === id}>
              <span className="badge"><GitFork size={18} /></span>
              <span className="copy">{k.name}</span>
              {badge(k)}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div
            className="card g-map"
            onPointerDown={(e) => {
              if (!pointers.current.size) moved.current = 0;
              (e.target as Element).setPointerCapture(e.pointerId);
              pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }}
            onPointerMove={move}
            onPointerUp={(e) => pointers.current.delete(e.pointerId)}
            onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
            onClickCapture={(e) => {
              if (moved.current > 6 && e.detail > 0) e.stopPropagation();
            }}
          >
            <div
              className="g-plane"
              style={{
                transform: 'translate(' + transform.x + 'px,' + transform.y + 'px) scale(' + transform.z + ')',
              }}
            >
              <svg className="absolute overflow-visible" aria-hidden="true">
                {nodes.map((edge, i) => {
                  return (
                    <line
                      key={edge.skill.code}
                      x1={0}
                      y1={0}
                      x2={positions[i].x}
                      y2={positions[i].y}
                      stroke={status(edge.skill).color}
                      strokeWidth={1.6}
                      strokeDasharray={['pair', 'related'].includes(edge.relation) ? '4 4' : undefined}
                    />
                  );
                })}
              </svg>
              {[current, ...nodes.map((e) => e.skill)].map((k, i) => {
                return (
                  <button
                    className="g-node"
                    key={k.code}
                    aria-pressed={i === 0}
                    onClick={() => choose(k)}
                    style={{
                      left: i ? positions[i - 1].x : 0,
                      top: i ? positions[i - 1].y : 0,
                    }}
                  >
                    <span>{k.name}</span>
                    {badge(k)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="row mt-2 justify-end">
            {connected.length > 4 || nodes.length < connected.length || more ? (
              <button className="mr-auto min-h-11 text-sm text-secondary" onClick={() => setMore(!more)}>
                {more ? '主要な関係' : '全ての関係'}
              </button>
            ) : null}
            <button
              className="circle tool"
              title="縮小"
              aria-label="縮小"
              onClick={() => setTransform((t) => ({ ...t, z: Math.max(0.55, t.z - 0.15) }))}
            >
              <Minus size={18} />
            </button>
            <button
              className="circle tool"
              title="拡大"
              aria-label="拡大"
              onClick={() => setTransform((t) => ({ ...t, z: Math.min(2, t.z + 0.15) }))}
            >
              <Plus size={18} />
            </button>
            <button
              className="circle tool"
              title="中心に戻る"
              aria-label="中心に戻る"
              onClick={() => setTransform(origin)}
            >
              <LocateFixed size={18} />
            </button>
          </div>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h2>{current.name}</h2>
        {badge(current)}
      </div>
      <p className="my-1 text-sm text-muted">
        {current.category}
        {current.description ? ' / ' + current.description : ''}
      </p>
      {technical && (
        <div className="my-4">
          <div className="flex justify-between text-sm">
            <span>推定 Lv.{level}</span>
            <span>確認済み Lv.{stat?.confirmed_level ?? 0}</span>
          </div>
          <div className="my-2 flex gap-1">
            {Array.from({ length: 8 }, (_, i) => (
              <span
                key={i}
                className="h-2 flex-1 rounded-sm"
                style={{
                  background:
                    i < stat?.confirmed_level
                      ? 'var(--accent)'
                      : i < level
                        ? 'var(--action)'
                        : 'var(--raised)',
                }}
              />
            ))}
          </div>
          {stat?.estimated && <small>曲全体の難易度から推定</small>}
        </div>
      )}
      <NumberCard values={metricsForSkill} />
      <p className="my-3 text-sm text-muted">
        最終練習{' '}
        {stat?.last_practiced_at ? new Date(stat.last_practiced_at).toLocaleDateString('ja-JP') : '記録なし'}
      </p>
      {links.some((l) => l.code === id) ? (
        <button className="action-pill" onClick={() => onFind(id)}>
          この技術を伸ばせる曲を探す
        </button>
      ) : (
        <p className="text-secondary">対応するエチュードは未登録です。</p>
      )}
      {contributing.length > 0 && (
        <>
          <Heading title="習得に貢献した楽曲" />
          <div className="card listcard">
            {contributing.map((r) => (
              <div key={r.song_id} className="row skill">
                <span className="badge"><BadgeCheck size={19} /></span>
                <span className="copy">{growth.songs.find((s) => s.song_id === r.song_id)?.title}</span>
                <small className="shrink-0">{stages[r.stage]} {r.earned_xp} XP</small>
              </div>
            ))}
          </div>
        </>
      )}
      {connected.length > 0 && (
        <>
          <Heading title="関連する技術" />
          <div className="card listcard">
            {connected.map((e) => (
              <button
                key={e.skill.code}
                className="row skill"
                onClick={() => {
                  choose(e.skill);
                  document.querySelector('.studio-dialog .sheet')?.scrollTo(0, 0);
                }}
              >
                <span className="badge"><GitFork size={18} /></span>
                <span className="copy">
                  <small>{e.dst === id && e.relation === 'prerequisite' ? '前提' : e.label}</small>
                  {e.skill.name}
                </span>
                {badge(e.skill)}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
