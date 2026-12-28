export type AppHistoryView =
  | 'quest-sheet'
  | 'practice-log'
  | 'timeline-thread'
  | 'timeline-note-compose'
  | 'live-detail';

export interface AppHistoryState extends Record<string, unknown> {
  guitarQuestView?: AppHistoryView;
}

export function getAppHistoryState(): AppHistoryState {
  const state = window.history.state;
  return state && typeof state === 'object' ? state as AppHistoryState : {};
}

export function pushAppHistoryView(view: AppHistoryView, details: Record<string, unknown> = {}) {
  window.history.pushState(
    { ...getAppHistoryState(), ...details, guitarQuestView: view },
    ''
  );
}

export function replaceAppHistoryView(view: AppHistoryView, details: Record<string, unknown> = {}) {
  window.history.replaceState(
    { ...getAppHistoryState(), ...details, guitarQuestView: view },
    ''
  );
}

export function returnFromAppHistoryView(view: AppHistoryView): boolean {
  if (getAppHistoryState().guitarQuestView !== view) return false;
  window.history.back();
  return true;
}
