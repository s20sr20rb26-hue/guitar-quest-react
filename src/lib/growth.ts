import type { Song } from '@/types';
import type { QuestState, PracticeSession } from './quest';

export const stages = ['未確認', '経験', '低速', '原速', '安定'];
export const relations = { prerequisite: '前提', development: '発展', branch: '派生', related: '関連', pair: '対' };
export type Role = '主' | '習得' | '必須';
export type Skill = { code: string; name: string; category: string; group_name: string; description?: string };
export type Link = {
  song_id: number;
  code: string;
  roles: Role[];
  xp_override: number | null;
  required_level: number | null;
};
export type Edge = {
  src: string;
  dst: string;
  relation: keyof typeof relations;
  source: string;
  weight: number;
  is_active: boolean;
};
type Row = {
  song_id: number;
  title: string;
  artist: string;
  difficulty: number;
  aptitude: number;
  standard_score: number;
  genre: string;
  roots: string;
};
type Stats = {
  skill_level: number;
  confirmed_level: number;
  estimated: boolean;
  total_xp: number;
  experienced_songs: number;
  mastered_songs: number;
  practice_minutes: number;
  last_practiced_at: string | null;
};
export type PracticeRow = {
  id: string;
  song_id: number | null;
  title: string;
  artist: string;
  practiced_at: string;
  duration_min: number;
  memo: string;
  focus: string;
  rating: number;
  codes: string[];
  section: string;
  part: string;
  meters?: PracticeSession['meters'] | null;
  artwork?: string;
  external_id?: string;
  live_id?: string;
};
export type Growth = {
  admin: boolean;
  config: {
    main_xp: number;
    learn_xp: number;
    required_xp: number;
    stable_count: number;
    rates: number[];
    weights: number[];
  };
  skills: Skill[];
  songs: Row[];
  edges: Edge[];
  links: Link[];
  aliases: Record<string, string>;
  stats: Record<string, Stats>;
  history: PracticeRow[];
  showcase: Record<string, string>;
  ratings: {
    song_id: number;
    code: string;
    stage: number;
    earned_xp: number;
    verified_at: string;
    technical_level: number | null;
  }[];
};
export type PracticeDetails = { section: string; part: string; codes: string[]; };
export function toSession(p: PracticeRow): PracticeSession {
  return {
    id: p.id,
    songNo: p.song_id ?? 0,
    songName: p.title,
    artist: p.artist,
    date: p.practiced_at,
    durationMin: p.duration_min,
    focus: p.focus,
    memo: p.memo,
    rating: p.rating,
    artworkUrl: p.artwork,
    externalSongId: p.external_id,
    livePlanId: p.live_id,
    codes: p.codes,
    section: p.section,
    part: p.part,
    meters: p.meters ?? undefined,
    cloud: true,
  };
}

export function catalog(data: Growth): Song[] {
  const names = new Map(data.skills.map((k) => [k.code, k.name]));
  return data.songs.map((s) => {
    const tags = (role: Role) =>
      data.links
        .filter((l) => l.song_id === s.song_id && l.roles.includes(role))
        .map((l) => names.get(l.code))
        .filter(Boolean)
        .join('・');
    return {
      No: s.song_id,
      曲名: s.title,
      アーティスト: s.artist,
      演奏難易度: s.difficulty,
      Lv: s.difficulty,
      エチュード適性: s.aptitude,
      ジャンル定番度: s.standard_score,
      推奨ルート: s.genre,
      ルーツ: s.roots,
      主スキル: tags('主'),
      必須スキル: tags('必須'),
      習得スキル: tags('習得'),
      壁: '',
      次候補: '',
      一言説明: '',
      練習ポイント: '',
      参考動画URL: '',
    };
  });
}

export function resolveSong(songs: Song[], title: string, artist: string) {
  const norm = (text: string) => text.normalize('NFKC').trim().toLowerCase();
  const matches = songs.filter((s) => norm(s.曲名) === norm(title) && norm(s.アーティスト) === norm(artist));
  return matches.length === 1 ? matches[0].No : 0;
}

export const modes = ['ステップアップ', '弱点克服', '得意技強化', '新技術開拓', '復習', 'ライブ対策'] as const;
export type Mode = (typeof modes)[number];
export function recommendations(
  data: Growth,
  state: QuestState,
  songs: Song[],
  mode: Mode,
  focus?: string,
  manual = false,
  includeLearned = false,
) {
  const { stats, links, config } = data;
  const completed = new Set(state.completedSongNos);
  const rehearsed = new Set(state.sessions.map((p) => p.songNo));
  const genres = new Set([
    ...state.favoriteRoutes,
    ...songs.filter((s) => rehearsed.has(s.No)).map((s) => s.推奨ルート),
  ]);
  const live = new Set(
    state.livePlans
      .filter((p) => !p.archivedAt && (!p.date || p.date >= new Date().toLocaleDateString('sv-SE')))
      .flatMap((p) => [...p.songNos, ...p.externalSongs.map((s) => resolveSong(songs, s.title, s.artist))]),
  );
  const liveSkills = new Set(links.filter((l) => live.has(l.song_id)).map((l) => l.code));
  const name = (code: string) => data.skills.find((k) => k.code === code)?.name;
  const practised = (code: string) => Boolean(stats[code]?.experienced_songs || stats[code]?.practice_minutes);
  const strong = (code: string) => Boolean(stats[code]?.confirmed_level || stats[code]?.mastered_songs);
  const knows = (code: string) =>
    strong(code) ||
    (data.skills.some((k) => k.code === code && k.category === 'スタイル') &&
      Boolean(stats[code]?.experienced_songs));
  const beginner = !Object.values(stats).some((s) => s.skill_level > 0);
  const age = (date?: string | null) => (date ? Date.parse(date) : 0);
  return songs
    .flatMap((song) => {
      const all = links.filter((l) => l.song_id === song.No);
      if (focus && !all.some((l) => l.code === focus)) return [];
      const targets = all.filter((l) => l.roles.includes('主') || l.roles.includes('習得'));
      const required = all.filter((l) => l.roles.includes('必須'));
      const learned =
        completed.has(song.No) ||
        (targets.length > 0 &&
          targets.every((l) =>
            data.ratings.some(
              (r) =>
                r.song_id === song.No &&
                r.code === l.code &&
                (r.stage === 4 ||
                  (r.stage === 1 && data.skills.some((k) => k.code === l.code && k.category === 'スタイル'))),
            ),
          ));
      if (learned && mode !== '復習' && !includeLearned) return [];
      const gaps = targets.filter((l) => !knows(l.code));
      const missing = targets.filter((l) => !practised(l.code));
      const weak = all.filter(
        (l) =>
          practised(l.code) &&
          !strong(l.code) &&
          !data.skills.some((k) => k.code === l.code && k.category === 'スタイル'),
      );
      const strengths = all.filter((l) => strong(l.code));
      const relevant = all.filter((l) => liveSkills.has(l.code));
      const last = Math.max(
        0,
        ...all.map((l) => age(stats[l.code]?.last_practiced_at)),
        ...state.sessions.filter((p) => p.songNo === song.No).map((p) => age(p.date)),
      );
      const level = Math.max(0, ...all.map((l) => stats[l.code]?.skill_level ?? 0));
      const difficulty = song.演奏難易度;
      if (mode === '復習' && !learned && (!last || Date.now() - last < 7 * 86400000)) return [];
      if (mode === '弱点克服' && !weak.length) return [];
      if (mode === '得意技強化' && !strengths.length) return [];
      if (mode === '新技術開拓' && !missing.length) return [];
      if (mode === 'ライブ対策' && !relevant.length) return [];
      if (mode === 'ステップアップ' && !focus && !manual && difficulty !== level + 1 && difficulty !== level)
        return [];
      if (beginner && !manual && !focus && mode !== 'ライブ対策' && mode !== '復習' && difficulty > 2) return [];
      const readiness = required.map((l) =>
        Math.max(
          0,
          ...data.ratings
            .filter((r) => r.code === l.code)
            .map((r) => r.stage / (data.skills.find((k) => k.code === l.code)?.category === 'スタイル' ? 1 : 4)),
        ),
      );
      const factors = [
        readiness.length ? readiness.reduce((a, b) => a + b, 0) / readiness.length : 1,
        Math.max(0, 1 - Math.max(0, level - difficulty, difficulty - level - 1) * 0.35),
        gaps.length / Math.max(1, targets.length),
        song.エチュード適性 / 5,
        genres.has(song.推奨ルート) ? 1 : 0,
      ];
      const score = Math.round(factors.reduce((n, v, i) => n + v * config.weights[i], 0));
      const first = (rows: Link[]) => name(rows[0]?.code) || song.主スキル;
      const reason =
        mode === '復習'
          ? last
            ? new Date(last).toLocaleDateString('ja-JP') + 'に練習した技術を復習。'
            : '習得した曲をもう一度。'
          : mode === 'ライブ対策'
            ? 'ライブの曲と共通する「' + first(relevant) + '」を練習できます。'
            : mode === '弱点克服'
              ? '取り組み中の「' + first(weak) + '」を別のフレーズで確認。'
              : mode === '得意技強化'
                ? '安定して弾けた「' + first(strengths) + '」を活かせる曲です。'
                : mode === '新技術開拓'
                  ? '未経験の「' + first(missing) + '」に挑戦できます。'
                  : focus
                    ? '「' + name(focus) + '」の練習に使える曲です。'
                    : level === 0
                      ? '「' + song.主スキル + '」を入門曲から始められます。'
                      : '関連する技術は推定Lv.' +
                        level +
                        '。' +
                        (level < difficulty ? 'ひとつ上の難易度で' : '同じ難易度で') +
                        '「' +
                        first(gaps) +
                        '」を練習できます。';
      const next = targets.some((l) =>
        data.edges.some(
          (e) =>
            e.is_active &&
            e.dst === l.code &&
            strong(e.src) &&
            ['prerequisite', 'development', 'branch'].includes(e.relation),
        ),
      );
      return [{ song, score, reason, last, tags: targets.map((l) => name(l.code)), live: live.has(song.No), next }];
    })
    .sort(
      (a, b) =>
        (mode === '復習' ? a.last - b.last : mode === 'ライブ対策' ? Number(b.live) - Number(a.live) : 0) ||
        b.score - a.score ||
        Number(b.next) - Number(a.next) ||
        b.song.エチュード適性 - a.song.エチュード適性 ||
        a.song.No - b.song.No,
    );
}

export function profileItems(data: Growth, state: QuestState, songs: Song[]) {
  const earned = data.skills.filter((k) => data.stats[k.code]?.experienced_songs);
  const best = earned
    .filter((k) => data.stats[k.code].skill_level > 0)
    .sort(
      (a, b) =>
        data.stats[b.code].confirmed_level - data.stats[a.code].confirmed_level ||
        data.stats[b.code].skill_level - data.stats[a.code].skill_level,
    );
  const active = data.skills.filter(
    (k) =>
      k.category !== 'スタイル' &&
      !data.stats[k.code]?.confirmed_level &&
      (data.stats[k.code]?.practice_minutes || data.stats[k.code]?.experienced_songs),
  );
  const genres = [
    ...new Set([
      ...earned.filter((k) => k.category === 'スタイル').map((k) => k.name),
      ...songs.filter((s) => state.sessions.some((p) => p.songNo === s.No)).map((s) => s.推奨ルート),
    ]),
  ];
  return {
    得意な技術: best
      .slice(0, 3)
      .map((k) => k.name)
      .join('、'),
    習得中: active
      .slice(0, 5)
      .map((k) => k.name)
      .join('、'),
    経験ジャンル: genres.join('、'),
    習得楽曲数: state.completedSongNos.length + '曲',
    最近達成したクエスト: (state.recentQuests ?? [])
      .map((no) => songs.find((s) => s.No === no)?.曲名)
      .filter(Boolean)
      .join('、'),
  };
}
