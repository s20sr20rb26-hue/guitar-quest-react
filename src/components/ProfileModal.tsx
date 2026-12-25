import { ImagePlus, LoaderCircle, LogOut, Mail, Save, Trash2, UserRound, X } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Profile } from '@/lib/social';

interface ProfileModalProps {
  highlights?: Record<string,string>;
  published?: Record<string,string>;
  onPublish: (items:Record<string,string>)=>Promise<void>;
  profile: Profile;
  email: string;
  onClose: () => void;
  onSignOut: () => Promise<void>;
  onSave: (username: string, avatarFile?: File, removeAvatar?: boolean) => Promise<void>;
}

function profileInitial(username: string): string {
  return Array.from(username.trim())[0]?.toUpperCase() || 'G';
}

export function ProfileModal({ profile, email, onClose, onSignOut, onSave,highlights,published,onPublish }: ProfileModalProps) {
  const [visible,setVisible]=useState(Object.keys(published??{}));
  const [touched,setTouched]=useState(false);
  useEffect(()=>{if(!touched) setVisible(Object.keys(published??{}));},[published,touched]);
  const [username, setUsername] = useState(profile.username);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(profile.avatarUrl ?? '');
  const [imageFailed, setImageFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setImageFailed(false);
    if (!avatarFile) {
      setPreviewUrl(removeAvatar ? '' : profile.avatarUrl ?? '');
      return;
    }

    const objectUrl = URL.createObjectURL(avatarFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [avatarFile, profile.avatarUrl, removeAvatar]);

  const selectAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('JPEG・PNG・WebPの画像を選んでください');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('画像は5MB以下にしてください');
      return;
    }
    setAvatarFile(file);
    setRemoveAvatar(false);
    setError('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = username.trim();
    if (!trimmedName) {
      setError('アカウント名を入力してください');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSave(trimmedName, avatarFile ?? undefined, removeAvatar);
      if(highlights && touched) await onPublish(Object.fromEntries(Object.entries(highlights).filter(([k,v])=>visible.includes(k)&&v)));
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'プロフィールを保存できませんでした');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="presentation">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <form
        onSubmit={submit}
        className="relative max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border-t border-divider bg-surface pb-safe sm:rounded-lg sm:border"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-editor-title"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-divider bg-surface px-4 py-3 backdrop-blur sm:px-5">
          <div className="flex items-center gap-3">
            <UserRound className="h-5 w-5 text-accent" />
            <h2 id="profile-editor-title" className="text-[length:var(--size-title)] font-bold text-primary">プロフィール編集</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white/5 hover:text-primary"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-5 px-4 py-5 sm:px-5">
          <div className="flex justify-center">
            {previewUrl && !imageFailed ? (
              <img
                src={previewUrl}
                alt="プロフィール画像のプレビュー"
                onError={() => setImageFailed(true)}
                className="h-24 w-24 rounded-full border-2 border-accent object-cover"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-accent text-3xl font-semibold text-canvas">
                {profileInitial(username)}
              </div>
            )}
          </div>

          <label className="block">
            <span className="mb-2 block text-sm font-bold text-secondary">アカウント名</span>
            <span className="flex min-h-12 items-center gap-3 rounded-lg border border-divider bg-canvas px-3 focus-within:border-accent">
              <UserRound className="h-5 w-5 shrink-0 text-muted" />
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                maxLength={30}
                className="min-w-0 flex-1 bg-transparent text-base text-primary outline-none"
                required
              />
            </span>
          </label>

          <div>
            <span className="mb-2 block text-sm font-bold text-secondary">プロフィール画像</span>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-raised px-2 text-sm font-semibold text-primary hover:brightness-110">
                <ImagePlus className="h-4 w-4" />
                写真を選ぶ
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={selectAvatar}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setAvatarFile(null);
                  setRemoveAvatar(true);
                  setImageFailed(false);
                }}
                disabled={!previewUrl && !avatarFile}
                className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-raised px-4 text-sm font-semibold text-secondary hover:bg-white/5 hover:text-primary disabled:cursor-not-allowed disabled:text-muted"
              >
                <Trash2 className="h-4 w-4" />
                削除
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">JPEG・PNG・WebP、5MBまで。</p>
          </div>

          <div>
            <span className="mb-2 block text-sm font-bold text-secondary">登録メール</span>
            <div className="flex min-h-12 items-center gap-3 rounded-lg border border-divider bg-raised px-3 text-muted">
              <Mail className="h-5 w-5 shrink-0" />
              <span className="min-w-0 truncate text-sm">{email}</span>
            </div>
          </div>

          {highlights && <fieldset>
            <legend className="font-semibold">プロフィールに公開する成長記録</legend>
            <p className="text-sm text-muted">選んだ項目の現在の値をログイン中のユーザーに公開します。</p>
            {Object.entries(highlights).map(([key,value])=><label className="flex min-h-12 items-center gap-3 border-b border-divider py-2" key={key}>
              <input type="checkbox" className="size-5 shrink-0 accent-emerald-400" checked={visible.includes(key)} disabled={!value&&!visible.includes(key)}
                onChange={e=>{setTouched(true);setVisible(e.target.checked?[...visible,key]:visible.filter(k=>k!==key));}}/>
              <span>{key}<small className="block text-secondary">{value||'未登録'}</small></span>
            </label>)}
            {visible.length>0 && <button type="button" onClick={()=>setTouched(true)} className="min-h-11 text-sm text-accent">{touched?'保存時に公開内容を更新':'公開内容を最新に更新'}</button>}
          </fieldset>}
          {error && (
            <p className="rounded-lg border border-red-950 bg-red-950/30 px-3 py-2 text-sm font-bold text-red-300" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !username.trim()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-canvas hover:brightness-110 disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted"
          >
            {submitting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
            {submitting ? '保存中...' : '保存する'}
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            disabled={submitting}
            className="flex min-h-11 w-full items-center justify-center gap-2 text-sm font-medium text-secondary hover:text-primary"
          >
            <LogOut size={18} />
            ログアウト
          </button>
        </div>
      </form>
    </div>
  );
}
