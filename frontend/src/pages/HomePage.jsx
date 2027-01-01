import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, List, Pencil, Pin, PinOff, Plus, Search, Star, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { NotebookCoverIcon } from '../components/NotebookIcons';
import { NotebookDialog } from '../components/NotebookDialog';
import { ConfirmAlertDialog } from '../components/Dialog';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { sortWithPinned, usePersistentSort } from '../lib/usePersistentSort';
import { cn } from '../lib/cn';

export function HomePage() {
  const [notebooks, setNotebooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [sortBy, setSortBy] = usePersistentSort('threadbook_sort_notebooks', 'newest');
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem('threadbook_home_view') || 'grid';
    } catch {
      return 'grid';
    }
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState(null);
  const [deletingNotebook, setDeletingNotebook] = useState(null);
  const [saving, setSaving] = useState(false);

  const { refreshTree, starredCount } = useWorkspace();
  const { showToast } = useToast();

  const loadNotebooks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getNotebooks();
      setNotebooks(data.notebooks || []);
    } catch (err) {
      showToast(err.message || 'Failed to load notebooks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadNotebooks();
  }, [loadNotebooks]);

  const setAndPersistView = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('threadbook_home_view', mode);
    } catch {
      // ignore
    }
  };

  const visibleNotebooks = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q
      ? notebooks.filter((n) => n.name.toLowerCase().includes(q))
      : notebooks;
    return sortWithPinned(list, sortBy, 'name');
  }, [notebooks, filter, sortBy]);

  const handleSaveNotebook = async (payload) => {
    setSaving(true);
    try {
      if (editingNotebook) {
        const res = await api.updateNotebook(editingNotebook.id, payload);
        setNotebooks((prev) =>
          prev.map((n) => (n.id === editingNotebook.id ? res.notebook : n))
        );
        showToast('Notebook updated.', 'success');
      } else {
        const res = await api.createNotebook(payload);
        setNotebooks((prev) => [res.notebook, ...prev]);
        showToast('Notebook created.', 'success');
      }
      setFormOpen(false);
      setEditingNotebook(null);
      refreshTree();
    } catch (err) {
      showToast(err.message || 'Could not save notebook.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (nb) => {
    const nextPinned = !nb.is_pinned;
    setNotebooks((prev) =>
      prev.map((n) => (n.id === nb.id ? { ...n, is_pinned: nextPinned } : n))
    );
    try {
      await api.updateNotebook(nb.id, { is_pinned: nextPinned });
      showToast(nextPinned ? `Pinned "${nb.name}".` : `Unpinned "${nb.name}".`, 'success');
      refreshTree();
    } catch (err) {
      setNotebooks((prev) =>
        prev.map((n) => (n.id === nb.id ? { ...n, is_pinned: nb.is_pinned } : n))
      );
      showToast(err.message || 'Could not update pin state.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingNotebook) return;
    const deleted = deletingNotebook;
    setSaving(true);
    try {
      await api.deleteNotebook(deleted.id);
      setNotebooks((prev) => prev.filter((n) => n.id !== deleted.id));
      setDeletingNotebook(null);
      refreshTree();
      showToast(`Moved "${deleted.name}" to Trash.`, 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await api.restoreTrash('notebook', deleted.id);
          setNotebooks((prev) => [deleted, ...prev]);
          refreshTree();
          showToast(`Restored "${deleted.name}".`, 'success');
        },
      });
    } catch (err) {
      showToast(err.message || 'Could not delete notebook.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      breadcrumbs={[{ label: 'Notebooks' }]}
      headerActions={
        <button
          type="button"
          onClick={() => {
            setEditingNotebook(null);
            setFormOpen(true);
          }}
          className="h-8 px-3 rounded-lg bg-brandAccent text-brandFg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110 transition-all focus-visible:outline-2 focus-visible:outline-brandAccent"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>New Notebook</span>
        </button>
      }
    >
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-textHeaderTitle tracking-tight">
              Your Notebooks
            </h1>
            <p className="text-sm text-textHeaderSub mt-1">
              Structured digital notebooks for code, notes, and threaded thoughts.
            </p>
          </div>

          <Link
            to="/starred"
            className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-bgCard border border-borderMain hover:border-amber-500/60 shadow-2xs transition-colors self-start sm:self-auto focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            <Star className="size-4 text-amber-500 fill-amber-500/80 shrink-0" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-medium text-textMain">Star Book</span>
            <span className="px-1.5 py-0.5 rounded-md bg-bgSubtle text-[11px] font-semibold tabular-nums text-textCardSub">
              {starredCount}
            </span>
          </Link>
        </div>

        {/* Filter & Persistent Sort Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
          <div className="relative flex-1">
            <Search
              className="size-4 text-textCardSub absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="filter-notebooks" className="sr-only">
              Filter notebooks
            </label>
            <input
              id="filter-notebooks"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter notebooks..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-bgCard border border-borderMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="sort-notebooks" className="sr-only">
              Sort notebooks
            </label>
            <select
              id="sort-notebooks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-10 px-3 rounded-xl bg-bgCard border border-borderMain text-sm text-textMain cursor-pointer focus:outline-2 focus:outline-brandAccent"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="az">A to Z</option>
              <option value="za">Z to A</option>
            </select>

            <div
              role="group"
              aria-label="View layout"
              className="inline-flex p-1 rounded-xl bg-bgCard border border-borderMain"
            >
              <button
                type="button"
                onClick={() => setAndPersistView('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={cn(
                  'p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                  viewMode === 'grid'
                    ? 'bg-bgSubtle text-brandAccent'
                    : 'text-textCardSub hover:text-textMain'
                )}
              >
                <LayoutGrid className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setAndPersistView('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={cn(
                  'p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                  viewMode === 'list'
                    ? 'bg-bgSubtle text-brandAccent'
                    : 'text-textCardSub hover:text-textMain'
                )}
              >
                <List className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Notebooks List / Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className="h-28 rounded-2xl bg-bgCard border border-borderMain animate-pulse"
              />
            ))}
          </div>
        ) : visibleNotebooks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borderMain bg-bgCard/70 py-14 px-6 text-center">
            <p className="text-base font-semibold text-textHeaderTitle">
              {filter ? 'No matching notebooks' : 'No notebooks yet'}
            </p>
            <p className="text-sm text-textCardSub mt-1 mb-5">
              {filter
                ? 'Try clearing your filter query.'
                : 'Create your first notebook to start organizing sections and threads.'}
            </p>
            {filter ? (
              <button
                type="button"
                onClick={() => setFilter('')}
                className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain"
              >
                Clear filter
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingNotebook(null);
                  setFormOpen(true);
                }}
                className="h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Create Notebook</span>
              </button>
            )}
          </div>
        ) : (
          <ul
            className={cn(
              viewMode === 'grid'
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                : 'flex flex-col gap-3'
            )}
          >
            {visibleNotebooks.map((nb, idx) => (
              <li
                key={nb.id}
                style={{ '--stagger': idx }}
                className={cn(
                  'group tb-card animate-stagger bg-bgCard border rounded-2xl shadow-2xs flex items-center justify-between gap-3 p-4',
                  nb.is_pinned ? 'border-brandAccent/70' : 'border-borderMain hover:border-brandAccent'
                )}
              >
                <Link
                  to={`/notebook/${nb.id}`}
                  className="flex items-center gap-3.5 flex-1 min-w-0 focus-visible:outline-2 focus-visible:outline-brandAccent rounded-xl"
                >
                  <NotebookCoverIcon
                    color={nb.color}
                    className="size-12 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {nb.is_pinned && (
                        <Pin className="size-3.5 text-brandAccent shrink-0" aria-hidden="true" />
                      )}
                      <h2 className="text-base font-semibold text-textMain leading-snug truncate">
                        {nb.name}
                      </h2>
                    </div>
                    <p className="text-xs text-textCardSub mt-1 tabular-nums">
                      {nb.section_count} {nb.section_count === 1 ? 'section' : 'sections'} &middot;{' '}
                      {nb.thread_count} {nb.thread_count === 1 ? 'thread' : 'threads'}
                    </p>
                  </div>
                </Link>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePin(nb)}
                    aria-label={nb.is_pinned ? `Unpin ${nb.name}` : `Pin ${nb.name}`}
                    title={nb.is_pinned ? 'Unpin notebook' : 'Pin notebook'}
                    className={cn(
                      'p-2 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                      nb.is_pinned
                        ? 'text-brandAccent bg-bgSubtle'
                        : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle'
                    )}
                  >
                    {nb.is_pinned ? (
                      <PinOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Pin className="size-4" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNotebook(nb);
                      setFormOpen(true);
                    }}
                    aria-label={`Edit ${nb.name}`}
                    title="Edit notebook"
                    className="p-2 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingNotebook(nb)}
                    aria-label={`Delete ${nb.name}`}
                    title="Delete notebook"
                    className="p-2 rounded-lg text-textCardSub hover:text-red-600 hover:bg-red-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-red-500"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      <NotebookDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingNotebook(null);
        }}
        onSave={handleSaveNotebook}
        initialNotebook={editingNotebook}
        busy={saving}
      />

      <ConfirmAlertDialog
        open={Boolean(deletingNotebook)}
        onClose={() => setDeletingNotebook(null)}
        onConfirm={handleConfirmDelete}
        title={`Delete "${deletingNotebook?.name || 'Notebook'}"?`}
        message="This permanently removes the notebook and all inner sections, threads, blocks, and uploaded attachments."
        confirmLabel="Yes, Delete"
        busy={saving}
      />
    </AppShell>
  );
}
