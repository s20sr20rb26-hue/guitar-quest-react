import { useEffect, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Download, ImagePlus, Share2 } from 'lucide-react';
import { ffRpc, inviteUrl, qrToken, type Person } from '@/lib/friends';

export function MyQR({ me }: { me: Person }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  async function load(renew: boolean) {
    if (renew && !confirm('QRをリセットしますか？ 以前のQRとリンクは使えなくなります。')) return;
    const seq = ++sequence.current;
    setBusy(true);
    setUrl('');
    setMessage('');
    try {
      const token = await ffRpc<string>('invite', { renew });
      if (sequence.current !== seq || !canvas.current) return;
      const next = inviteUrl(token);
      if (!qrToken(next)) throw new Error();
      const qr = qrcode(0, 'M');
      qr.addData(next);
      qr.make();
      const count = qr.getModuleCount();
      const size = 16;
      const el = canvas.current;
      el.width = el.height = (count + 10) * size;
      const ctx = el.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, el.width, el.height);
      ctx.fillStyle = '#000000';
      for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
        if (qr.isDark(y, x)) ctx.fillRect((x + 5) * size, (y + 5) * size, size, size);
      }
      setUrl(next);
      if (renew) setMessage('QRを更新しました');
    } catch {
      if (canvas.current && sequence.current === seq) setMessage('QRを取得できませんでした');
    } finally {
      if (canvas.current && sequence.current === seq) setBusy(false);
    }
  }
  useEffect(() => { void load(false); }, []);
  async function share(value: string, link = false) {
    if (link && navigator.share) {
      try { await navigator.share({ title: 'Guitar Quest', url: value }); return; }
      catch (err) { if ((err as Error).name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(value);
      setMessage((link ? 'リンク' : 'ID') + 'をコピーしました');
    } catch { window.prompt('コピーしてください', value); }
  }
  function save() {
    const a = document.createElement('a');
    a.href = canvas.current!.toDataURL('image/png');
    a.download = 'Guitar-Quest-' + me.handle + '.png';
    a.click();
  }
  return <div className="card ff-center">
    <canvas hidden={!url} ref={canvas} aria-label="FF招待用QRコード" className="my-code" />
    {busy && <small>QRを準備中…</small>}
    {!busy && !url && <button className="secondary" onClick={() => void load(false)}>再試行</button>}
    <strong>{me.displayName}</strong>
    <button className="ff-muted" onClick={() => void share('@' + me.handle)}>@{me.handle}</button>
    <div className="ff-actions">
      <button className="action-pill" disabled={!url} onClick={() => void share(url, true)}><Share2 size={15}/>リンクを共有</button>
      <button className="secondary" disabled={!url} onClick={save}><Download size={15}/>画像を保存</button>
    </div>
    <button className="ff-muted" disabled={busy} onClick={() => void load(true)}>QRをリセット</button>
    {message && <small role="status">{message}</small>}
  </div>;
}

type Detector = { detect: (frame: HTMLCanvasElement) => Promise<{ rawValue: string }[]> };
type DetectorWindow = Window & { BarcodeDetector?: new (options: { formats: string[] }) => Detector };
function nativeDetector() {
  const DetectorClass = (window as DetectorWindow).BarcodeDetector;
  try { if (DetectorClass) return new DetectorClass({ formats: ['qr_code'] }); }
  catch { /* QR format unsupported */ }
}
async function decode(frame: HTMLVideoElement | HTMLImageElement, detector?: Detector) {
  const camera = frame instanceof HTMLVideoElement;
  const width = camera ? frame.videoWidth : frame.naturalWidth;
  const height = camera ? frame.videoHeight : frame.naturalHeight;
  if (!width || !height) return;
  const canvas = document.createElement('canvas');
  const w = camera ? Math.min(width,height) : width;
  const h = camera ? w : height;
  const scale = Math.min(1, (camera ? 680 : 2000) / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(frame,(width-w)/2,(height-h)/2,w,h,0,0,canvas.width,canvas.height);
  if (detector) {
    try {
      const [code] = await detector.detect(canvas);
      if (code || camera) return code?.rawValue;
    } catch { /* fall back to local decoding */ }
  }
  const { default: jsQR } = await import('jsqr');
  const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
  return jsQR(pixels.data,pixels.width,pixels.height)?.data;
}

export function Scanner({ found, search }: { found: (key: string) => void; search: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [denied,setDenied] = useState(false);
  const [error,setError] = useState('');
  const [reading,setReading] = useState(false);
  const active = useRef(true);
  const check = useRef(found);
  check.current = found;
  function inspect(value?: string) {
    if (!active.current) return;
    const token = value && qrToken(value);
    if (token) { active.current = false; check.current(token); }
    else setError(value ? 'Guitar Questの招待用QRではありません' : 'QRを読み取れませんでした');
  }
  useEffect(() => {
    let stopped = false;
    active.current = true;
    let stream: MediaStream | undefined;
    let timer = 0;
    const player = video.current!;
    const detector = nativeDetector();
    function release() { stream?.getTracks().forEach(track => track.stop()); }
    async function tick() {
      if (stopped || !active.current) return;
      try {
        const value = !document.hidden && await decode(player, detector);
        if (!stopped && value) inspect(value);
      } catch { if (!stopped) setError('読み取りに失敗しました。画像かIDをお試しください'); }
      if (!stopped && active.current) timer = window.setTimeout(tick, 250);
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (stopped) { release(); return; }
        player.srcObject = stream;
        await player.play();
        void tick();
      } catch { release(); if (!stopped) setDenied(true); }
    }
    void start();
    return () => {
      stopped = true;
      active.current = false;
      clearTimeout(timer);
      release();
      player.srcObject = null;
    };
  }, []);
  async function readImage(image: File) {
    const url = URL.createObjectURL(image);
    setReading(true);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      inspect(await decode(img,nativeDetector()));
    } catch { setError('画像を読み込めませんでした'); }
    finally { URL.revokeObjectURL(url); setReading(false); }
  }
  return <div className="card ff-center">
    <div className="camera-frame" hidden={denied}><video ref={video} playsInline muted autoPlay /></div>
    {denied && <p>カメラを使用できません。ブラウザのサイト設定でカメラを許可するか、画像またはIDを使ってください。</p>}
    {error && <small role="alert">{error}</small>}
    <input type="file" accept="image/*" ref={file} hidden onChange={e => {
      const image = e.target.files?.[0];
      e.target.value = '';
      if (image) void readImage(image);
    }}/>
    <button className="action-pill" disabled={reading} onClick={() => file.current?.click()}><ImagePlus size={17}/>画像から読み取る</button>
    <button className="secondary" onClick={search}>IDで検索</button>
  </div>;
}
