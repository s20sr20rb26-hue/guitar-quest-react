import { Drum, Guitar, Hand, MicVocal, Music2, Star, Timer } from 'lucide-react';
import { SongArtwork } from '@/components/SongArtwork';
import type { TimelinePost } from '@/lib/social';

function PracticeTime({ minutes }: { minutes: number }) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return (
    <time className="practice-time" dateTime={`PT${minutes}M`} aria-label={`練習時間 ${minutes}分`}>
      {hours > 0 && <span>{hours} <small>h</small></span>}
      {(rest > 0 || hours === 0) && <span>{rest} <small>min</small></span>}
    </time>
  );
}

function basicPracticeIcon(subject: string) {
  if (/リズム|ビート/.test(subject)) return Drum;
  if (/テンポ|メトロノーム/.test(subject)) return Timer;
  if (/運指|指慣らし|フィンガー/.test(subject)) return Hand;
  if (/コード|ピッキング/.test(subject)) return Guitar;
  return Music2;
}

export function PracticeCard({ post, onOpen }: { post: TimelinePost; onOpen?: () => void }) {
  const { songName, artist, focus, artworkUrl, durationMin, rating } = post;
  const live = artist === 'ライブ全体';
  const basic = artist === '基礎練習' || songName === '基礎練習';
  const Icon = live ? MicVocal : basic ? basicPracticeIcon(`${songName} ${focus}`) : Music2;
  const tags = (focus || '').split(/[,、，\n]/).map((tag) => tag.trim()).filter(Boolean);

  return (
    <div className="practice-card">
      <div className="practice-art" aria-hidden="true">
        <SongArtwork
          title={songName}
          artist={artist}
          src={artworkUrl}
          lookup={!live && !basic}
          fallback={<Icon size={22} />}
        />
      </div>
      <div className="practice-info">
        {onOpen
          ? <button type="button" className="practice-title text-left underline underline-offset-4"
              title={songName} onClick={onOpen}>{songName}</button>
          : <p className="practice-title" title={songName}>{songName}</p>}
        {artist && <p className="practice-artist" title={artist}>{artist}</p>}
      </div>
      <PracticeTime minutes={durationMin} />
      {(tags.length > 0 || rating > 0) && (
        <div className="practice-details">
          {tags.map((tag, index) => <span className="practice-tag" key={index}>{tag}</span>)}
          {rating > 0 && (
            <span className="practice-rating" aria-label={`自己評価 ${rating}`}>
              <Star size={14} fill="currentColor" aria-hidden="true" />
              {rating}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
