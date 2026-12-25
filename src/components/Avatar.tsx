import { useState } from 'react';

interface AvatarProps {
  username: string;
  url?: string;
  size?: 32 | 36;
}

export function Avatar({ username, url, size = 36 }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return (
    <span aria-hidden="true" className="avatar" style={{ width: size, height: size }}>
      {url && url !== failedUrl ? (
        <img src={url} alt="" className="size-full object-cover" onError={() => setFailedUrl(url)} />
      ) : (
        Array.from(username.trim())[0]?.toUpperCase() || 'G'
      )}
    </span>
  );
}
