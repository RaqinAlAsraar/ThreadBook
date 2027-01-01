import { useCallback, useEffect, useState } from 'react';

const VALID_SORTS = new Set(['newest', 'oldest', 'az', 'za']);

function readSavedSort(storageKey, defaultSort) {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved && VALID_SORTS.has(saved) ? saved : defaultSort;
  } catch {
    return defaultSort;
  }
}

/**
 * Persistent sort preference saved in localStorage, reloading automatically if storageKey changes.
 */
export function usePersistentSort(storageKey = 'threadbook_sort_by', defaultSort = 'newest') {
  const [sortBy, setSortByState] = useState(() => readSavedSort(storageKey, defaultSort));

  useEffect(() => {
    setSortByState(readSavedSort(storageKey, defaultSort));
  }, [storageKey, defaultSort]);

  const setSortBy = useCallback(
    (next) => {
      const normalized = VALID_SORTS.has(next) ? next : defaultSort;
      setSortByState(normalized);
      try {
        localStorage.setItem(storageKey, normalized);
      } catch {
        // Ignore storage quota errors
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('threadbook:sortchange', {
            detail: { key: storageKey, value: normalized },
          })
        );
      }
    },
    [storageKey, defaultSort]
  );

  return [sortBy, setSortBy];
}

export function sortWithPinned(items, sortBy, labelKey = 'name') {
  const list = [...items];
  list.sort((a, b) => {
    if (Boolean(a.is_pinned) !== Boolean(b.is_pinned)) {
      return a.is_pinned ? -1 : 1;
    }
    const aLabel = String(a[labelKey] || '');
    const bLabel = String(b[labelKey] || '');
    if (sortBy === 'az') return aLabel.localeCompare(bLabel);
    if (sortBy === 'za') return bLabel.localeCompare(aLabel);
    if (sortBy === 'oldest') return (a.timestamp || 0) - (b.timestamp || 0);
    return (b.timestamp || 0) - (a.timestamp || 0);
  });
  return list;
}
