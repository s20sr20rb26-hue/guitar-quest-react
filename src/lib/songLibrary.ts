import { createContext } from 'react';
import type { Song, SongCorrection, RootId } from '../types';
import type { SongMeters } from './challenge';
import { supabase, withTimeout } from './supabase';
import { resolveSong } from './growth';

export interface LibraryActions {
  register: (title:string,artist:string)=>Promise<number>;
  retry: (song:Song)=>Promise<boolean>;
  correct: (song: Song, correction:SongCorrection, meters?:SongMeters)=>void;
  explore: (root:RootId)=>void;
}
export const LibraryContext = createContext<LibraryActions | null>(null);

export function libraryAccess(songs:Song[], refresh:()=>Promise<unknown>) {
  const analyze = async (songId:number, retry:boolean) => {
    try {
      const {data,error}=await supabase.functions.invoke('analyze-song',{body:{songId,retry}});
      await refresh();
      return !error && data?.state==='ready';
    } catch { return false; }
  };
  return {
    register: async (title:string,artist:string)=>{
      const existing = resolveSong(songs,title,artist);
      if (existing) return existing;
      const {data,error}=await withTimeout(supabase.rpc('gq_register_song',
        {song_title:title.trim(),song_artist:artist.trim()}));
      if (error || !Number.isSafeInteger(data?.id)) throw error ?? Error('Registration failed');
      if (data.created) void analyze(data.id,false);
      await refresh();
      return data.id as number;
    },
    retry:(song:Song)=>analyze(song.No,true),
  };
}
