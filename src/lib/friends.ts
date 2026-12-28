import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, withTimeout } from './supabase';

export type FFRelationStatus = 'none' | 'pending_in' | 'pending_out' | 'ff' | 'blocked';
export type Person = { uid: string; displayName: string; handle: string; avatarUrl?: string };
export type Source = { via: 'handle' | 'qr' | 'link'; key_text: string };
export type Preview = Person & { status: FFRelationStatus; requestId?: string };
export type FFRequest = Person & { id: string; via: Source['via']; incoming: boolean };
export type Friends = { me: Person; friends: Person[]; requests: FFRequest[] };
export type FFPage = 'FF' | '申請' | '追加' | 'マイQR' | '読み取る' | Source;
export type Action = 'accept' | 'decline' | 'cancel' | 'remove' | 'block';

export async function ffRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await withTimeout(supabase.rpc('gq_ff_' + name, args));
  if (error) throw error;
  return data as T;
}

export function useFriends(uid?: string) {
  const [graph, setGraph] = useState<Friends>();
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!uid) return;
    const seq = ++sequence.current;
    try {
      const next = await ffRpc<Friends>('list');
      if (next?.me.uid !== uid) throw new Error();
      if (seq !== sequence.current) return;
      setGraph(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
      setFailed(false);
    } catch {
      if (seq === sequence.current) {
        setGraph(undefined);
        setFailed(true);
      }
    }
  }, [uid]);
  useEffect(() => {
    setGraph(undefined);
    setFailed(false);
    if (!uid) return;
    void refresh();
    const channel = supabase.channel('ff:' + uid)
      .on('postgres_changes', { schema: 'public', table: 'gq_ff_signal', event: '*', filter: 'user_id=eq.' + uid },
        () => void refresh())
      .subscribe(status => { if (status === 'SUBSCRIBED') void refresh(); });
    const poll = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    const invalidate = () => { sequence.current++; };
    const resume = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', refresh);
    return () => {
      invalidate();
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', refresh);
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [uid, refresh]);
  return { graph: graph?.me.uid === uid ? graph : undefined, failed, refresh };
}

const base = new URL(import.meta.env.BASE_URL, location.origin);
export const inviteUrl = (token: string) => new URL('ff/' + token, base).href;
export function qrToken(raw: string) {
  const token = raw.slice(-64);
  return /^[0-9a-f]{64}$/.test(token) && raw === inviteUrl(token) ? token : null;
}
export const inviteKey = 'gq.pendingInvite';
// Pages redirects a cold /ff/ navigation via a fragment. The PWA can serve it directly.
export function captureInvite() {
  const path = location.pathname.slice(base.pathname.length);
  const raw = location.hash.startsWith('#ff/') ? location.hash.slice(1) : path;
  if (!raw.startsWith('ff/')) return;
  const token = raw.slice(3);
  sessionStorage.setItem(inviteKey, /^[0-9a-f]{64}$/.test(token) ? token : 'invalid');
  history.replaceState(null, '', base.pathname);
}
