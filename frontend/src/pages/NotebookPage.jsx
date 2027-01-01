import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  FileDown,
  FilePlus2,
  FolderPlus,
  Pencil,
  Pin,
  PinOff,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { NotebookCoverIcon, SectionFolderIcon, ThreadDocumentIcon } from '../components/NotebookIcons';
import { ItemFormDialog } from '../components/ItemFormDialog';
import { NotebookDialog } from '../components/NotebookDialog';
import { ExportDialog } from '../components/ExportDialog';
import { ConfirmAlertDialog } from '../components/Dialog';
import { MoveDialog } from '../components/MoveDialog';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { sortWithPinned, usePersistentSort } from '../lib/usePersistentSort';
import { cn } from '../lib/cn';

export function NotebookPage() {
  const { nbId } = useParams();
  const navigate = useNavigate();
  const { refreshTree } = useWorkspace();
  const { showToast } = useToast();

  const [notebook, setNotebook] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = usePersistentSort('threadbook_sort_items', 'newest');

  const [itemDialog, setItemDialog] = useState({ open: false, type: 'section', editing: null });
  const [notebookEditOpen, setNotebookEditOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [moveTarget, setMoveTarget] = useState(null);
  const [deleteNotebookConfirm, setDeleteNotebookConfirm] = useState(false);
  const [exportState, setExportState] = useState({ open: false, scope: 'notebook', title: '', blocks: [], payload: null });
  const [busy, setBusy] = useState(false);

  const loadNotebook = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const data = await api.getNotebook(nbId);
      setNotebook(data.notebook);
      setItems(data.items || []);
    } catch (err) {
      setNotFound(true);
      showToast(err.message || 'Notebook not found.', 'error');
    } finally {
      setLoading(false);
    }
  }, [nbId, showToast]);

  useEffect(() => {
    loadNotebook();
  }, [loadNotebook]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
    return sortWithPinned(list, sortBy, 'name');
  }, [items, typeFilter, search, sortBy]);

  const handleSaveItem = async (name) => {
    setBusy(true);
    try {
      if (itemDialog.editing) {
        const res = await api.updateItem(itemDialog.type, itemDialog.editing.id, { name });
        setItems((prev) =>
          prev.map((it) =>
            it.id === itemDialog.editing.id && it.type === itemDialog.type ? res.item : it
          )
        );
        showToast(`${itemDialog.type === 'section' ? 'Section' : 'Thread'} renamed.`, 'success');
      } else {
        const res = await api.createItem({
          type: itemDialog.type,
          name,
          notebook_id: Number(nbId),
        });
        setItems((prev) => [res.item, ...prev]);
        showToast(`${itemDialog.type === 'section' ? 'Section' : 'Thread'} created.`, 'success');
      }
      setItemDialog({ open: false, type: 'section', editing: null });
      refreshTree();
    } catch (err) {
      showToast(err.message || 'Could not save item.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleItemPin = async (item) => {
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
      loadNotebook();
      showToast(err.message || 'Could not update pin.', 'error');
    }
  };

  const handleToggleItemStar = async (item) => {
    const nextStarred = !item.is_starred;
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id && it.type === item.type ? { ...it, is_starred: nextStarred } : it
      )
    );
    try {
      await api.updateItem(item.type, item.id, { is_starred: nextStarred });
      showToast(nextStarred ? 'Added to Star Book.' : 'Removed from Star Book.', 'success');
      refreshTree();
    } catch (err) {
      loadNotebook();
      showToast(err.message || 'Could not update star.', 'error');
    }
  };

  const handleExportItem = async (item) => {
    try {
      if (item.type === 'section') {
        const payload = await api.exportSection(item.id);
        setExportState({
          open: true,
          scope: 'section',
          title: item.name,
          blocks: [],
          payload,
        });
      } else {
        const data = await api.getThread(item.id);
        setExportState({
          open: true,
          scope: 'thread',
          title: item.name,
          blocks: data.blocks || [],
          payload: null,
        });
      }
    } catch (err) {
      showToast(err.message || 'Could not load export data.', 'error');
    }
  };

  const handleExportNotebook = async () => {
    try {
      const payload = await api.exportNotebook(nbId);
      setExportState({
        open: true,
        scope: 'notebook',
        title: notebook.name,
        blocks: [],
        payload,
      });
    } catch (err) {
      showToast(err.message || 'Could not load notebook export.', 'error');
    }
  };

  const handleDeleteItem = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy(true);
    try {
      await api.deleteItem(target.type, target.id);
      setItems((prev) =>
        prev.filter((it) => !(it.id === target.id && it.type === target.type))
      );
      setDeleteTarget(null);
      refreshTree();
      showToast(`Moved "${target.name}" to Trash.`, 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await api.restoreTrash(target.type, target.id);
          loadNotebook();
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

  const handleUpdateNotebook = async (payload) => {
    setBusy(true);
    try {
      const res = await api.updateNotebook(nbId, payload);
      setNotebook(res.notebook);
      setNotebookEditOpen(false);
      showToast('Notebook updated.', 'success');
      refreshTree();
    } catch (err) {
      showToast(err.message || 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNotebookPin = async () => {
    if (!notebook) return;
    const nextPinned = !notebook.is_pinned;
    setNotebook((prev) => ({ ...prev, is_pinned: nextPinned }));
    try {
      const res = await api.updateNotebook(nbId, { is_pinned: nextPinned });
      setNotebook(res.notebook);
      showToast(nextPinned ? 'Notebook pinned.' : 'Notebook unpinned.', 'success');
      refreshTree();
    } catch (err) {
      loadNotebook();
      showToast(err.message || 'Could not update pin.', 'error');
    }
  };

  const handleDeleteNotebook = async () => {
    setBusy(true);
    try {
      await api.deleteNotebook(nbId);
      refreshTree();
      showToast('Notebook moved to Trash.', 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await api.restoreTrash('notebook', Number(nbId));
          refreshTree();
          navigate(`/notebook/${nbId}`);
          showToast('Notebook restored.', 'success');
        },
      });
      navigate('/');
    } catch (err) {
      showToast(err.message || 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const nbColor = notebook?.color || '#592721';

  return (
    <AppShell
      breadcrumbs={[{ label: notebook?.name || 'Notebook' }]}
      headerActions={
        notebook && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportNotebook}
              className="h-8 px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-textMain text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <FileDown className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={() => setItemDialog({ open: true, type: 'section', editing: null })}
              className="h-8 px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-textMain text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <FolderPlus className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New Section</span>
              <span className="sm:hidden">Section</span>
            </button>
            <button
              type="button"
              onClick={() => setItemDialog({ open: true, type: 'thread', editing: null })}
              className="h-8 px-3 rounded-lg bg-brandAccent text-brandFg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110 transition-all"
            >
              <FilePlus2 className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New Thread</span>
              <span className="sm:hidden">Thread</span>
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
        ) : notFound || !notebook ? (
          <div className="rounded-2xl border border-borderMain bg-bgCard p-10 text-center">
            <h1 className="text-lg font-semibold text-textMain">Notebook not found</h1>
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
            {/* Notebook Context Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-borderMain">
              <div className="flex items-center gap-3.5 min-w-0">
                <NotebookCoverIcon color={nbColor} isOpen className="size-12 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {notebook.is_pinned && (
                      <Pin className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
                    )}
                    <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-textHeaderTitle truncate">
                      {notebook.name}
                    </h1>
                  </div>
                  <p className="text-xs sm:text-sm text-textHeaderSub mt-0.5 tabular-nums">
                    Organize sections and standalone threads inside this notebook.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleNotebookPin}
                  className={cn(
                    'h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                    notebook.is_pinned
                      ? 'bg-bgSubtle border-brandAccent text-brandAccent'
                      : 'bg-bgCard border-borderMain hover:border-brandAccent text-textMain'
                  )}
                >
                  {notebook.is_pinned ? (
                    <PinOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Pin className="size-3.5" aria-hidden="true" />
                  )}
                  <span>{notebook.is_pinned ? 'Unpin' : 'Pin'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotebookEditOpen(true)}
                  className="h-8 px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-xs font-medium text-textMain inline-flex items-center gap-1.5"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteNotebookConfirm(true)}
                  className="h-8 px-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 hover:bg-red-500/15 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            {/* Filter & Persistent Sort Bar */}
            <div className="flex flex-col md:flex-row md:items-center gap-3 mb-6">
              <div
                role="group"
                aria-label="Filter item types"
                className="inline-flex p-1 rounded-xl bg-bgCard border border-borderMain self-start shrink-0"
              >
                {[
                  { id: 'all', label: 'All' },
                  { id: 'section', label: 'Sections' },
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
                <label htmlFor="search-notebook-items" className="sr-only">
                  Search sections and threads
                </label>
                <input
                  id="search-notebook-items"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search sections and threads..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-bgCard border border-borderMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
                />
              </div>

              <label htmlFor="sort-notebook-items" className="sr-only">
                Sort items
              </label>
              <select
                id="sort-notebook-items"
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

            {/* Items List */}
            {visibleItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-borderMain bg-bgCard/70 py-14 px-6 text-center">
                <p className="text-base font-semibold text-textHeaderTitle">No items found</p>
                <p className="text-sm text-textCardSub mt-1 mb-5">
                  Create a Section to group related threads, or start a Thread directly.
                </p>
                <div className="flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setItemDialog({ open: true, type: 'section', editing: null })}
                    className="h-9 px-4 rounded-xl bg-bgCard border border-borderMain text-sm font-medium text-textMain"
                  >
                    New Section
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemDialog({ open: true, type: 'thread', editing: null })}
                    className="h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium"
                  >
                    New Thread
                  </button>
                </div>
              </div>
            ) : (
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {visibleItems.map((item, idx) => {
                  const isSection = item.type === 'section';
                  const href = isSection ? `/section/${item.id}` : `/thread/${item.id}`;
                  const countLabel = isSection
                    ? `${item.thread_count ?? 0} ${item.thread_count === 1 ? 'thread' : 'threads'}`
                    : `${item.block_count ?? 0} ${item.block_count === 1 ? 'block' : 'blocks'}`;

                  return (
                    <li
                      key={`${item.type}-${item.id}`}
                      style={{ '--stagger': idx }}
                      className={cn(
                        'group tb-card animate-stagger bg-bgCard border rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-2',
                        item.is_pinned ? 'border-brandAccent/70' : 'border-borderMain hover:border-brandAccent'
                      )}
                    >
                      <Link
                        to={href}
                        className="flex items-center gap-3.5 flex-1 min-w-0 focus-visible:outline-2 focus-visible:outline-brandAccent rounded-xl"
                      >
                        {isSection ? (
                          <SectionFolderIcon
                            color={nbColor}
                            className="size-10 shrink-0 transition-transform duration-150 group-hover:scale-105"
                          />
                        ) : (
                          <ThreadDocumentIcon
                            color={nbColor}
                            className="size-10 shrink-0 transition-transform duration-150 group-hover:scale-105"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 mb-1">
                            {item.is_pinned && (
                              <Pin className="size-3 text-brandAccent shrink-0" aria-hidden="true" />
                            )}
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide border',
                                isSection
                                  ? 'bg-bgSubtle text-textMain border-borderMain'
                                  : 'bg-bgMain text-brandAccent border-borderMain'
                              )}
                            >
                              {isSection ? 'Section' : 'Thread'}
                            </span>
                            <span className="text-[11px] text-textCardSub tabular-nums">
                              {countLabel}
                            </span>
                          </div>
                          <h2 className="text-base font-semibold text-textMain truncate">
                            {item.name}
                          </h2>
                        </div>
                      </Link>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleItemStar(item)}
                          aria-label={item.is_starred ? `Unstar ${item.name}` : `Star ${item.name}`}
                          title={item.is_starred ? 'Remove from Star Book' : 'Add to Star Book'}
                          className={cn(
                            'p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-amber-500',
                            item.is_starred
                              ? 'text-amber-500 bg-amber-500/10'
                              : 'text-textCardSub hover:text-amber-500 hover:bg-bgSubtle'
                          )}
                        >
                          <Star className={cn('size-4', item.is_starred && 'fill-amber-500')} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleItemPin(item)}
                          aria-label={item.is_pinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
                          title={item.is_pinned ? 'Unpin' : 'Pin'}
                          className={cn(
                            'p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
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
                        {!isSection && (
                          <button
                            type="button"
                            onClick={() =>
                              setMoveTarget({
                                type: 'thread',
                                item,
                                currentNotebookId: nbId,
                                currentSectionId: item.section_id ?? null,
                              })
                            }
                            aria-label={`Move ${item.name}`}
                            title="Move thread"
                            className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                          >
                            <ArrowRightLeft className="size-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleExportItem(item)}
                          aria-label={`Export ${item.name}`}
                          title={`Export ${item.type}`}
                          className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                        >
                          <FileDown className="size-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setItemDialog({ open: true, type: item.type, editing: item })
                          }
                          aria-label={`Rename ${item.name}`}
                          title="Rename"
                          className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.name}`}
                          title="Delete"
                          className="p-1.5 rounded-lg text-textCardSub hover:text-red-600 hover:bg-red-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-red-500"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </main>

      <ItemFormDialog
        open={itemDialog.open}
        onClose={() => setItemDialog({ open: false, type: 'section', editing: null })}
        onSave={handleSaveItem}
        itemType={itemDialog.type}
        initialName={itemDialog.editing?.name || ''}
        isEditing={Boolean(itemDialog.editing)}
        busy={busy}
      />

      <NotebookDialog
        open={notebookEditOpen}
        onClose={() => setNotebookEditOpen(false)}
        onSave={handleUpdateNotebook}
        initialNotebook={notebook}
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
        onConfirm={handleDeleteItem}
        title={`Delete ${deleteTarget?.type === 'section' ? 'Section' : 'Thread'} "${deleteTarget?.name || ''}"?`}
        message="This action cannot be undone. All inner threads, blocks, and attachments will be permanently deleted."
        confirmLabel="Yes, Delete"
        busy={busy}
      />

      <ConfirmAlertDialog
        open={deleteNotebookConfirm}
        onClose={() => setDeleteNotebookConfirm(false)}
        onConfirm={handleDeleteNotebook}
        title={`Delete Notebook "${notebook?.name || ''}"?`}
        message="This permanently removes the notebook and everything inside it."
        confirmLabel="Yes, Delete"
        busy={busy}
      />
      <MoveDialog
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        target={moveTarget}
        onMoved={() => loadNotebook()}
      />
    </AppShell>
  );
}
