import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, withTimeout } from './supabase';
import type { Growth } from './growth';

export function useGrowth(uid?: string) {
  const [loaded, setLoaded] = useState<{ id: string; data: Growth } | null>(null);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const activeUser = useRef(uid);
  const reload = useCallback(async () => {
    if (!uid || activeUser.current !== uid) return null;
    const request = ++generation.current;
    try {
      const { data, error } = await withTimeout(supabase.rpc('gq_snapshot'));
      if (error || !data?.config || data.songs?.length < 99 || data.owner !== uid) throw error;
      if (request !== generation.current) return null;
      setLoaded({ id: uid, data });
      setFailed(false);
      return data as Growth;
    } catch {
      if (request === generation.current) setFailed(true);
      return null;
    }
  }, [uid]);
  useEffect(() => {
    activeUser.current = uid;
    setLoaded(null);
    setFailed(false);
    void reload();
    const invalidate = () => {
      activeUser.current = undefined;
      generation.current++;
    };
    return invalidate;
  }, [reload, uid]);
  const mutate = useCallback(
    async (name: string, args: Record<string, unknown>) => {
      const { error } = await withTimeout(supabase.rpc(name, args));
      if (error) throw error;
      return reload();
    },
    [reload],
  );
  return { growth: loaded?.id === uid ? (loaded?.data ?? null) : null, failed, reload, mutate };
}
