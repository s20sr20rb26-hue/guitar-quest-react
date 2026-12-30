import { LibraryContext, libraryAccess, type LibraryActions } from '@/lib/songLibrary';
import { experienceEntries } from '@/lib/ability';
import type { RootId } from '@/types';
import { lazy, Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { Bell, Download, Flag, Guitar, History, House, Music, MoreVertical, RefreshCw, Share2, Users, Volume2 } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import type { Session } from '@supabase/supabase-js';
import type { Song, AppTab } from '@/types';
import { INITIAL_SONGS } from '@/data/songs';
import {
  loadState, importPracticeDays,
  saveState,
  legacyAvailable, claimLegacy,
  getServiceFromUrl,
  createLivePlan,
  type QuestState,
  type PracticeSession,
  type LivePlan,
  type ExternalSong,
  type PracticeTarget,
} from '@/lib/quest';
import { StatsBar } from '@/components/StatsBar';
import { QuestHub } from '@/components/QuestHub';
import { useGrowth } from '@/lib/useGrowth';
import { catalog, toSession, resolveSong, profileItems, type PracticeDetails } from '@/lib/growth';
import { useFriends, inviteKey, type FFPage } from '@/lib/friends';
import { PracticeSheet, SheetHeader, WeekHistory } from '@/components/PracticeSheet';
import { appendSong, chooseQuest, dateKey, emptyMeters, forgetPractice, latestMeters, pastLive, reconcileTracks,
  recordPractice, removeQuest, selectLive, setlist, songId, songShade, upcomingLive, type SongMeters } from '@/lib/challenge';
import type { PracticeActions } from '@/components/PracticeHero';
import { dayNumber } from '@/lib/practiceWeek';
import { LogSessionModal } from '@/components/LogSessionModal';
import { AuthScreen } from '@/components/AuthScreen';
import { PasswordResetScreen } from '@/components/PasswordResetScreen';
import { ProfileModal } from '@/components/ProfileModal';
import { supabase, withTimeout } from '@/lib/supabase';
import {
  getAppHistoryState,
  pushAppHistoryView,
  replaceAppHistoryView,
  returnFromAppHistoryView,
} from '@/lib/appHistory';
import {
  deleteProfileAvatar,
  getProfile,
  updateProfile,
  uploadProfileAvatar,
  type Profile,
} from '@/lib/social';

const FriendsSheet = lazy(() => import('@/components/FriendsSheet').then(m => ({ default: m.FriendsSheet })));
const HistoryTab = lazy(() => import('@/components/HistoryTab').then(m => ({ default: m.HistoryTab })));
const LiveTab = lazy(() => import('@/components/LiveTab').then(m => ({ default: m.LiveTab })));
const TimelineTab = lazy(() => import('@/components/TimelineTab').then(m => ({ default: m.TimelineTab })));

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type NavigatorWithStandalone = Navigator & { standalone?: boolean };

function App() {
  const [local, setState] = useState<QuestState>(() => loadState('signed-out'));
  const [owner,setOwner]=useState('');
  const [legacy,setLegacy]=useState(false);
  const [startAnalysis, setStartAnalysis] = useState(false);
  const [friendsPage, setFriendsPage] = useState<FFPage | null>(null);
  const [tab, setTab] = useState<AppTab>('quest');
  const [sourceRoot, setSourceRoot] = useState<RootId>();
  const [questKey, setQuestKey] = useState(0);
  const [startEtudes, setStartEtudes] = useState(false);
  const [detailSong, setDetailSong] = useState<number>();
  const [panel,setPanel]=useState<'week'|'notice'|null>(null);
  const [today,setToday]=useState(()=>dayNumber(new Date()));
  useEffect(()=>{
    const refresh=()=>setToday(dayNumber(new Date()));
    const timer=window.setInterval(refresh,60000);
    window.addEventListener('focus',refresh);
    return ()=>{ window.clearInterval(timer); window.removeEventListener('focus',refresh); };
  },[]);
  const [logTarget, setLogTarget] = useState<PracticeTarget | null>(null);
  const [authSession, setAuthSession] = useState<Session | null>(null);
  const uid=authSession?.user.id;
  const { graph, failed: ffFailed, refresh: refreshFriends } = useFriends(uid);
  const {growth,failed,reload,mutate}=useGrowth(uid);
  const SONGS=useMemo(()=>growth?catalog(growth,local.songCorrections):INITIAL_SONGS,[growth,local.songCorrections]);
  const access=useMemo(()=>libraryAccess(SONGS,reload),[SONGS,reload]);
  const state=useMemo(()=>{
    if(!growth) return {...local, songMetersBySongId:latestMeters(local.songMetersBySongId,local.sessions,local.editedMeters,SONGS)};
    const cloud=growth.history.map(toSession);
    const ids=new Set(cloud.map(s=>s.id));
    const sessions = [...cloud,...local.sessions.filter(s=>!ids.has(s.id))];
    return {...local, sessions, songMetersBySongId: latestMeters(local.songMetersBySongId,sessions,local.editedMeters,SONGS),
      // Previous manual points stay in local storage. Never convert them to XP.
      skillLevels:Object.fromEntries(growth.skills.map(k=>[k.name,
        k.category==='演奏技術'?growth.stats[k.code]?.skill_level??0:
          Number(growth.ratings.some(r=>r.code===k.code && r.stage>=(k.category==='スタイル'?1:3)))]))};
  },[growth,local,SONGS]);
  const metersBySong = state.songMetersBySongId;
  const chooseLive = useCallback((prev: QuestState, id?: string, song?: string) =>
    selectLive(prev, SONGS, today, id, song, metersBySong), [SONGS, today, metersBySong]);
  const [authLoading, setAuthLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState('');
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [timelineThreadOpen, setTimelineThreadOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [timelineRefreshToken, setTimelineRefreshToken] = useState(0);
  const [timelineRefreshing, setTimelineRefreshing] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosDevice, setIsIosDevice] = useState(false);
  useEffect(()=>{
    setOwner(uid??'');
    const view = getAppHistoryState();
    const liveId = view.guitarQuestView === 'live-detail' ? view.livePlanId : null;
    const saved = uid ? loadState(uid) : null;
    const resume = saved?.livePlans.find(p => p.id === liveId);
    if (saved && liveId) window.history.replaceState({ ...view, guitarQuestView: undefined, livePlanId: undefined }, '');
    if (saved) {
      const active = saved.livePlans.find(p => p.id === saved.activeLiveId);
      const plan = resume ?? (active && !pastLive(active, dayNumber(new Date())) ? active : undefined);
      if (plan?.id !== saved.activeLiveId) saved.activeLiveSongId = null;
      saved.activeLiveId = plan?.id ?? null;
      setState(saved);
    }
    setLegacy(Boolean(uid && legacyAvailable(uid)));
    setLogTarget(null);
    setSourceRoot(undefined);
    setStartEtudes(false);
    setDetailSong(undefined);
    setStartAnalysis(false);
    const token = sessionStorage.getItem(inviteKey);
    setFriendsPage(uid && token ? { via: 'link', key_text: token } : null);
    setShowProfileEditor(false);
    setProfile(null);
    setPanel(null);
    setTab(uid && token ? 'timeline' : resume ? 'live' : 'quest');
    setSaveNotice('');
  },[uid]);
  useEffect(() => {
    if(uid && owner===uid) saveState(local,uid);
  }, [local,uid,owner]);

  useEffect(() => {
    if (growth && uid === owner && local.migratingSongId) {
      setState(prev => importPracticeDays(prev, growth.history.map(toSession), true));
    }
  }, [growth, uid, owner, local.migratingSongId]);

  useEffect(() => {
    if (!uid || owner !== uid) return;
    setState(prev => {
      const synced = reconcileTracks(prev, SONGS);
      if (tab !== 'live') return synced;
      // Do not replace a saved selection while the shared catalog is still loading.
      if (!growth && !failed && Number(synced.activeLiveSongId) > 99) return synced;
      return chooseLive(synced, synced.activeLiveId ?? undefined);
    });
  }, [tab, local.livePlans, SONGS, chooseLive, uid, owner, growth, failed]);

  useEffect(() => {
    const handlePopState = () => {
      const historyState = getAppHistoryState();
      if (historyState.guitarQuestView === 'live-detail' && typeof historyState.livePlanId === 'string'
        && local.livePlans.some(p => p.id === historyState.livePlanId)) {
        const id = historyState.livePlanId;
        window.history.replaceState({ ...historyState, guitarQuestView: undefined, livePlanId: undefined }, '');
        setState(prev => chooseLive(prev, id));
        setTab('live');
      }
      const historyTarget = historyState.practiceTarget;
      if (
        historyState.guitarQuestView === 'practice-log'
        && historyState.owner===uid && !(historyTarget as PracticeTarget)?.edit
        && historyTarget
        && typeof historyTarget === 'object'
        && typeof (historyTarget as PracticeTarget).songName === 'string'
      ) {
        setLogTarget(historyTarget as PracticeTarget);
        return;
      }
      setLogTarget(null);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [uid, chooseLive, local.livePlans]);

  useEffect(() => {
    let mounted = true;
    void withTimeout(supabase.auth.getSession(), 8000)
      .then(({ data, error }) => {
        if (error) throw error;
        if (!mounted) return;
        setAuthSession(data.session);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthSession(null);
        setAuthNotice('セッションを確認できませんでした。もう一度ログインしてください。');
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setAuthSession(nextSession);
      setAuthLoading(false);
      if (nextSession) setAuthNotice('');
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (!nextSession) setProfile(null);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authSession) return;
    let mounted = true;
    void getProfile(authSession.user.id)
      .then((nextProfile) => {
        if (mounted) setProfile(nextProfile);
      })
      .catch(() => {
        if (!mounted) return;
        setProfile({
          id: authSession.user.id,
          username: String(authSession.user.user_metadata.username || authSession.user.email?.split('@')[0] || 'ギタリスト'),
        });
      });
    return () => {
      mounted = false;
    };
  }, [authSession]);

  useEffect(() => {
    if (!saveNotice) return;
    const timer = window.setTimeout(() => setSaveNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [saveNotice]);

  useEffect(() => {
    if (!authSession) return;
    const navigatorWithStandalone = navigator as NavigatorWithStandalone;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigatorWithStandalone.standalone === true;
    const iosDevice = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setIsIosDevice(iosDevice);

    if (standalone) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setShowInstallPrompt(false);
    };
    const timer = window.setTimeout(() => {
      try {
        if (sessionStorage.getItem('guitar-quest-install-prompt-seen') !== '1') {
          setShowInstallPrompt(true);
        }
      } catch {
        setShowInstallPrompt(true);
      }
    }, 900);

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [authSession]);

  const dismissInstallPrompt = useCallback(() => {
    try {
      sessionStorage.setItem('guitar-quest-install-prompt-seen', '1');
    } catch {
      // ignore
    }
    setShowInstallPrompt(false);
  }, []);

  const installApp = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
    dismissInstallPrompt();
  }, [dismissInstallPrompt, installPrompt]);

  const signOut = useCallback(async () => {
    setShowProfileEditor(false);
    sessionStorage.removeItem(inviteKey);
    await supabase.auth.signOut();
    setTab('timeline');
  }, []);

  const saveProfile = useCallback(async (username: string, avatarFile?: File, removeAvatar = false) => {
    if (!authSession) return;
    let avatarUrl = removeAvatar ? undefined : profile?.avatarUrl;
    if (avatarFile) {
      avatarUrl = await uploadProfileAvatar(authSession.user.id, avatarFile);
    }
    const nextProfile = await updateProfile(authSession.user.id, username, avatarUrl);
    setProfile(nextProfile);
    void refreshFriends();
    setTimelineRefreshToken((current) => current + 1);
    if (removeAvatar) {
      await deleteProfileAvatar(authSession.user.id).catch(() => undefined);
    }
  }, [authSession, profile?.avatarUrl, refreshFriends]);

  const toggleComplete = useCallback((songNo: number) => {
    setState((prev) => {
      const completed = new Set(prev.completedSongNos);
      if (completed.has(songNo)) {
        completed.delete(songNo);
      } else {
        completed.add(songNo);
      }
      const recent=(prev.recentQuests??[]).filter(no=>no!==songNo);
      if(completed.has(songNo) && prev.activeQuestSongId===String(songNo)) recent.unshift(songNo);
      return { ...prev, completedSongNos: [...completed], recentQuests:recent.slice(0,3) };
    });
  }, []);

  const setFavoriteRoutes = useCallback((routes: string[]) => {
    setState((prev) => ({
      ...prev,
      favoriteRoutes: routes,
      currentGoal: routes[0] ?? prev.currentGoal,
    }));
  }, []);

  const addLivePlan = (title: string, date: string, song?: Song) => {
    const plan = createLivePlan(title, date);
    if (song) plan.songNos.push(song.No);
    setState(prev => chooseLive({ ...prev, livePlans: [plan, ...prev.livePlans] }, plan.id));
  };

  const updateLivePlan = (patch: Partial<LivePlan>) => {
    setState(prev => ({ ...prev, livePlans: prev.livePlans.map(plan =>
      plan.id === prev.activeLiveId ? { ...plan, ...patch } : plan) }));
  };

  const leaveLive = (id: string, archive: boolean) => {
    const archivedAt = new Date().toISOString();
    setState(prev => {
      const livePlans = archive
        ? prev.livePlans.map(p => p.id === id ? { ...p, archivedAt } : p)
        : prev.livePlans.filter(p => p.id !== id);
      return chooseLive({ ...prev, livePlans });
    });
  };

  const addExternalSong = useCallback((title: string, artist: string, url: string, artworkUrl?: string, album?: string) => {
    if (title.trim() && artist.trim()) void access.register(title,artist)
      .catch(()=>setSaveNotice('ライブに追加しました。曲の分析はライブラリから再試行できます'));
    setState((prev) => {
      if (!prev.activeLiveId) return prev;
      const externalSong: ExternalSong = {
        id: String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8),
        title,
        artist,
        url,
        service: getServiceFromUrl(url),
        artworkUrl,
        album,
      };
      return {
        ...prev,
        livePlans: prev.livePlans.map((plan) =>
          plan.id === prev.activeLiveId
            ? { ...plan, externalSongs: [...plan.externalSongs, externalSong] }
            : plan
        ),
      };
    });
  }, [access]);

  const openPracticeLog = useCallback((target: PracticeTarget) => {
    document.documentElement.style.setProperty('--sheet-origin',window.scrollY+window.innerHeight/2+'px');
    const open=getAppHistoryState().guitarQuestView==='quest-sheet'?replaceAppHistoryView:pushAppHistoryView;
    open('practice-log', { practiceTarget:target.edit?null:target, owner:uid });
    setLogTarget(target);
  }, [uid]);

  const closePracticeLog = useCallback(() => {
    setLogTarget(null);
    returnFromAppHistoryView('practice-log');
  }, []);

  const logSession = useCallback((song: Song) => {
    openPracticeLog({ songNo: song.No, songName: song.曲名, artist: song.アーティスト });
  }, [openPracticeLog]);

  const logLiveSession = useCallback((plan: LivePlan) => {
    openPracticeLog({
      songNo: 0,
      songName: plan.title,
      artist: 'ライブ全体',
      livePlanId: plan.id,
    });
  }, [openPracticeLog]);

  const saveSession = useCallback(
    async (durationMin: number, memo: string, rating: number, focus: string, practiceDate: string,
      details:PracticeDetails,changes:Record<string,number>,id:string,meters?:SongMeters) => {
      if (!logTarget || !authSession) return;
      const target = logTarget;
      const now = target.edit?new Date(target.edit.date):new Date();
      const [year, month, day] = practiceDate.split('-').map(Number);
      const selectedDate = new Date(year, month - 1, day, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
      const recordedAt = Number.isNaN(selectedDate.getTime()) ? now : selectedDate;
      const session: PracticeSession = {
        ...details,
        meters,
        id,
        date: recordedAt.toISOString(),
        songNo: target.songNo || (target.livePlanId || target.edit ? 0 : resolveSong(SONGS,target.songName,target.artist)),
        songName: target.songName,
        artist: target.artist,
        artworkUrl: target.artworkUrl,
        externalSongId: target.externalSongId,
        livePlanId: target.livePlanId,
        durationMin,
        memo,
        rating,
        focus,
      };
      if(growth && (!target.edit || target.edit.cloud)){
        const updated=await mutate('gq_log',{entry:session,stages:changes,editing:Boolean(target.edit)});
        setState(prev => recordPractice(prev, { ...target, songNo: session.songNo }, session, meters));
        closePracticeLog();
        const changesText=(updated?.skills??[]).flatMap(k=>{
          const after=updated?.stats[k.code], before=growth.stats[k.code];
          if(!Object.hasOwnProperty.call(changes,k.code)) return [];
          const xp=(after?.total_xp??0)-(before?.total_xp??0);
          const level=after?.skill_level??0, old=before?.skill_level??0;
          return xp>0||level>old?[k.name+(level>old?'  Lv.'+old+' → Lv.'+level:'')+(xp>0?'  +'+xp+' XP':'')]:[];
        });
        setSaveNotice(!updated ? '保存済み。集計を再読み込みしてください' :
          ['練習記録を非公開で保存しました', ...changesText].join(' · '));
        return;
      }
      if (target.edit?.cloud) throw new Error('再接続してください');
      setState(prev => ({
        ...recordPractice(prev, { ...target, songNo: session.songNo }, session, meters),
        sessions: [session, ...prev.sessions.filter(p => p.id !== id)],
      }));
      closePracticeLog();
      setSaveNotice('この端末に非公開で保存しました');
    },
    [authSession, closePracticeLog, logTarget, growth, mutate, SONGS]
  );

  const deleteSession = useCallback((id: string) => {
    const entry = state.sessions.find(row => row.id === id);
    if (!entry) return;
    function remove() {
      setState(prev => {
        const next = forgetPractice(prev, id);
        const saved = { ...next.songMetersBySongId };
        const key = entry?.meters && songId({ ...entry, artist: entry.artist ?? '' });
        if (key) delete saved[key];
        return { ...next, sessions: prev.sessions.filter(s => s.id !== id),
          songMetersBySongId: latestMeters(saved, state.sessions.filter(s => s.id !== id)) };
      });
    }
    if (entry.cloud) {
      void mutate('gq_remove',{sid:id}).then(remove).catch(() => setSaveNotice('削除に失敗しました'));
    } else remove();
  }, [state.sessions, mutate]);

  const tabs: { key: AppTab; label: string; icon: typeof Flag }[] = [
    { key: 'timeline', label: 'タイムライン', icon: House },
    { key: 'quest', label: 'クエスト', icon: Flag },
    { key: 'courses', label: '曲', icon: Music },
    { key: 'live', label: 'ライブ', icon: Guitar },
    { key: 'history', label: '記録', icon: History },
  ];

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-secondary">
        読み込み中...
      </div>
    );
  }

  if (passwordRecovery && authSession) {
    return <PasswordResetScreen onDone={() => setPasswordRecovery(false)} />;
  }

  if (!authSession) return <AuthScreen initialError={authNotice} />;
  if(owner!==uid) return null;
  const selectedLog=logTarget && !logTarget.songNo && !logTarget.livePlanId && !logTarget.edit
    ? {...logTarget,songNo:resolveSong(SONGS,logTarget.songName,logTarget.artist)}:logTarget;

  const displayName = profile?.username || String(authSession.user.user_metadata.username || authSession.user.email?.split('@')[0] || 'ギタリスト');
  const openTab=(next:AppTab)=>{
    setTab(next);
    if (next === 'quest') setQuestKey(key => key + 1);
    setStartAnalysis(false);
    setSourceRoot(undefined);
    setStartEtudes(false);
    setDetailSong(undefined);
    setSaveNotice('');
    window.scrollTo(0,0);
  };
  const tools:LibraryActions={
    ...access,
    explore(id) {
      returnFromAppHistoryView('quest-sheet');
      openTab('quest');
      setStartEtudes(true);
      setSourceRoot(id);
    },
    correct(song,correction,meters) {
      setState(prev=>({
        ...prev,
        experiencedSongs: experienceEntries(prev).map(e=>e.songId===song.id && correction.part ?
          {...e,part:correction.part} : e),
        songCorrections:{...prev.songCorrections,[song.id]:correction},
        editedMeters:meters?{...prev.editedMeters,[song.id]:{meters,at:correction.updatedAt}}:prev.editedMeters,
      }));
    },
  };
  const studio=tab==='quest'||tab==='courses';
  const logId = selectedLog && songId(selectedLog);
  const currentLive = state.livePlans.find(p => p.id === state.activeLiveId && !pastLive(p, today))
    ?? upcomingLive(state.livePlans, today);
  const liveTask = currentLive && setlist(currentLive, SONGS, state).ranked.find(t => t.pct < 80);
  const taskId = [today, state.activeQuestSongId, currentLive?.id, liveTask?.id].join(':');
  const activePlan = state.activeQuestSongId && state.challengePlansBySongId[state.activeQuestSongId];
  const practiced = activePlan && activePlan.completedDates.includes(dateKey(today));
  const taskRead = practiced || state.lastTaskSeen === taskId;
  const practice: PracticeActions = {
    state, today,
    onLogTrack: (target, meters) => openPracticeLog({ ...target, draftMeters: meters }),
    onSavePlan: (id, plan) => setState(prev => ({
      ...prev, migratingSongId: prev.migratingSongId === id ? undefined : prev.migratingSongId,
      challengePlansBySongId: { ...prev.challengePlansBySongId, [id]: plan },
    })),
  };
  const selectConcert = (id: string, song?: string) => setState(prev => chooseLive(prev, id, song));
  const openLive = (id: string, song?: string) => {
    selectConcert(id, song);
    openTab('live');
  };
  const openSong = (no: number) => {
    const entry = state.quests.find(q => q.songNo === no);
    openTab('quest');
    if (entry) setState(prev => chooseQuest(prev, no, entry.origin, today, metersBySong));
    else setDetailSong(no);
  };
  const openAttachment = (label: string) => {
    const plan = state.livePlans.find(p => 'ライブ · ' + p.title === label);
    const song = SONGS.find(s => s.曲名 + ' · ' + s.アーティスト === label);
    if (!plan && !song) return;
    if (timelineThreadOpen) returnFromAppHistoryView('timeline-thread');
    if (plan) openLive(plan.id);
    else if (song) openSong(song.No);
  };
  const navItems = tabs.map(({ key, label, icon: Icon }) => (
    <button
      key={key}
      type="button"
      className={'nav-'+key}
      aria-label={key==='courses'?'曲ライブラリ':label}
      title={key==='courses'?'曲ライブラリ':label}
      onClick={() => openTab(key)}
      aria-current={tab === key ? 'page' : undefined}
    >
      <Icon size={22} strokeWidth={1.85} aria-hidden="true" />
      {key==='live' && <Volume2 className="sound" aria-hidden="true" size={17}/>}
      <span>{label}</span>
    </button>
  ));
  const focusedViewOpen = tab === 'timeline' && timelineThreadOpen;

  return (
    <LibraryContext.Provider value={tools}>
    <div className={'app-shell min-h-screen bg-canvas text-primary studio-screen' + (tab === 'quest' ? ' quest-page' : ' sub-page')}
      style={{ '--shade': songShade(tab === 'live' ? state.activeLiveSongId : state.activeQuestSongId) } as React.CSSProperties}>
      <div className={'relative app-surface'+(selectedLog?' logging':'')}>
        <div className="studio-ambient" aria-hidden="true" />
        {!focusedViewOpen && (
          <header className="app-header pt-safe relative">
            <div className="app-toolbar">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-canvas">
                  <Guitar size={20} />
                </span>
                <h1 className="app-name">Guitar Quest</h1>
              </div>
              <nav className="desktop-nav" aria-label="メイン">{navItems}</nav>
              <div className="flex shrink-0 items-center">
                {(studio || tab === 'live') && <button className={'app-action task-bell'+(taskRead?'':' unread')} title="通知"
                  aria-label={taskRead?'通知':'通知、未読あり'} onClick={()=>{
                    setState(prev=>({...prev,lastTaskSeen:taskId}));
                    setPanel('notice');
                  }}><Bell size={21}/></button>}
                {tab === 'timeline' && <>
                  <button className="ff-link" aria-label={'FF管理' + (graph?.requests.some(r => r.incoming) ? '、受信申請あり' : '')}
                    title="FF管理" onClick={() => setFriendsPage('FF')}>
                    <Users size={15}/>FF{graph ? ' ' + graph.friends.length : '内'}
                    {graph?.requests.some(r => r.incoming) && <i className="ff-dot"/>}
                  </button>
                  <button
                    type="button"
                    onClick={() => { void refreshFriends(); setTimelineRefreshToken(value => value + 1); }}
                    disabled={timelineRefreshing}
                    className="app-action"
                    aria-label="タイムラインを更新"
                    title="タイムラインを更新"
                  >
                    <RefreshCw size={20} className={timelineRefreshing ? 'motion-safe:animate-spin' : ''} />
                  </button>
                </>}
                <button
                  type="button"
                  onClick={() => setShowProfileEditor(true)}
                  className="app-action -mr-1.5"
                  aria-label="プロフィールを編集"
                  title="プロフィールを編集"
                  aria-haspopup="dialog"
                >
                  <Avatar username={displayName} url={profile?.avatarUrl} size={32} />
                </button>
              </div>
            </div>
          </header>
        )}

        <main className={tab === 'timeline' ? 'timeline-main' : 'studio-main' + (tab === 'history' ? ' studio records' : '')}>
          {legacy && !focusedViewOpen && <section className="growth mx-auto mb-3 max-w-xl bg-surface p-4">
            <h3>この端末の旧データを引き継ぎますか？</h3>
            <p className="my-2 text-sm text-secondary">以前の記録とクエストが自分のものなら、{displayName} の端末データに追加できます。自動投稿はありません。</p>
            <div className="g-options">{[true,false].map(accept=><button key={String(accept)} onClick={()=>{
              try {setState(claimLegacy(owner,accept));setLegacy(false);} catch {setSaveNotice('引き継ぎに失敗しました');}
            }}>{accept?'自分のデータを引き継ぐ':'引き継がない'}</button>)}</div>
          </section>}
          {failed && (tab==='quest'||tab==='history') && <div className="growth mx-auto mb-3 max-w-xl flex items-center gap-2 text-sm text-secondary" role="status">スキル情報を取得できませんでした。
            <button className="g-control" onClick={()=>void reload()}>再試行</button></div>}
          <Suspense fallback={<p className="empty" role="status">読み込み中…</p>}>
          {tab === 'history' && (
            <div className="mb-4 sm:mb-5">
              <StatsBar songs={SONGS} state={state} growth={growth} onAnalysis={() => {
                openTab('quest'); setStartEtudes(true); setStartAnalysis(true);
              }} />
            </div>
          )}

          {tab === 'timeline' && (
            <TimelineTab
              currentUserId={authSession.user.id}
              refreshToken={timelineRefreshToken}
              onRefreshingChange={setTimelineRefreshing}
              onThreadViewChange={setTimelineThreadOpen}
              key={authSession.user.id}
              graph={graph}
              onFriends={setFriendsPage}
              onAttachment={openAttachment}
              attachments={[
                ...state.livePlans.map(p => 'ライブ · ' + p.title),
                ...SONGS.map(song => song.曲名 + ' · ' + song.アーティスト),
              ].filter(label => label.length <= 200)}
            />
          )}

          {studio && (
            <QuestHub
              key={tab + questKey}
              startRoot={sourceRoot}
              recording={Boolean(selectedLog)}
              library={tab==='courses'}
              {...practice}
              onTab={openTab}
              startDetail={detailSong}
              onWeek={()=>setPanel('week')}
              onQuest={(no, origin) => setState(prev => chooseQuest(prev, no, origin, today, metersBySong))}
              onRemoveQuest={no => setState(prev => removeQuest(prev, no, today, metersBySong))}
              onCreateLivePlan={(title, date, song) => { addLivePlan(title, date, song); openTab('live'); }}
              onAddToLive={(song, id) => {
                setState(prev => {
                  const livePlans = prev.livePlans.map(plan =>
                    plan.id !== id || setlist(plan, SONGS, prev).tracks.some(t => t.id === song.id)
                      ? plan : appendSong(plan, song.No));
                  return chooseLive({ ...prev, livePlans }, id, song.id);
                });
                openTab('live');
              }}
              onExperience={entries=>setState(prev=>({...prev,experiencedSongs:entries,
                experiencedSongNos:entries.map(e=>Number(e.songId))}))}
              growth={growth}
              manage={async(action,payload)=>{await mutate('gq_manage',{action,payload});}}
              songs={SONGS}
              onToggleComplete={toggleComplete}
              onLogSession={logSession}
              startEtudes={startEtudes}
              startAnalysis={startAnalysis}
              onSetFavoriteRoutes={setFavoriteRoutes}
            />
          )}
          {tab === 'live' && (
            <LiveTab
              songs={SONGS}
              {...practice}
              onSelect={selectConcert}
              onCreateLivePlan={addLivePlan}
              onUpdateLivePlan={updateLivePlan}
              onArchiveLivePlan={id => leaveLive(id, true)}
              onRestoreLivePlan={() => updateLivePlan({ archivedAt: undefined })}
              onDeleteLivePlan={id => leaveLive(id, false)}
              onAddExternalSong={addExternalSong}
              onLogLiveSession={logLiveSession}
            />
          )}
          {tab === 'history' && <HistoryTab state={state} today={today} onDeleteSession={deleteSession}
            onRecord={openPracticeLog} onOpenLive={openLive} onOpenSong={openSong} songs={SONGS}
            names={Object.fromEntries((growth?.skills??[]).map(s=>[s.code,s.name]))}
            onEdit={p=>openPracticeLog({...p,artist:p.artist??'',edit:p})}/>}
          </Suspense>
        </main>
      </div>

      {panel==='week' && <WeekHistory state={state} close={()=>setPanel(null)}
        openHistory={()=>{returnFromAppHistoryView('quest-sheet');setPanel(null);openTab('history')}}/>}
      {panel==='notice' && <PracticeSheet title="通知" close={()=>setPanel(null)}>
        <p className="card">{!state.activeQuestSongId ? '挑戦する曲を選びましょう。' : practiced ? '今日の練習を記録しました。' : '今日の練習を記録しましょう。'}</p>
        <button className="action-pill" onClick={() => {
          returnFromAppHistoryView('quest-sheet'); setPanel(null); openTab('quest');
          setStartEtudes(!state.activeQuestSongId);
        }}>{state.activeQuestSongId ? 'クエストを見る' : 'エチュードから曲を選ぶ'}</button>
        {currentLive && liveTask && <button className="secondary" onClick={() => {
          returnFromAppHistoryView('quest-sheet'); setPanel(null); openLive(currentLive.id, liveTask.id);
        }}>ライブで練習する · {liveTask.target.songName}</button>}
      </PracticeSheet>}
      {saveNotice && (
        <div className="pointer-events-none fixed left-1/2 top-4 z-[70] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl px-4 py-3 text-center text-sm border border-divider bg-surface text-primary" role="status">
          {saveNotice}
        </div>
      )}

      {!friendsPage && showInstallPrompt && (
        <div className="studio form-overlay fixed inset-0 z-[80] flex items-end justify-center bg-black/60" role="presentation">
          <section
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-app-title"
          >
            <SheetHeader title="Guitar Questをアプリに" id="install-app-title" close={dismissInstallPrompt} />
            <p className="mt-2 text-base leading-relaxed text-secondary">
              ホーム画面からすぐ開けて、ブラウザのバーなしで練習に集中できます。
            </p>

            {!installPrompt && (
              <div className="mt-5 card flex items-start gap-3">
                {isIosDevice ? (
                  <Share2 className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                ) : (
                  <MoreVertical className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                )}
                <div>
                  <p className="text-sm font-semibold text-primary">{isIosDevice ? 'iPhone・iPadで追加' : 'ブラウザから追加'}</p>
                  <p className="mt-1 text-sm leading-relaxed text-secondary">
                    {isIosDevice
                      ? 'Safariの共有ボタンを押し、「ホーム画面に追加」を選びます。'
                      : 'ブラウザ右上のメニューから「アプリをインストール」を選びます。'}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-6 grid gap-2">
              {installPrompt && (
                <button
                  type="button"
                  onClick={installApp}
                  className="action-pill"
                >
                  <Download className="h-5 w-5" />
                  アプリをダウンロード
                </button>
              )}
              <button
                type="button"
                onClick={dismissInstallPrompt}
                className="secondary"
              >
                {installPrompt ? 'あとで' : '閉じる'}
              </button>
            </div>
          </section>
        </div>
      )}

      {showProfileEditor && profile && (
        <ProfileModal
          highlights={growth?profileItems(growth,state,SONGS):undefined}
          published={growth?.showcase}
          onPublish={async items=>{
            const {error}=await supabase.from('gq_showcase').upsert({user_id:uid,items});
            if(error) throw error;
            await reload();
          }}
          profile={profile}
          email={authSession.user.email ?? ''}
          onClose={() => setShowProfileEditor(false)}
          onFriends={() => { setShowProfileEditor(false); setFriendsPage('FF'); }}
          onSave={saveProfile}
          onSignOut={signOut}
        />
      )}

      {!focusedViewOpen && (
        <nav className="bottom-nav" aria-label="メイン">{navItems}</nav>
      )}

      {selectedLog && <LogSessionModal growth={growth} song={selectedLog}
        initialMeters={selectedLog.edit ? selectedLog.edit.meters ?? emptyMeters :
          selectedLog.draftMeters ?? (logId ? state.songMetersBySongId[logId] : undefined) ?? emptyMeters}
        plan={logId ? state.challengePlansBySongId[logId] : undefined} onClose={closePracticeLog} onSave={saveSession} />}
      {friendsPage && owner === uid && <Suspense fallback={null}><FriendsSheet initial={friendsPage} graph={graph} refresh={refreshFriends}
        failed={ffFailed} close={() => { setFriendsPage(null); sessionStorage.removeItem(inviteKey); }} /></Suspense>}
    </div>
    </LibraryContext.Provider>
  );
}

export default App;
