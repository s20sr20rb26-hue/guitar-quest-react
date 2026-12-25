import {
  ArrowLeft,
  ChevronRight,
  Heart,
  LoaderCircle,
  MessageCircle,
  MessageSquareText,
  Music2,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SongArtwork } from '@/components/SongArtwork';
import { Avatar } from '@/components/Avatar';
import { PracticeCard } from '@/components/PracticeCard';
import { PublicGrowth, UnlockCard } from '@/components/GrowthProfile';
import type { PracticeTarget } from '@/lib/quest';
import { searchItunesSongs, type ItunesTrack } from '@/lib/itunes';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  createTimelineNote,
  createPostComment,
  deletePostComment,
  fetchTimeline,
  setPostLike,
  type TimelinePost,
} from '@/lib/social';
import { supabase, withTimeout } from '@/lib/supabase';
import {
  getAppHistoryState,
  pushAppHistoryView,
  returnFromAppHistoryView,
} from '@/lib/appHistory';

interface TimelineTabProps {
  currentUserId: string;
  refreshToken: number;
  onRefreshingChange: (busy: boolean) => void;
  onThreadViewChange: (open: boolean) => void;
  onLogSong: (target: PracticeTarget) => void;
}

const dateFormat = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function formatPostDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

export function TimelineTab({ currentUserId, refreshToken, onRefreshingChange, onThreadViewChange, onLogSong }: TimelineTabProps) {
  const commentInput = useRef<HTMLTextAreaElement>(null);
  const latestRequest = useRef<symbol | null>(null);
  const [posts, setPosts] = useState<TimelinePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [threadPostId, setThreadPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [likePendingPostId, setLikePendingPostId] = useState<string | null>(null);
  const [deleteCommentId, setDeleteCommentId] = useState<string | null>(null);
  const [songSearchOpen, setSongSearchOpen] = useState(false);
  const [songSearchQuery, setSongSearchQuery] = useState('');
  const [songSearchResults, setSongSearchResults] = useState<ItunesTrack[]>([]);
  const [songSearchLoading, setSongSearchLoading] = useState(false);
  const [songSearchError, setSongSearchError] = useState('');
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [noteComposerOpen, setNoteComposerOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [noteError, setNoteError] = useState('');

  const loadPosts = useCallback(async (quiet = false) => {
    const id = Symbol();
    latestRequest.current = id;
    onRefreshingChange(true);
    if (!quiet) setLoading(true);
    setError('');
    try {
      const nextPosts = await withTimeout(fetchTimeline(currentUserId), 10000);
      if (id === latestRequest.current) setPosts(nextPosts);
    } catch {
      if (id === latestRequest.current) {
        setError('タイムラインを読み込めませんでした。通信状態を確認して、もう一度お試しください。');
      }
    } finally {
      if (id === latestRequest.current) {
        setLoading(false);
        onRefreshingChange(false);
      }
    }
  }, [currentUserId, onRefreshingChange]);

  useEffect(() => {
    void loadPosts(true);
    return () => {
      latestRequest.current = null;
      onRefreshingChange(false);
    };
  }, [loadPosts, refreshToken, onRefreshingChange]);

  const threadPost = threadPostId ? posts.find((post) => post.id === threadPostId) : null;
  const inThread = Boolean(threadPost);
  useEffect(() => {
    onThreadViewChange(inThread);
    return () => onThreadViewChange(false);
  }, [onThreadViewChange, inThread]);

  useEffect(() => {
    const handlePopState = () => {
      const historyState = getAppHistoryState();
      const historyPostId = historyState.timelinePostId;
      const isSongSearch = historyState.guitarQuestView === 'timeline-song-search';
      const isNoteComposer = historyState.guitarQuestView === 'timeline-note-compose';
      setSongSearchOpen(isSongSearch);
      setNoteComposerOpen(isNoteComposer);
      setCreateMenuOpen(false);
      if (!isSongSearch) {
        setSongSearchQuery('');
        setSongSearchResults([]);
        setSongSearchError('');
      }
      if (!isNoteComposer) {
        setNoteDraft('');
        setNoteError('');
      }
      if (historyState.guitarQuestView === 'timeline-thread' && typeof historyPostId === 'string') {
        setThreadPostId(historyPostId);
      } else {
        setThreadPostId(null);
        setCommentDraft('');
        setDeleteCommentId(null);
        setActionError('');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel('practice-timeline')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'practice_posts' },
        () => void loadPosts(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'post_likes' },
        () => void loadPosts(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'post_comments' },
        () => void loadPosts(true)
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadPosts]);


  const openSongSearch = () => {
    setCreateMenuOpen(false);
    if (getAppHistoryState().guitarQuestView !== 'timeline-song-search') {
      pushAppHistoryView('timeline-song-search');
    }
    setSongSearchOpen(true);
  };

  const openNoteComposer = () => {
    setCreateMenuOpen(false);
    setNoteError('');
    if (getAppHistoryState().guitarQuestView !== 'timeline-note-compose') {
      pushAppHistoryView('timeline-note-compose');
    }
    setNoteComposerOpen(true);
  };

  const closeNoteComposer = () => {
    setNoteComposerOpen(false);
    setNoteDraft('');
    setNoteError('');
    returnFromAppHistoryView('timeline-note-compose');
  };

  const submitNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = noteDraft.trim();
    if (!body || noteSubmitting) return;

    setNoteSubmitting(true);
    setNoteError('');
    try {
      await createTimelineNote(currentUserId, body);
      setNoteComposerOpen(false);
      setNoteDraft('');
      returnFromAppHistoryView('timeline-note-compose');
      await loadPosts(true);
    } catch {
      setNoteError('つぶやきを投稿できませんでした');
    } finally {
      setNoteSubmitting(false);
    }
  };

  const closeSongSearch = () => {
    setSongSearchOpen(false);
    setSongSearchQuery('');
    setSongSearchResults([]);
    setSongSearchError('');
    returnFromAppHistoryView('timeline-song-search');
  };

  const submitSongSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = songSearchQuery.trim();
    if (!query || songSearchLoading) return;

    setSongSearchLoading(true);
    setSongSearchError('');
    try {
      const results = await searchItunesSongs(query);
      setSongSearchResults(results);
      if (results.length === 0) setSongSearchError('曲が見つかりませんでした');
    } catch (searchError) {
      setSongSearchResults([]);
      setSongSearchError(searchError instanceof Error ? searchError.message : '検索できませんでした');
    } finally {
      setSongSearchLoading(false);
    }
  };

  const chooseSearchedSong = (track: ItunesTrack) => {
    setSongSearchOpen(false);
    setSongSearchQuery('');
    setSongSearchResults([]);
    setSongSearchError('');
    onLogSong({
      songNo: 0,
      songName: track.trackName,
      artist: track.artistName,
      externalSongId: `itunes-${track.trackId}`,
      artworkUrl: track.artworkUrl100,
    });
  };

  const toggleLike = async (post: TimelinePost) => {
    if (likePendingPostId) return;
    const nextLiked = !post.likedByCurrentUser;
    setLikePendingPostId(post.id);
    setActionError('');
    setPosts((current) => current.map((item) => item.id === post.id
      ? {
          ...item,
          likedByCurrentUser: nextLiked,
          likesCount: Math.max(0, item.likesCount + (nextLiked ? 1 : -1)),
        }
      : item));

    try {
      await setPostLike(post.id, currentUserId, nextLiked);
    } catch {
      setPosts((current) => current.map((item) => item.id === post.id
        ? { ...item, likedByCurrentUser: post.likedByCurrentUser, likesCount: post.likesCount }
        : item));
      setActionError('いいねを更新できませんでした');
    } finally {
      setLikePendingPostId(null);
    }
  };

  const openThread = (postId: string) => {
    pushAppHistoryView('timeline-thread', { timelinePostId: postId });
    setThreadPostId(postId);
    setCommentDraft('');
    setDeleteCommentId(null);
    setActionError('');
  };

  const closeThread = () => {
    setThreadPostId(null);
    setCommentDraft('');
    setDeleteCommentId(null);
    setActionError('');
    returnFromAppHistoryView('timeline-thread');
  };

  const submitComment = async (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault();
    const body = commentDraft.trim();
    if (!body || commentSubmitting) return;

    setCommentSubmitting(true);
    setActionError('');
    try {
      await createPostComment(postId, currentUserId, body);
      setCommentDraft('');
      await loadPosts(true);
    } catch {
      setActionError('コメントを送信できませんでした');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const removeComment = async (commentId: string) => {
    setActionError('');
    try {
      await deletePostComment(commentId, currentUserId);
      setDeleteCommentId(null);
      await loadPosts(true);
    } catch {
      setActionError('コメントを削除できませんでした');
    }
  };

  const renderPost = (post: TimelinePost) => {
    const inThread = threadPostId === post.id;
    const postDate = post.kind === 'note' ? post.createdAt : post.practicedAt;
    const body = post.kind === 'note' ? post.body : post.memo;
    return (
      <>
        <div className="post-author">
          <PublicGrowth post={post}/>
          <div className="post-byline">
            <span className="post-name" title={post.username}>{post.username}</span>
            {post.userId === currentUserId && <span className="post-self">あなた</span>}
            <time dateTime={postDate}>{formatPostDate(postDate)}</time>
          </div>
        </div>

        {post.kind==='note' && body.startsWith('SKILL UNLOCKED\n')?<UnlockCard lines={body.split('\n').slice(1)}/>:body?.trim() && <p className="post-body">{body}</p>}
        {post.kind === 'practice' && <PracticeCard post={post} />}

        <div className="post-actions">
          <button
            type="button"
            onClick={() => void toggleLike(post)}
            disabled={likePendingPostId === post.id}
            aria-pressed={post.likedByCurrentUser}
            aria-label={post.likedByCurrentUser ? 'いいねを取り消す' : 'いいね'}
            title={post.likedByCurrentUser ? 'いいねを取り消す' : 'いいね'}
          >
            <Heart size={19} fill={post.likedByCurrentUser ? 'currentColor' : 'none'} />
            {post.likesCount}
          </button>
          <button
            type="button"
            onClick={() => {
              if (inThread) commentInput.current?.focus();
              else openThread(post.id);
            }}
            aria-expanded={inThread}
            aria-label={`コメント ${post.comments.length}件`}
            title="コメント"
          >
            <MessageCircle size={19} />
            {post.comments.length}
          </button>
        </div>
      </>
    );
  };

  const actionErrorToast = actionError && (
    <div className="fixed left-1/2 top-20 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-lg bg-red-950 px-4 py-3 text-sm font-bold text-red-100" role="alert">
      <span>{actionError}</span>
      <button type="button" onClick={() => setActionError('')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-red-900" aria-label="閉じる">
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  if (threadPost) {
    return (
      <section className="timeline thread pt-safe">
        <header className="thread-header">
          <button type="button" onClick={closeThread} className="app-action" aria-label="タイムラインに戻る">
            <ArrowLeft size={22} />
          </button>
          <h2>{threadPost.kind === 'note' ? 'つぶやき' : '練習記録'}</h2>
        </header>

        {actionErrorToast}
        <article className="feed-post">{renderPost(threadPost)}</article>
        <section className="thread-comments" aria-labelledby="thread-comments-title">
          <h3 id="thread-comments-title" className="font-semibold">コメント {threadPost.comments.length}件</h3>

          {threadPost.comments.length === 0 ? (
            <p className="py-8 text-center text-sm font-bold text-muted">まだコメントはありません</p>
          ) : (
            <div className="mt-5 space-y-5">
              {threadPost.comments.map((comment) => (
                <div key={comment.id} className="flex flex-wrap items-start gap-2.5">
                  <Avatar username={comment.username} url={comment.avatarUrl} />
                  <div className="min-w-0 flex-[1_1_10rem]">
                    <div className="post-byline">
                      <span className="post-name" title={comment.username}>{comment.username}</span>
                      <time dateTime={comment.createdAt}>{formatPostDate(comment.createdAt)}</time>
                    </div>
                    <p className="post-body">{comment.body}</p>
                  </div>
                  {comment.userId === currentUserId && (
                    deleteCommentId === comment.id ? (
                      <div className="ml-auto flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => void removeComment(comment.id)} className="min-h-11 rounded-full bg-red-950 px-3 text-xs font-semibold text-red-200 hover:bg-red-900">削除</button>
                        <button type="button" onClick={() => setDeleteCommentId(null)} className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-white/5 hover:text-primary" aria-label="削除をやめる"><X className="h-4 w-4" /></button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setDeleteCommentId(comment.id)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-red-950/50 hover:text-red-300" aria-label="コメントを削除"><Trash2 className="h-4 w-4" /></button>
                    )
                  )}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={(event) => void submitComment(event, threadPost.id)} className="mt-6 grid grid-cols-[minmax(0,1fr)_2.75rem] items-end gap-2 border-t border-divider pt-4">
            <label className="min-w-0">
              <span className="sr-only">コメントを入力</span>
              <textarea
                ref={commentInput}
                value={commentDraft}
                onChange={(event) => setCommentDraft(event.target.value)}
                maxLength={500}
                rows={2}
                autoFocus
                placeholder="コメントを書く"
                className="block min-h-12 w-full resize-none rounded-lg border border-divider bg-surface px-3 py-2.5 text-base text-primary outline-none placeholder:text-muted focus:border-accent"
              />
            </label>
            <button
              type="submit"
              disabled={!commentDraft.trim() || commentSubmitting}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-canvas hover:brightness-110 disabled:bg-raised disabled:text-muted"
              aria-label="コメントを送信"
            >
              {commentSubmitting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </form>
        </section>
      </section>
    );
  }

  return (
    <section className="timeline" aria-labelledby="timeline-title">
      <header className="feed-tabs">
        <h2 id="timeline-title" aria-current="page">タイムライン</h2>
      </header>

      {actionErrorToast}

      {loading ? (
        <div className="flex min-h-64 items-center justify-center text-sm font-bold text-muted">読み込み中...</div>
      ) : error ? (
        <div className="py-14 text-center">
          <p className="font-bold text-secondary">{error}</p>
          <button type="button" onClick={() => void loadPosts()} className="mt-4 min-h-11 rounded-full bg-raised px-5 text-sm font-semibold text-primary">もう一度読み込む</button>
        </div>
      ) : posts.length === 0 ? (
        <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-raised text-accent"><Sparkles className="h-7 w-7" /></div>
          <h3 className="mt-4 text-lg font-semibold text-primary">最初の投稿をしよう</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">練習記録や、音楽についてのつぶやきがここに表示されます。</p>
        </div>
      ) : (
        <div className="feed">
          {posts.map((post) => (
            <article key={post.id} className="feed-post">
              {renderPost(post)}
            </article>
          ))}
        </div>
      )}

      {noteComposerOpen && (
        <div
          className="fixed inset-0 z-[70] flex bg-canvas sm:items-center sm:justify-center sm:bg-black/80 sm:p-4"
          role="presentation"
          onClick={closeNoteComposer}
        >
          <section
            className="flex h-[100dvh] w-full flex-col bg-canvas sm:h-auto sm:max-w-lg sm:rounded-xl sm:border sm:border-divider sm:bg-surface"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timeline-note-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-4 border-b border-divider px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:pt-4">
              <h3 id="timeline-note-title" className="text-[length:var(--size-title)] font-bold text-primary">つぶやく</h3>
              <button
                type="button"
                onClick={closeNoteComposer}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-white/5 hover:text-primary"
                aria-label="閉じる"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <form onSubmit={(event) => void submitNote(event)} className="flex min-h-0 flex-1 flex-col p-4 sm:flex-none">
              <label className="flex min-h-0 flex-1 flex-col">
                <span className="sr-only">つぶやきの内容</span>
                <textarea
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  maxLength={500}
                  autoFocus
                  placeholder="今日の練習や音楽のことを書こう"
                  className="min-h-0 flex-1 sm:min-h-56 resize-none bg-transparent text-base leading-relaxed text-primary outline-none placeholder:text-muted sm:flex-none"
                />
              </label>

              {noteError && <p className="mt-3 text-sm font-bold text-red-300" role="alert">{noteError}</p>}

              <div className="mt-4 flex items-center justify-between gap-4 border-t border-divider pb-[env(safe-area-inset-bottom)] pt-4 sm:pb-0">
                <span className="text-sm font-bold text-muted">{noteDraft.length} / 500</span>
                <button
                  type="submit"
                  disabled={!noteDraft.trim() || noteSubmitting}
                  className="flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-canvas hover:brightness-110 disabled:bg-raised disabled:text-muted"
                >
                  {noteSubmitting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                  投稿する
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {songSearchOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
          role="presentation"
          onClick={closeSongSearch}
        >
          <section
            className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-xl border border-divider bg-surface sm:max-w-lg sm:rounded-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timeline-song-search-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-4 border-b border-divider px-4 py-4">
              <h3 id="timeline-song-search-title" className="text-[length:var(--size-title)] font-bold text-primary">好きな曲を練習記録</h3>
              <button
                type="button"
                onClick={closeSongSearch}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-white/5 hover:text-primary"
                aria-label="閉じる"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <form onSubmit={(event) => void submitSongSearch(event)} className="border-b border-divider p-4">
              <label className="grid min-h-12 grid-cols-[1.25rem_minmax(0,1fr)_2.75rem] items-center gap-3 rounded-lg border border-divider bg-raised px-3 focus-within:border-accent">
                <Search className="h-5 w-5 text-muted" />
                <span className="sr-only">曲名またはアーティスト名</span>
                <input
                  value={songSearchQuery}
                  onChange={(event) => setSongSearchQuery(event.target.value)}
                  placeholder="曲名・アーティストで検索"
                  autoFocus
                  className="min-w-0 bg-transparent py-3 text-base font-bold text-primary outline-none placeholder:text-muted"
                />
                <button
                  type="submit"
                  disabled={!songSearchQuery.trim() || songSearchLoading}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-canvas hover:brightness-110 disabled:bg-raised disabled:text-muted"
                  aria-label="iTunesで検索"
                >
                  {songSearchLoading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
                </button>
              </label>
            </form>

            <div className="min-h-48 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
              {songSearchError ? (
                <p className="px-5 py-10 text-center text-sm font-bold text-muted">{songSearchError}</p>
              ) : songSearchResults.length === 0 ? (
                <div className="flex min-h-52 flex-col items-center justify-center px-6 text-center">
                  <Music2 className="h-11 w-11 text-muted" />
                  <p className="mt-4 text-sm font-bold leading-relaxed text-muted">
                    エチュード一覧にない曲も<br />ここから記録できます
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-divider">
                  {songSearchResults.map((track) => (
                    <button
                      key={track.trackId}
                      type="button"
                      onClick={() => chooseSearchedSong(track)}
                      className="grid w-full grid-cols-[3rem_minmax(0,1fr)_1.5rem] items-center gap-3 px-4 py-3 text-left hover:bg-white/5"
                    >
                      <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-raised text-muted">
                        <SongArtwork
                          title={track.trackName}
                          artist={track.artistName}
                          src={track.artworkUrl100}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-primary">{track.trackName}</p>
                        <p className="mt-1 truncate text-sm font-bold text-secondary">{track.artistName}</p>
                        {track.collectionName && (
                          <p className="mt-0.5 truncate text-xs text-muted">{track.collectionName}</p>
                        )}
                      </div>
                      <ChevronRight className="h-5 w-5 justify-self-end text-muted" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {createMenuOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-30 cursor-default bg-transparent"
            onClick={() => setCreateMenuOpen(false)}
            aria-label="投稿メニューを閉じる"
          />
          <div className="post-menu">
            <button
              type="button"
              onClick={openNoteComposer}
              className="grid min-h-16 w-full grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-3 px-4 text-left hover:bg-white/5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-raised text-secondary">
                <MessageSquareText className="h-5 w-5" />
              </span>
              <span className="text-base font-semibold text-primary">つぶやく</span>
            </button>
            <button
              type="button"
              onClick={openSongSearch}
              className="grid min-h-16 w-full grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-3 border-t border-divider px-4 text-left hover:bg-white/5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-raised text-secondary">
                <Music2 className="h-5 w-5" />
              </span>
              <span className="text-base font-semibold text-primary">曲を練習記録</span>
            </button>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={() => setCreateMenuOpen((open) => !open)}
        className="post-fab"
        aria-label={createMenuOpen ? '投稿メニューを閉じる' : '投稿メニューを開く'}
        aria-expanded={createMenuOpen}
        title="投稿する"
      >
        <Plus size={28} className={`transition-transform ${createMenuOpen ? 'rotate-45' : ''}`} />
      </button>
    </section>
  );
}
