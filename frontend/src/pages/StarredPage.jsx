import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pin, PinOff, Search, Star } from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { SectionFolderIcon, ThreadDocumentIcon } from '../components/NotebookIcons';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { sortWithPinned, usePersistentSort } from '../lib/usePersistentSort';
import { cn } from '../lib/cn';

export function StarredPage() {
  const { refreshTree } = useWorkspace();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = usePersistentSort('threadbook_sort_items', 'newest');

  const loadStarred = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getStarred();
      setItems(data.items || []);
    } catch (err) {
      showToast(err.message || 'Failed to load Star Book.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadStarred();
  }, [loadStarred]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.notebook_name || ''} ${item.section_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortWithPinned(filtered, sortBy, 'name');
  }, [items, typeFilter, search, sortBy]);

  const handleUnstar = async (item) => {
    setItems((prev) => prev.filter((it) => !(it.id === item.id && it.type === item.type)));
    try {
      await api.updateItem(item.type, item.id, { is_starred: false });
      showToast(`Removed "${item.name}" from Star Book.`, 'success');
      refreshTree();
    } catch (err) {
      loadStarred();
      showToast(err.message || 'Could not update star.', 'error');
    }
  };

  const handleTogglePin = async (item) => {
    const nextPinned = !item.is_pinned;
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id && it.type === item.type ? { ...it, is_pinned: nextPinned } : it
      )
    );
    try {
      await api.updateItem(item.type, item.id, { is_pinned: nextPinned });
      showToast(nextPinned ? 'Pinned.' : 'Unpinned.', 'success');
      refreshTree();
    } catch (err) {
      loadStarred();
      showToast(err.message || 'Could not update pin.', 'error');
    }
  };

  return (
    <AppShell breadcrumbs={[{ label: 'Star Book' }]}>
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-borderMain">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="size-12 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
              <Star className="size-6 fill-amber-500/80" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-textHeaderTitle truncate">
                Star Book
              </h1>
              <p className="text-xs sm:text-sm text-textHeaderSub mt-0.5 tabular-nums">
                Starred folders and threads collected from all your notebooks ({items.length}).
              </p>
            </div>
          </div>
        </div>

        {/* Filter & Persistent Sort */}
        <div className="flex flex-col md:flex-row md:items-center gap-3 mb-6">
          <div
            role="group"
            aria-label="Filter starred items"
            className="inline-flex p-1 rounded-xl bg-bgCard border border-borderMain self-start shrink-0"
          >
            {[
              { id: 'all', label: 'All' },
              { id: 'section', label: 'Folders' },
              { id: 'thread', label: 'Threads' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                aria-pressed={typeFilter === tab.id}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                  typeFilter === tab.id
                    ? 'bg-brandAccent text-brandFg'
                    : 'text-textCardSub hover:text-textMain'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1">
            <Search
              className="size-4 text-textCardSub absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="search-starred" className="sr-only">
              Search Star Book
            </label>
            <input
              id="search-starred"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter starred folders, threads, or source notebook..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-bgCard border border-borderMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
            />
          </div>

          <label htmlFor="sort-starred" className="sr-only">
            Sort starred items
          </label>
          <select
            id="sort-starred"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-10 px-3 rounded-xl bg-bgCard border border-borderMain text-sm text-textMain cursor-pointer focus:outline-2 focus:outline-brandAccent"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="az">A to Z</option>
            <option value="za">Z to A</option>
          </select>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className="h-24 rounded-2xl bg-bgCard border border-borderMain animate-pulse"
              />
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borderMain bg-bgCard/70 py-14 px-6 text-center">
            <p className="text-base font-semibold text-textHeaderTitle">
              {items.length === 0 ? 'Your Star Book is empty' : 'No matching starred items'}
            </p>
            <p className="text-sm text-textCardSub mt-1 mb-5">
              {items.length === 0
                ? 'Click the star icon on any folder (section) or thread inside your notebooks to collect it here.'
                : 'Try adjusting your search or filter.'}
            </p>
            <Link
              to="/"
              className="inline-flex items-center h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium"
            >
              Browse Notebooks
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleItems.map((item, idx) => {
              const isSection = item.type === 'section';
              const href = isSection ? `/section/${item.id}` : `/thread/${item.id}`;
              const color = item.notebook_color || '#592721';
              const countLabel = isSection
                ? `${item.thread_count ?? 0} ${item.thread_count === 1 ? 'thread' : 'threads'}`
                : `${item.block_count ?? 0} ${item.block_count === 1 ? 'block' : 'blocks'}`;

              return (
                <li
                  key={`${item.type}-${item.id}`}
                  style={{ '--stagger': idx }}
                  className={cn(
                    'group tb-card animate-stagger bg-bgCard border rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3',
                    item.is_pinned ? 'border-brandAccent/70' : 'border-borderMain hover:border-brandAccent'
                  )}
                >
                  <Link
                    to={href}
                    className="flex items-center gap-3.5 flex-1 min-w-0 focus-visible:outline-2 focus-visible:outline-brandAccent rounded-xl"
                  >
                    {isSection ? (
                      <SectionFolderIcon color={color} className="size-10 shrink-0" />
                    ) : (
                      <ThreadDocumentIcon color={color} className="size-10 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        {item.is_pinned && (
                          <Pin className="size-3 text-brandAccent shrink-0" aria-hidden="true" />
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-bgSubtle border border-borderMain text-[10px] font-semibold uppercase tracking-wide text-textMain">
                          {isSection ? 'Folder' : 'Thread'}
                        </span>
                        <span className="text-[11px] text-textCardSub truncate">
                          from {item.notebook_name}
                          {item.section_name ? ` / ${item.section_name}` : ''}
                        </span>
                      </div>
                      <h2 className="text-base font-semibold text-textMain truncate">
                        {item.name}
                      </h2>
                      <p className="text-[11px] text-textCardSub tabular-nums mt-0.5">{countLabel}</p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(item)}
                      aria-label={item.is_pinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
                      title={item.is_pinned ? 'Unpin' : 'Pin'}
                      className={cn(
                        'p-2 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                        item.is_pinned
                          ? 'text-brandAccent bg-bgSubtle'
                          : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle'
                      )}
                    >
                      {item.is_pinned ? (
                        <PinOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Pin className="size-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUnstar(item)}
                      aria-label={`Remove ${item.name} from Star Book`}
                      title="Remove from Star Book"
                      className="p-2 rounded-lg text-amber-500 hover:bg-amber-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
                    >
                      <Star className="size-4 fill-amber-500" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </AppShell>
  );
}
