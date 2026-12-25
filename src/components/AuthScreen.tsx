import { Guitar, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

type AuthMode = 'login' | 'signup';

interface AuthScreenProps {
  initialError?: string;
}

export function AuthScreen({ initialError = '' }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setMessage('');
    setError('');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    setError('');

    try {
      if (mode === 'signup') {
        const trimmedName = username.trim();
        if (!trimmedName) throw new Error('アカウント名を入力してください');

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { username: trimmedName },
            emailRedirectTo: window.location.href.split('#')[0].split('?')[0],
          },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setMessage('確認メールを送りました。メール内のリンクを開いて登録を完了してください。');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
      }
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : 'ログインに失敗しました';
      setError(
        text === 'Invalid login credentials'
          ? 'メールアドレスかパスワードが違います'
          : text
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetPassword = async () => {
    if (!email.trim()) {
      setError('先にメールアドレスを入力してください');
      return;
    }
    setSubmitting(true);
    setError('');
    setMessage('');
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.href.split('#')[0].split('?')[0],
    });
    setSubmitting(false);
    if (resetError) {
      setError(resetError.message);
    } else {
      setMessage('パスワード再設定メールを送りました。');
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10 text-primary">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-accent text-canvas">
            <Guitar className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-primary">Guitar Quest</h1>
            <p className="text-sm font-medium text-secondary">練習を記録して、仲間と続ける</p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 border-b border-divider" role="tablist" aria-label="ログイン方法">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`min-h-12 border-b-2 text-base font-semibold ${mode === 'login' ? 'border-accent text-primary' : 'border-transparent text-muted'}`}
          >
            ログイン
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`min-h-12 border-b-2 text-base font-semibold ${mode === 'signup' ? 'border-accent text-primary' : 'border-transparent text-muted'}`}
          >
            新規登録
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === 'signup' && (
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-secondary">アカウント名</span>
              <span className="flex min-h-12 items-center gap-3 rounded-lg border border-divider bg-surface px-3 focus-within:border-accent">
                <UserRound className="h-5 w-5 shrink-0 text-muted" />
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  maxLength={30}
                  autoComplete="username"
                  placeholder="例：みーや"
                  className="min-w-0 flex-1 bg-transparent text-base text-primary outline-none placeholder:text-muted"
                  required
                />
              </span>
            </label>
          )}

          <label className="block">
            <span className="mb-2 block text-sm font-bold text-secondary">メールアドレス</span>
            <span className="flex min-h-12 items-center gap-3 rounded-lg border border-divider bg-surface px-3 focus-within:border-accent">
              <Mail className="h-5 w-5 shrink-0 text-muted" />
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                className="min-w-0 flex-1 bg-transparent text-base text-primary outline-none placeholder:text-muted"
                required
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-bold text-secondary">パスワード</span>
            <span className="flex min-h-12 items-center gap-3 rounded-lg border border-divider bg-surface px-3 focus-within:border-accent">
              <LockKeyhole className="h-5 w-5 shrink-0 text-muted" />
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={6}
                placeholder="6文字以上"
                className="min-w-0 flex-1 bg-transparent text-base text-primary outline-none placeholder:text-muted"
                required
              />
            </span>
          </label>

          {(error || initialError) && <p className="rounded-lg bg-red-950/70 px-3 py-2 text-sm font-bold text-red-200" role="alert">{error || initialError}</p>}
          {message && <p className="rounded-lg bg-emerald-950 px-3 py-2 text-sm font-bold text-emerald-200" role="status">{message}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-full bg-accent px-5 text-base font-semibold text-canvas hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? '処理中...' : mode === 'login' ? 'ログインする' : 'アカウントを作る'}
          </button>
        </form>

        {mode === 'login' && (
          <button
            type="button"
            onClick={resetPassword}
            disabled={submitting}
            className="mt-4 min-h-11 w-full text-sm font-bold text-muted hover:text-primary"
          >
            パスワードを忘れた
          </button>
        )}
      </div>
    </main>
  );
}
