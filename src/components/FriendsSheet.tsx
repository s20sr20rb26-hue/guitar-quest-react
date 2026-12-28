import { useEffect, useState } from 'react';
import { Ellipsis, QrCode, ScanLine, Search } from 'lucide-react';
import { ffRpc, type Action, type FFPage, type Friends, type Person, type Preview, type Source } from '@/lib/friends';
import { supabase } from '@/lib/supabase';
import { PracticeSheet } from './PracticeSheet';
import { Avatar } from './Avatar';
import { MyQR, Scanner } from './InviteQR';

const labels = { qr: 'QR', link: 'リンク', handle: 'ID' };
const valid = /^[a-z0-9_]{3,20}$/;
const normalize = (s: string) => s.trim().replace(/^@/,'');
function Identity({ person, via }: { person: Person; via?: string }) {
  return <>
    <Avatar username={person.displayName} url={person.avatarUrl}/>
    <div className="copy"><strong>{person.displayName}</strong><small>@{person.handle}{via && ' · ' + via}</small></div>
  </>;
}

export function FriendsSheet({ initial, graph, refresh, failed, close }: {
  initial: FFPage; graph?: Friends; refresh: () => Promise<void>; failed: boolean; close: () => void;
}) {
  const [page,setPage] = useState(initial);
  const [preview,setPreview] = useState<Preview | null>();
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [menu,setMenu] = useState('');
  const [query,setQuery] = useState('');
  const [newId,setNewId] = useState('');
  const incoming = graph?.requests.filter(r => r.incoming) ?? [];
  const outgoing = graph?.requests.filter(r => !r.incoming) ?? [];
  const qr = page === 'マイQR' || page === '読み取る';
  const previewing = typeof page === 'object';
  function show(next: FFPage) {
    setNotice(''); setMenu(''); setPreview(undefined); setPage(next);
  }
  useEffect(() => {
    let active = true;
    if (typeof page === 'object') {
      ffRpc<Preview | null>('lookup', page)
        .then(result => { if (active) setPreview(result); })
        .catch(() => { if (active) setNotice('照合できませんでした。通信を確認してください'); });
    }
    return () => { active = false; };
  }, [page]);

  async function run(work: () => Promise<unknown>, next: FFPage, message: string) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await work();
      await refresh();
      show(next);
      setNotice(message);
    } catch {
      await refresh();
      setNotice('変更できませんでした。IDや申請の状態を確認してください');
    } finally { setBusy(false); }
  }
  function act(action: Action, person: Person, requestId?: string) {
    if (action === 'remove' && !confirm('@' + person.handle + ' とのFFを解除しますか？')) return;
    if (action === 'block' && !confirm('@' + person.handle + ' をブロックしますか？ 今後、互いに申請できなくなります。')) return;
    const notice = { accept: 'FFになりました', decline: '申請を見送りました', cancel: '申請を取り消しました', remove: 'FFを解除しました', block: 'ブロックしました' };
    void run(() => ffRpc('act', { action, other: person.uid, request_id: requestId ?? null }),
      action === 'decline' || action === 'cancel' ? '申請' : 'FF', notice[action]);
  }
  function confirmProfile(source: Source) {
    if (preview === undefined) return notice ? null : <p className="empty">照合中…</p>;
    if (!preview) return <p className="card empty">{source.via === 'handle' ? '該当するIDがありません' : 'この招待は無効か、すでに失効しています'}</p>;
    const self = graph?.me.uid === preview.uid;
    return <div className="card">
      <div className="row"><Identity person={preview}/></div>
      {self ? <p className="empty">{source.via === 'handle' ? 'あなたのIDです' : 'あなたのQRコードです'}</p>
        : preview.status === 'pending_in' ?
        <button className="action-pill mt-4" disabled={busy} onClick={() => act('accept',preview,preview.requestId)}>承認してFFになる</button>
        : preview.status === 'none' ?
        <button className="action-pill mt-4" disabled={busy} onClick={() => void run(
          () => ffRpc('request', { ...source, other: preview.uid }), '申請', 'FF申請を送りました'
        )}>FF申請を送る</button>
        : <p className="empty">{{ ff: 'すでにFFです', pending_out: '申請済みです', blocked: '申請できません' }[preview.status]}</p>}
    </div>;
  }
  return <PracticeSheet title={previewing ? 'FFの確認' : qr ? 'QRでFFを追加' : 'FF管理'} close={close}>
    <div className="ff-panel">
      {!previewing && <div className="mode-switch">
        {(qr ? ['マイQR','読み取る'] as const : ['FF','申請','追加'] as const).map(tab =>
          <button key={tab} disabled={busy} aria-pressed={page === tab} onClick={() => show(tab)}>
            {tab}{tab === '申請' && !!incoming.length && <i aria-label="受信申請あり" className="ff-dot"/>}
          </button>)}
      </div>}
      {notice && <p className="ff-muted" role="status">{notice}</p>}
      {!graph ? failed ? <button className="secondary" onClick={() => void refresh()}>FF情報を再読み込み</button>
        : <p className="empty">読み込み中…</p> : <>
        {page === 'FF' && <>
          <div className="section"><h3>相互フォロー</h3><small>{graph.friends.length}人</small></div>
          <div className="card listcard">
            {!graph.friends.length && <p className="empty">まだFFがいません</p>}
            {graph.friends.map(p => <div className="skill ff-item" key={p.uid}>
              <div className="row"><Identity person={p}/>
                <button className="circle tool" aria-label={p.displayName + 'のメニュー'} aria-expanded={menu === p.uid}
                  onClick={() => setMenu(menu === p.uid ? '' : p.uid)}><Ellipsis size={18}/></button>
              </div>
              {menu === p.uid && <div className="ff-actions">
                <button disabled={busy} className="secondary compact" onClick={() => act('remove',p)}>FF解除</button>
                <button disabled={busy} className="secondary compact" onClick={() => act('block',p)}>ブロック</button>
              </div>}
            </div>)}
          </div>
          <button className="secondary" onClick={() => show('マイQR')}>マイQRを見せる</button>
        </>}
        {page === '申請' && [incoming,outgoing].map((items,index) => <section key={index}>
          <div className="section"><h3>{index ? '送信中' : '受信'}</h3><small>{items.length}件</small></div>
          <div className="card listcard">
            {!items.length && <p className="empty">申請はありません</p>}
            {items.map(r => <div className="skill ff-item" key={r.id}>
              <div className="row"><Identity person={r} via={labels[r.via]}/>
                {r.incoming ? <button className="circle tool" aria-label="申請メニュー" aria-expanded={menu === r.id}
                  onClick={() => setMenu(menu === r.id ? '' : r.id)}><Ellipsis size={17}/></button>
                  : <button className="secondary compact" disabled={busy} onClick={() => act('cancel',r,r.id)}>取り消し</button>}
              </div>
              {r.incoming && <div className="ff-actions">
                <button className="action-pill compact" disabled={busy} onClick={() => act('accept',r,r.id)}>承認</button>
                <button className="secondary compact" disabled={busy} onClick={() => act('decline',r,r.id)}>見送る</button>
                {menu === r.id && <button disabled={busy} onClick={() => act('block',r)}>ブロック</button>}
              </div>}
            </div>)}
          </div>
        </section>)}
        {page === '追加' && <>
          <div className="card">
            <button className="action-pill" onClick={() => show('マイQR')}><QrCode size={18}/>マイQRを見せる</button>
            <button className="secondary" onClick={() => show('読み取る')}><ScanLine size={18}/>QRを読み取る</button>
            <form className="row mt-4" onSubmit={e => {
              e.preventDefault();
              const key_text = normalize(query);
              if (valid.test(key_text)) show({ via: 'handle',key_text });
              else setNotice('IDは英小文字・数字・_ の3〜20文字です');
            }}>
              <input className="field" aria-label="IDで検索" placeholder="@IDを完全一致で検索" autoCapitalize="none" autoComplete="off"
                value={query} maxLength={21} onChange={e => setQuery(e.target.value)}/>
              <button className="circle tool" aria-label="検索"><Search size={17}/></button>
            </form>
          </div>
          <div className="section"><h3>自分のID</h3></div>
          <form className="card" onSubmit={e => {
            e.preventDefault();
            const handle = normalize(newId);
            if (!valid.test(handle)) return setNotice('IDは英小文字・数字・_ の3〜20文字です');
            void run(async () => {
              const { error } = await supabase.from('profiles').update({ handle }).eq('id',graph.me.uid).select('id').single();
              if (error) throw error;
              setNewId('');
            },'追加','IDを変更しました');
          }}>
            <div className="row">
              <input className="field" aria-label="自分のID" placeholder={'@' + graph.me.handle} autoCapitalize="none"
                value={newId} maxLength={21} onChange={e => setNewId(e.target.value)}/>
              <button className="secondary compact" disabled={busy || !newId}>変更</button>
            </div>
            <small>英小文字・数字・_ の3〜20文字</small>
          </form>
        </>}
        {page === 'マイQR' && <MyQR me={graph.me}/>}
        {page === '読み取る' && <Scanner found={key_text => show({ via: 'qr',key_text })} search={() => show('追加')}/>}
        {previewing && confirmProfile(page)}
        {(qr || previewing) && <button className="secondary" disabled={busy} onClick={() => show('追加')}>FFの追加に戻る</button>}
      </>}
    </div>
  </PracticeSheet>;
}
