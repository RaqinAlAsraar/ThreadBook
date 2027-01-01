import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, FileText, Folder, Hash, Search } from 'lucide-react';
import { ModalDialog } from './Dialog';
import { api } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { cn } from '../lib/cn';

const TYPE_META = {
  Notebook: { icon: BookOpen, label: 'Notebook' },
  Section: { icon: Folder, label: 'Section' },
  Thread: { icon: FileText, label: 'Thread' },
  Block: { icon: Hash, label: 'Block' },
};

export function GlobalSearchDialog() {
  const { isSearchOpen, closeSearch } = useWorkspace();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (isSearchOpen) {
      api.getTags().then((res) => setTags(res.tags || [])).catch(() => {});
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setResults([]);
      setActiveIndex(0);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await api.search(trimmed);
        if (!cancelled) {
          setResults(Array.isArray(data) ? data : []);
          setActiveIndex(0);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const selectResult = (item) => {
    if (!item) return;
    closeSearch();
    navigate(item.url);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      selectResult(results[activeIndex]);
    }
  };

  return (
    <ModalDialog
      open={isSearchOpen}
      onClose={closeSearch}
      maxWidthClass="max-w-xl"
      showCloseButton={false}
      className="p-0"
    >
      <div className="-m-6 flex flex-col max-h-[75dvh]">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-borderMain bg-bgHeader">
          <Search className="size-4 text-textCardSub shrink-0" aria-hidden="true" />
          <label htmlFor="global-search-input" className="sr-only">
            Search notebooks, sections, threads, and blocks
          </label>
          <input
            id="global-search-input"
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search notebooks, sections, threads, blocks, or #tag..."
            className="flex-1 min-w-0 bg-transparent text-sm text-textMain placeholder:text-textCardSub focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-textCardSub bg-bgSubtle border border-borderMain rounded">
            Esc
          </kbd>
        </div>

        <div className="overflow-y-auto flex-1 p-2">
          {!query.trim() ? (
            <div className="py-6 px-4 text-center text-sm text-textCardSub space-y-3">
              <p>Type to search across all notebooks, sections, threads, and note blocks (use <code className="font-mono text-xs px-1 py-0.5 rounded bg-bgSubtle">#tag</code> to filter by tag).</p>
              {tags.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {tags.slice(0, 14).map((t) => (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() => setQuery(`#${t.tag}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-bgSubtle border border-borderMain text-xs text-textMain hover:border-brandAccent transition-colors"
                    >
                      <Hash className="size-3 text-brandAccent" aria-hidden="true" />
                      <span>{t.tag}</span>
                      <span className="text-[10px] text-textCardSub tabular-nums">{t.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : loading ? (
            <div className="py-8 px-4 text-center text-sm text-textCardSub">Searching...</div>
          ) : results.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-textCardSub">
              No matches found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul className="space-y-1" role="listbox" aria-label="Search results">
              {results.map((item, idx) => {
                const meta = TYPE_META[item.type] || TYPE_META.Block;
                const Icon = meta.icon;
                const isSelected = idx === activeIndex;
                return (
                  <li key={`${item.type}-${item.id}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => selectResult(item)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={cn(
                        'w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                        isSelected ? 'bg-bgSubtle' : 'hover:bg-bgSubtle/60'
                      )}
                    >
                      <span className="mt-0.5 p-1.5 rounded-lg bg-bgMain border border-borderMain text-brandAccent shrink-0">
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-brandAccent">
                            {meta.label}
                          </span>
                          {item.subtitle && (
                            <span className="text-[11px] text-textCardSub truncate">
                              in {item.subtitle}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-medium text-textMain truncate">{item.title}</div>
                        {item.snippet && (
                          <div className="text-xs text-textCardSub line-clamp-1 mt-0.5">{item.snippet}</div>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
