import { useEffect, useRef, useState } from 'react';
import type { PageItem } from '../../capture/pageTray.js';

/**
 * Object URLs for page thumbnails. A URL is made once per page, revoked when the
 * page leaves the tray, and all are revoked on unmount.
 */
export function useObjectUrls(pages: readonly PageItem[]): Record<string, string> {
  const made = useRef(new Map<string, string>());
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const map = made.current;
    const present = new Set(pages.map(p => p.id));
    for (const [id, url] of map) {
      if (!present.has(id)) {
        URL.revokeObjectURL(url);
        map.delete(id);
      }
    }
    if (typeof URL.createObjectURL === 'function') {
      for (const p of pages) {
        if (!map.has(p.id)) map.set(p.id, URL.createObjectURL(p.blob));
      }
    }
    setUrls(Object.fromEntries(map));
  }, [pages]);

  useEffect(() => {
    const map = made.current;
    return () => {
      for (const url of map.values()) URL.revokeObjectURL(url);
      map.clear();
    };
  }, []);

  return urls;
}
