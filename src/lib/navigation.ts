import type { AppTab } from '@/types';

export const topTabs = {
  quest: [['practice-live', 'ライブ'], ['quest', 'クエスト']],
  courses: [['etudes', 'エチュード'], ['courses', '曲']],
} as const;

export type PracticePage = typeof topTabs.quest[number][0];
export type MusicPage = typeof topTabs.courses[number][0];
export type Page = AppTab | PracticePage | MusicPage;

export interface Navigation {
  dock: AppTab;
  practice: PracticePage;
  music: MusicPage;
}

export const initialNavigation: Navigation = { dock: 'quest', practice: 'practice-live', music: 'etudes' };

// Each dock remembers its own top tab. Cross-screen links always specify the destination.
export function dockPage(nav: Navigation, dock = nav.dock): Page {
  if (dock === 'quest') return nav.practice;
  if (dock === 'courses') return nav.music;
  return dock;
}

export function navigate(nav: Navigation, page: Page): Navigation {
  if (page === 'practice-live' || page === 'quest') return { ...nav, dock: 'quest', practice: page };
  if (page === 'etudes' || page === 'courses') return { ...nav, dock: 'courses', music: page };
  return { ...nav, dock: page };
}
