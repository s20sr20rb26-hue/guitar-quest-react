import type { AppTab } from '@/types';

export const practiceTabs = [['practice-live', 'ライブ'], ['quest', 'クエスト']] as const;
export type PracticePage = typeof practiceTabs[number][0];
export type Page = Exclude<AppTab, 'courses'> | 'practice-live' | 'etudes';

export interface Navigation {
  dock: AppTab;
  practice: PracticePage;
}

export const initialNavigation: Navigation = { dock: 'quest', practice: 'practice-live' };

export function dockPage(nav: Navigation, dock = nav.dock): Page {
  if (dock === 'quest') return nav.practice;
  if (dock === 'courses') return 'etudes';
  return dock;
}

export function navigate(nav: Navigation, page: Page): Navigation {
  if (page === 'practice-live' || page === 'quest') return { dock: 'quest', practice: page };
  return { ...nav, dock: page === 'etudes' ? 'courses' : page };
}
