import type { RootId, SkillAxis } from '../supabase/functions/_shared/genres';
export type { RootId, SkillAxis };
export type PlayPart = 'backing' | 'lead' | 'both';
export type MetaSource = 'curated' | 'lastfm' | 'llm' | 'manual';
export interface SongRecord {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  isEtude: boolean;
  difficulty: number;
  partDifficulty?: {
    backing?: number;
    lead?: number;
  };
  axisRequirements: Partial<Record<SkillAxis, number>>;
  skillIds: string[];
  etudeSuitability: number;
  standardScore: number;
  tuning?: string;
  category: string;
  roots: RootId[];
  rawTags?: string[];
  rootsSource: MetaSource;
  analysisSource: 'curated' | 'llm' | 'manual';
  aiEstimated?: boolean;
  updatedAt: string;
  analysisState: 'ready' | 'pending' | 'partial' | 'unanalysed';
}
export interface ExperiencedSongEntry {
  songId: string;
  part: PlayPart;
  addedAt: string;
}

export interface SongCorrection {
  difficulty?: number;
  roots?: RootId[];
  part?: PlayPart;
  updatedAt: string;
}
export type Song = SongFields & SongRecord;

export interface SongFields {
  No: number;
  曲名: string;
  アーティスト: string;
  演奏難易度: number;
  Lv: number;
  エチュード適性: number;
  ジャンル定番度: number;
  推奨ルート: string;
  ルーツ: string[];
  主スキル: string;
  必須スキル: string;
  習得スキル: string;
  壁: string;
  次候補: string;
  一言説明: string;
  練習ポイント: string;
  参考動画URL: string;
  コメント?: string;
  技術メモ?: string;
}

export type RouteKey =
  | '邦楽ロック'
  | 'J-POP'
  | 'けいおん!'
  | 'アニソン/ボカロ'
  | '洋楽ロック'
  | 'カッティング/ファンク'
  | 'ブルース/R&R'
  | 'R&B/フュージョン'
  | '民謡';

export interface SkillCategory {
  key: string;
  label: string;
  keywords: string[];
}

export interface CourseDefinition {
  id: string;
  title: string;
  badge: string;
  desc: string;
  songs: Song[];
}

export type AppTab = 'timeline' | 'quest' | 'courses' | 'live' | 'history';
