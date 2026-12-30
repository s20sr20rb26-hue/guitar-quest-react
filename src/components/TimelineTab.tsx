import { PracticeSheet } from './PracticeSheet';
import {
  ArrowLeft,
  Heart, Lock,
  LoaderCircle,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { PracticeCard } from '@/components/PracticeCard';
import { PublicGrowth, UnlockCard } from '@/components/GrowthProfile';
import type { Friends, FFPage } from '@/lib/friends';
import type { Visibility } from '@/lib/social';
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
  graph?: Friends;
  attachments: string[];
  onAttachment: (label: string, fromPractice: boolean) => void;
  onFriends: (page: FFPage) => void;
}

const dateFormat = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function formatPostDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

export function TimelineTab({ currentUserId, refreshToken, onRefreshingChange, onThreadViewChange, graph, attachments, onAttachment, onFriends }: TimelineTabProps) {
  const commentInput = useRef<HTMLTextAreaElement>(null);
  const latestRequest = useRef<symbol | null>(null);
  const [fetched, setPosts] = useState<TimelinePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [threadPostId, setThreadPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [likePendingPostId, setLikePendingPostId] = useState<string | null>(null);
  const [deleteCommentId, setDeleteCommentId] = useState<string | null>(null);
  const [visibility,setVisibility] = useState<Visibility>('private');
  const [attachment,setAttachment] = useState('');
  const posts = fetched.filter(post => post.userId === currentUserId ||
    (post.visibility === 'ff' && graph?.friends.some(friend => friend.uid === post.userId)));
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
  }, [loadPosts, refreshToken, onRefreshingChange, graph]);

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
      const isNoteComposer = historyState.guitarQuestView === 'timeline-note-compose';
      setNoteComposerOpen(isNoteComposer);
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


  const openNoteComposer = () => {
    setVisibility('private');
    setAttachment('');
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
      await createTimelineNote(currentUserId, body, visibility, attachment);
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
    const target = post.kind === 'practice'
      ? post.artist === 'ライブ全体' ? 'ライブ · ' + post.songName : post.songName + ' · ' + post.artist
      : post.attachment;
    const canOpen = target && attachments.includes(target) &&
      (post.userId === currentUserId || !target.startsWith('ライブ · '));
    const open = canOpen ? () => onAttachment(target, post.kind === 'practice') : undefined;
    const body = post.kind === 'note' ? post.body : post.memo;
    return (
      <>
        <div className="post-author">
          <PublicGrowth post={post}/>
          <div className="post-byline">
            <span className="post-name" title={post.username}>{post.username}</span>
            {post.userId === currentUserId && <span className="post-self">あなた</span>}
            {post.userId === currentUserId && post.visibility === 'private' &&
              <Lock size={12} className="ff-muted" aria-label="自分のみ" />}
            <time dateTime={postDate}>{formatPostDate(postDate)}</time>
          </div>
        </div>

        {post.kind==='note' && body.startsWith('SKILL UNLOCKED\n')?<UnlockCard lines={body.split('\n').slice(1)}/>:body?.trim() && <p className="post-body">{body}</p>}
        {post.attachment && (open ?
          <button className="post-body ff-muted text-left underline underline-offset-4"
            onClick={open}>{post.attachment}</button>
          : <p className="post-body ff-muted">{post.attachment}</p>)}
        {post.kind === 'practice' && <PracticeCard post={post} onOpen={open} />}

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
                      <button type="button" onClick={() => setDeleteCommentId(comment.id)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-raised hover:text-white" aria-label="コメントを削除"><Trash2 className="h-4 w-4" /></button>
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
      <h2 id="timeline-title" className="sr-only">タイムライン</h2>
      {graph?.friends.length === 0 && <div className="studio">
        <div className="card ff-empty">
          <strong>まだFFがいません</strong>
          <div className="ff-actions">
            <button className="action-pill" onClick={() => onFriends('マイQR')}>QRでFFを追加</button>
            <button className="secondary" onClick={() => onFriends('追加')}>IDで検索</button>
          </div>
        </div>
      </div>}

      {actionErrorToast}

      {loading ? (
        <div className="flex min-h-64 items-center justify-center text-sm font-bold text-muted">読み込み中...</div>
      ) : error ? (
        <div className="py-14 text-center">
          <p className="font-bold text-secondary">{error}</p>
          <button type="button" onClick={() => void loadPosts()} className="mt-4 min-h-11 rounded-full bg-raised px-5 text-sm font-semibold text-primary">もう一度読み込む</button>
        </div>
      ) : posts.length === 0 ? (
        graph && graph.friends.length > 0 && <div className="studio"><p className="card empty">まだFF内の投稿がありません</p></div>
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
        <PracticeSheet title="つぶやく" view="timeline-note-compose" close={closeNoteComposer}>
            <form onSubmit={(event) => void submitNote(event)} className="flex flex-col">
              <div className="mode-switch self-start mb-4" role="group" aria-label="公開範囲">
                <button type="button" aria-pressed={visibility === 'ff'} onClick={() => setVisibility('ff')}>FF内</button>
                <button type="button" aria-pressed={visibility === 'private'} onClick={() => setVisibility('private')}>自分のみ</button>
              </div>
              <label className="flex min-h-0 flex-1 flex-col">
                <span className="sr-only">つぶやきの内容</span>
                <textarea
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  maxLength={500}
                  autoFocus
                  placeholder="今日の練習や音楽のことを書こう"
                  className="min-h-48 flex-1 resize-none rounded-xl bg-raised p-3 text-base leading-relaxed text-primary outline-none placeholder:text-muted sm:flex-none"
                />
              </label>

              <select aria-label="曲・ライブの添付" className="field mt-3" value={attachment} onChange={e => setAttachment(e.target.value)}>
                <option value="">曲・ライブを添付（任意）</option>
                {attachments.map((a,i) => <option key={i} value={a}>{a}</option>)}
              </select>
              {noteError && <p className="mt-3 text-sm font-bold text-red-300" role="alert">{noteError}</p>}

              <div className="mt-4 flex items-center justify-between gap-4 border-t border-divider pb-[env(safe-area-inset-bottom)] pt-4 sm:pb-0">
                <span className="text-sm font-bold text-muted">{noteDraft.length} / 500</span>
                <button
                  type="submit"
                  disabled={!noteDraft.trim() || noteSubmitting}
                  className="action-pill compact"
                >
                  {noteSubmitting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                  投稿する
                </button>
              </div>
            </form>
        </PracticeSheet>
      )}

      <button type="button" onClick={openNoteComposer} className="post-fab" aria-label="投稿する" title="投稿する">
        <Plus size={28} />
      </button>
    </section>
  );
}
