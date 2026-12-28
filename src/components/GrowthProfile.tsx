import { SheetHeader } from './PracticeSheet';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Award } from 'lucide-react';
import { type TimelinePost } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { Avatar } from './Avatar';

export function UnlockCard({ lines }: { lines: string[] }) {
  return (
    <div className="g-unlock rounded-lg bg-raised p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent">
        <Award size={20} />
        SKILL UNLOCKED
      </div>
      {lines.map((line, i) => (
        <p key={i} className="break-words font-semibold tabular-nums">
          {line}
        </p>
      ))}
    </div>
  );
}

export function PublicGrowth({ post }: { post: TimelinePost }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  async function show() {
    setOpen(true);
    setItems({});
    setMessage('読み込み中…');
    const { data, error } = await supabase
      .from('gq_showcase')
      .select('items')
      .eq('user_id', post.userId)
      .maybeSingle();
    setMessage(
      error
        ? 'プロフィールを読み込めませんでした'
        : Object.keys(data?.items ?? {}).length
          ? ''
          : '公開中の成長記録はありません',
    );
    setItems(data?.items ?? {});
  }
  return (
    <>
      <button type="button" onClick={show} aria-label={post.username + 'のプロフィール'} className="shrink-0">
        <Avatar username={post.username} url={post.avatarUrl} />
      </button>
      {open &&
        createPortal(
          <div className="studio form-overlay fixed inset-0 z-[90] flex items-end justify-center bg-black/60" role="dialog" aria-modal="true" aria-label="プロフィール">
            <section className="sheet">
              <SheetHeader title="プロフィール" close={() => setOpen(false)} />
              <div className="card row">
                <Avatar username={post.username} url={post.avatarUrl} />
                <h3 className="copy truncate">{post.username}</h3>
              </div>
              {message && <p className="my-3 text-secondary">{message}</p>}
              <dl className="card listcard">
                {Object.entries(items)
                  .filter(([, v]) => typeof v === 'string')
                  .map(([key, v]) => (
                    <div className="row skill" key={key}>
                      <dt className="text-sm text-muted">{key}</dt>
                      <dd className="copy">{v}</dd>
                    </div>
                  ))}
              </dl>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
