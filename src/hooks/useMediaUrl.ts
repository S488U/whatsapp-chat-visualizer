import { useEffect, useState } from 'react';
import type { MediaStore } from '../lib/types';

export function useMediaUrl(mediaStore: MediaStore, zipPath: string | null | undefined): {
  url: string | null;
  loading: boolean;
} {
  const [url, setUrl] = useState<string | null>(() =>
    zipPath ? mediaStore.getCachedUrl(zipPath) : null,
  );
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(zipPath && !mediaStore.getCachedUrl(zipPath)),
  );

  useEffect(() => {
    if (!zipPath) {
      setUrl(null);
      setLoading(false);
      return;
    }
    const cached = mediaStore.getCachedUrl(zipPath);
    if (cached) {
      setUrl(cached);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    mediaStore.getUrl(zipPath).then((resolved) => {
      if (!cancelled) {
        setUrl(resolved);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mediaStore, zipPath]);

  return { url, loading };
}
