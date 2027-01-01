import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  FileDown,
  FilePlus2,
  Pencil,
  Pin,
  PinOff,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { SectionFolderIcon, ThreadDocumentIcon } from '../components/NotebookIcons';
import { ItemFormDialog } from '../components/ItemFormDialog';
import { ExportDialog } from '../components/ExportDialog';
import { ConfirmAlertDialog } from '../components/Dialog';
import { MoveDialog } from '../components/MoveDialog';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { sortWithPinned, usePersistentSort } from '../lib/usePersistentSort';
import { cn } from '../lib/cn';

export function SectionPage() {
  const { secId } = useParams();
  const navigate = useNavigate();
  const { refreshTree } = useWorkspace();
  const { showToast } = useToast();

  const [notebook, setNotebook] = useState(null);
  const [section, setSection] = useState(null);
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = usePersistentSort('threadbook_sort_items', 'newest');

  const [threadDialog, setThreadDialog] = useState({ open: false, editing: null });
  const [sectionEditOpen, setSectionEditOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [moveTarget, setMoveTarget] = useState(null);
  const [deleteSectionConfirm, setDeleteSectionConfirm] = useState(false);
  const [exportState, setExportState] = useState({ open: false, scope: 'section', title: '', blocks: [], payload: null });
  const [busy, setBusy] = useState(false);

  const loadSection = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const data = await api.getSection(secId);
      setNotebook(data.notebook);
      setSection(data.section);
      setThreads(data.threads || []);
    } catch (err) {
      setNotFound(true);
      showToast(err.message || 'Section not found.', 'error');
    } finally {
      setLoading(false);
    }
  }, [secId, showToast]);

  useEffect(() => {
    loadSection();
  }, [loadSection]);

  const visibleThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? threads.filter((t) => t.name.toLowerCase().includes(q))
      : threads;
    return sortWithPinned(list, sortBy, 'name');
  }, [threads, search, sortBy]);

  const handleSaveThread = async (name) => {
    setBusy(true);
    try {
      if (threadDialog.editing) {
        const res = await api.updateItem('thread', threadDialog.editing.id, { name });
        setThreads((prev) =>
          prev.map((t) => (t.id === threadDialog.editing.id ? res.item : t))
        );
        showToast('Thread renamed.', 'success');
      } else {
        const res = await api.createItem({
          type: 'thread',
          name,
          notebook_id: notebook.id,
          section_id: Number(secId),
        });
        setThreads((prev) => [res.item, ...prev]);
        showToast('Thread created.', 'success');
      }
      setThreadDialog({ open: false, editing: null });
      refreshTree();
    } catch (err) {
      showToast(err.message || 'Could not save thread.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSectionPin = async () => {
    if (!section) return;
    const nextPinned = !section.is_pinned;
    setSection((prev) => ({ ...prev, is_pinned: nextPinned }));
    try {
      const res = await api.updateItem('section', secId, { is_pinned: nextPinned });
      setSection(res.item);
      showToast(nextPinned ? 'Section pinned.' : 'Section unpinned.', 'success');
      refreshTree();
    } catch (err) {
      loadSection();
      showToast(err.message || 'Could not update pin.', 'error');
    }
  };

  const handleToggleSectionStar = async () => {
    if (!section) return;
    const nextStarred = !section.is_starred;
    setSection((prev) => ({ ...prev, is_starred: nextStarred }));
    try {
      const res = await api.updateItem('section', secId, { is_starred: nextStarred });
      setSection(res.item);
      showToast(nextStarred ? 'Added to Star Book.' : 'Removed from Star Book.', 'success');
      refreshTree();
    } catch (err) {
      loadSection();
      showToast(err.message || 'Could not update star.', 'error');
    }
  };

  const handleToggleThreadPin = async (th) => {
    const nextPinned = !th.is_pinned;
    setThreads((prev) =>
      prev.map((t) => (t.id === th.id ? { ...t, is_pinned: nextPinned } : t))
    );
    try {
      await api.updateItem('thread', th.id, { is_pinned: nextPinned });
      showToast(nextPinned ? 'Thread pinned.' : 'Thread unpinned.', 'success');
      refreshTree();
    } catch (err) {
      loadSection();
      showToast(err.message || 'Could not update pin.', 'error');
    }
  };

  const handleToggleThreadStar = async (th) => {
    const nextStarred = !th.is_starred;
    setThreads((prev) =>
      prev.map((t) => (t.id === th.id ? { ...t, is_starred: nextStarred } : t))
    );
    try {
      await api.updateItem('thread', th.id, { is_starred: nextStarred });
      showToast(nextStarred ? 'Added to Star Book.' : 'Removed from Star Book.', 'success');
      refreshTree();
    } catch (err) {
      loadSection();
      showToast(err.message || 'Could not update star.', 'error');
    }
  };

  const handleExportSection = async () => {
    try {
      const payload = await api.exportSection(secId);
      setExportState({
        open: true,
        scope: 'section',
        title: section.name,
        blocks: [],
        payload,
      });
    } catch (err) {
      showToast(err.message || 'Could not load section export.', 'error');
    }
  };

  const handleExportThread = async (th) => {
    try {
      const data = await api.getThread(th.id);
      setExportState({
        open: true,
        scope: 'thread',
        title: th.name,
        blocks: data.blocks || [],
        payload: null,
      });
    } catch (err) {
      showToast(err.message || 'Could not load thread export.', 'error');
    }
  };

  const handleDeleteThread = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy(true);
    try {
      await api.deleteItem('thread', target.id);
      setThreads((prev) => prev.filter((t) => t.id !== target.id));
      setDeleteTarget(null);
      refreshTree();
      showToast(`Moved "${target.name}" to Trash.`, 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await api.restoreTrash('thread', target.id);
          loadSection();
          refreshTree();
          showToast(`Restored "${target.name}".`, 'success');
        },
      });
    } catch (err) {
      showToast(err.message || 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRenameSection = async (name) => {
    setBusy(true);
    try {
      const res = await api.updateItem('section', secId, { name });
      setSection(res.item);
      setSectionEditOpen(false);
      showToast('Section renamed.', 'success');
      refreshTree();
    } catch (err) {
      showToast(err.message || 'Rename failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSection = async () => {
    setBusy(true);
    try {
      await api.deleteItem('section', secId);
      refreshTree();
      showToast('Section moved to Trash.', 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await api.restoreTrash('section', Number(secId));
          refreshTree();
          navigate(`/section/${secId}`);
          showToast('Section restored.', 'success');
        },
      });
      navigate(notebook ? `/notebook/${notebook.id}` : '/');
    } catch (err) {
      showToast(err.message || 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const nbColor = notebook?.color || '#592721';

  return (
    <AppShell
      breadcrumbs={[
        notebook ? { label: notebook.name, to: `/notebook/${notebook.id}` } : { label: 'Notebook' },
        { label: section?.name || 'Section' },
      ]}
      headerActions={
        section && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportSection}
              className="h-8 px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-textMain text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <FileDown className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={() => setThreadDialog({ open: true, editing: null })}
              className="h-8 px-3 rounded-lg bg-brandAccent text-brandFg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110 transition-all"
            >
              <FilePlus2 className="size-3.5" aria-hidden="true" />
              <span>New Thread</span>
            </button>
          </div>
        )
      }
    >
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loading ? (
          <div className="space-y-4">
            <div className="h-20 rounded-2xl bg-bgCard border border-borderMain animate-pulse" />
            <div className="h-24 rounded-2xl bg-bgCard border border-borderMain animate-pulse" />
          </div>
        ) : notFound || !section ? (
          <div className="rounded-2xl border border-borderMain bg-bgCard p-10 text-center">
            <h1 className="text-lg font-semibold text-textMain">Section not found</h1>
            <Link
              to="/"
              className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Back to Notebooks</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Section Context Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-borderMain">
              <div className="flex items-center gap-3.5 min-w-0">
                <SectionFolderIcon color={nbColor} className="size-11 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded-md bg-bgSubtle border border-borderMain text-[10px] font-semibold uppercase tracking-wide text-textMain">
                      Section
                    </span>
                    {notebook && (
                      <Link
                        to={`/notebook/${notebook.id}`}
                        className="text-xs text-textCardSub hover:text-brandAccent truncate"
                      >
                        in {notebook.name}
                      </Link>
                    )}
                  </div>
                  <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-textHeaderTitle truncate">
                    {section.name}
                  </h1>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleSectionStar}
                  className={cn(
                    'h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                    section.is_starred
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-600'
                      : 'bg-bgCard border-borderMain hover:border-amber-500/40 text-textMain'
                  )}
                >
                  <Star className={cn('size-3.5', section.is_starred && 'fill-amber-500 text-amber-500')} aria-hidden="true" />
                  <span>{section.is_starred ? 'Starred' : 'Star'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleSectionPin}
                  className={cn(
                    'h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                    section.is_pinned
                      ? 'bg-bgSubtle border-brandAccent text-brandAccent'
                      : 'bg-bgCard border-borderMain hover:border-brandAccent text-textMain'
                  )}
                >
                  {section.is_pinned ? (
                    <PinOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Pin className="size-3.5" aria-hidden="true" />
                  )}
                  <span>{section.is_pinned ? 'Unpin' : 'Pin'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSectionEditOpen(true)}
                  className="h-8 px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-xs font-medium text-textMain inline-flex items-center gap-1.5"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  <span>Rename</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteSectionConfirm(true)}
                  className="h-8 px-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 hover:bg-red-500/15 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            {/* Search & Persistent Sort */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
              <div className="relative flex-1">
                <Search
                  className="size-4 text-textCardSub absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="search-section-threads" className="sr-only">
                  Search threads
                </label>
                <input
                  id="search-section-threads"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search threads in this section..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-bgCard border border-borderMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
                />
              </div>

              <label htmlFor="sort-section-threads" className="sr-only">
                Sort threads
              </label>
              <select
                id="sort-section-threads"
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

            {/* Threads */}
            {visibleThreads.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-borderMain bg-bgCard/70 py-14 px-6 text-center">
                <p className="text-base font-semibold text-textHeaderTitle">No threads found</p>
                <p className="text-sm text-textCardSub mt-1 mb-5">
                  Create a thread inside this section to start capturing blocks.
                </p>
                <button
                  type="button"
                  onClick={() => setThreadDialog({ open: true, editing: null })}
                  className="h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium inline-flex items-center gap-1.5"
                >
                  <FilePlus2 className="size-4" aria-hidden="true" />
                  <span>New Thread</span>
                </button>
              </div>
            ) : (
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {visibleThreads.map((th, idx) => (
                  <li
                    key={th.id}
                    style={{ '--stagger': idx }}
                    className={cn(
                      'group tb-card animate-stagger bg-bgCard border rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-2',
                      th.is_pinned ? 'border-brandAccent/70' : 'border-borderMain hover:border-brandAccent'
                    )}
                  >
                    <Link
                      to={`/thread/${th.id}`}
                      className="flex items-center gap-3.5 flex-1 min-w-0 focus-visible:outline-2 focus-visible:outline-brandAccent rounded-xl"
                    >
                      <ThreadDocumentIcon
                        color={nbColor}
                        className="size-10 shrink-0 transition-transform duration-150 group-hover:scale-105"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1">
                          {th.is_pinned && (
                            <Pin className="size-3 text-brandAccent shrink-0" aria-hidden="true" />
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-bgMain border border-borderMain text-[10px] font-semibold uppercase tracking-wide text-brandAccent">
                            Thread
                          </span>
                          <span className="text-[11px] text-textCardSub tabular-nums">
                            {th.block_count ?? 0} {th.block_count === 1 ? 'block' : 'blocks'}
                          </span>
                        </div>
                        <h2 className="text-base font-semibold text-textMain truncate">
                          {th.name}
                        </h2>
                      </div>
                    </Link>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleThreadStar(th)}
                        aria-label={th.is_starred ? `Unstar ${th.name}` : `Star ${th.name}`}
                        title={th.is_starred ? 'Remove from Star Book' : 'Add to Star Book'}
                        className={cn(
                          'p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-amber-500',
                          th.is_starred
                            ? 'text-amber-500 bg-amber-500/10'
                            : 'text-textCardSub hover:text-amber-500 hover:bg-bgSubtle'
                        )}
                      >
                        <Star className={cn('size-4', th.is_starred && 'fill-amber-500')} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleThreadPin(th)}
                        aria-label={th.is_pinned ? `Unpin ${th.name}` : `Pin ${th.name}`}
                        title={th.is_pinned ? 'Unpin' : 'Pin'}
                        className={cn(
                          'p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                          th.is_pinned
                            ? 'text-brandAccent bg-bgSubtle'
                            : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle'
                        )}
                      >
                        {th.is_pinned ? (
                          <PinOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Pin className="size-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMoveTarget({
                            type: 'thread',
                            item: th,
                            currentNotebookId: notebook?.id,
                            currentSectionId: Number(secId),
                          })
                        }
                        aria-label={`Move ${th.name}`}
                        title="Move thread"
                        className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                      >
                        <ArrowRightLeft className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportThread(th)}
                        aria-label={`Export ${th.name}`}
                        title="Export thread"
                        className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                      >
                        <FileDown className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setThreadDialog({ open: true, editing: th })}
                        aria-label={`Rename ${th.name}`}
                        title="Rename thread"
                        className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(th)}
                        aria-label={`Delete ${th.name}`}
                        title="Delete thread"
                        className="p-1.5 rounded-lg text-textCardSub hover:text-red-600 hover:bg-red-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-red-500"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>

      <ItemFormDialog
        open={threadDialog.open}
        onClose={() => setThreadDialog({ open: false, editing: null })}
        onSave={handleSaveThread}
        itemType="thread"
        initialName={threadDialog.editing?.name || ''}
        isEditing={Boolean(threadDialog.editing)}
        busy={busy}
      />

      <ItemFormDialog
        open={sectionEditOpen}
        onClose={() => setSectionEditOpen(false)}
        onSave={handleRenameSection}
        itemType="section"
        initialName={section?.name || ''}
        isEditing
        busy={busy}
      />

      <ExportDialog
        open={exportState.open}
        onClose={() => setExportState((prev) => ({ ...prev, open: false }))}
        scope={exportState.scope}
        title={exportState.title}
        blocks={exportState.blocks}
        exportPayload={exportState.payload}
      />

      <ConfirmAlertDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteThread}
        title={`Delete Thread "${deleteTarget?.name || ''}"?`}
        message="This permanently removes the thread and all blocks inside it."
        confirmLabel="Yes, Delete"
        busy={busy}
      />

      <ConfirmAlertDialog
        open={deleteSectionConfirm}
        onClose={() => setDeleteSectionConfirm(false)}
        onConfirm={handleDeleteSection}
        title={`Delete Section "${section?.name || ''}"?`}
        message="This permanently removes the section and all threads inside it."
        confirmLabel="Yes, Delete"
        busy={busy}
      />
      <MoveDialog
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        target={moveTarget}
        onMoved={() => loadSection()}
      />
    </AppShell>
  );
}
