import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  BookOpenCheck,
  Check,
  Copy,
  FileDown,
  FileUp,
  Link2,
  ListOrdered,
  Minimize2,
  Pencil,
  PenLine,
  Pin,
  PinOff,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { WriterPad } from '../components/WriterPad';
import { ExportDialog } from '../components/ExportDialog';
import { ImportBlocksDialog } from '../components/ImportBlocksDialog';
import { ImageLightboxDialog } from '../components/ImageLightboxDialog';
import { ItemFormDialog } from '../components/ItemFormDialog';
import { ConfirmAlertDialog } from '../components/Dialog';
import { MoveDialog } from '../components/MoveDialog';
import { TagPills } from '../components/TagControls';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { toggleMarkdownTask } from '../lib/markdown';
import { ELEMENT_KINDS, serializeElementBlock, toDateKey } from '../lib/dynamicElements';
import { sortWithPinned, usePersistentSort } from '../lib/usePersistentSort';
import { cn } from '../lib/cn';

const EMPTY_DRAFT = { title: '', author: '', content: '', tags: [], dateMode: 'auto', customDate: '' };

export function ThreadPage() {
  const { thId } = useParams();
  const [searchParams] = useSearchParams();
  const highlightedBlockId = Number(searchParams.get('block') || 0);

  const { refreshTree, config } = useWorkspace();
  const { showToast } = useToast();
  const maxPinned = config.max_pinned_blocks || 5;

  const [notebook, setNotebook] = useState(null);
  const [section, setSection] = useState(null);
  const [thread, setThread] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = usePersistentSort(`threadbook_sort_thread_${thId}`, 'newest');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [activeTag, setActiveTag] = useState('');

  // Responsive Writer Pad state:
  // - On xl+ (>=1280px): remains docked to the side by default until hidden or viewport shrinks.
  // - When hidden (on small screens or after user hides/closes it), opening it launches fullscreen automatically.
  const [isWideDesktop, setIsWideDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [writerOpen, setWriterOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [writerFullscreen, setWriterFullscreen] = useState(false);
  const [editingBlock, setEditingBlock] = useState(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [savingBlock, setSavingBlock] = useState(false);

  // Dialogs & feedback
  const [copiedId, setCopiedId] = useState(null);
  const [exportState, setExportState] = useState({ open: false, scope: 'thread', blocks: [] });
  const [importOpen, setImportOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteBlockTarget, setDeleteBlockTarget] = useState(null);
  const [moveTarget, setMoveTarget] = useState(null);
  const [backlinks, setBacklinks] = useState([]);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [elementMenuOpen, setElementMenuOpen] = useState(false);
  const [jumpedBlockId, setJumpedBlockId] = useState(null);
  const [lightboxImage, setLightboxImage] = useState({ src: '', alt: '' });
  const [busy, setBusy] = useState(false);

  const loadThread = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const data = await api.getThread(thId);
      setNotebook(data.notebook);
      setSection(data.section);
      setThread(data.thread);
      setBlocks(data.blocks || []);
      api.getBacklinks(thId).then((res) => setBacklinks(res.backlinks || [])).catch(() => setBacklinks([]));
    } catch (err) {
      setNotFound(true);
      showToast(err.message || 'Thread not found.', 'error');
    } finally {
      setLoading(false);
    }
  }, [thId, showToast]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const handleResize = (e) => {
      setIsWideDesktop(e.matches);
      if (!e.matches) {
        setWriterOpen((open) => (open && !writerFullscreen ? false : open));
      }
    };
    setIsWideDesktop(mq.matches);
    mq.addEventListener('change', handleResize);
    return () => mq.removeEventListener('change', handleResize);
  }, [writerFullscreen]);

  useEffect(() => {
    loadThread();
    setEditingBlock(null);
    setDraft(EMPTY_DRAFT);
    setActiveTag('');
    setOutlineOpen(false);
    setZenMode(false);
    const wide = typeof window !== 'undefined' ? window.innerWidth >= 1280 : true;
    setWriterOpen(wide);
    setWriterFullscreen(false);
  }, [loadThread]);

  useEffect(() => {
    if (!zenMode) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setZenMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zenMode]);

  const dictionary = useMemo(() => {
    const words = new Set();
    for (const b of blocks) {
      const sample = (b.content || '').slice(0, 12000).replace(/```[\s\S]*?```/g, ' ');
      const clean = sample.replace(/[^a-zA-Z\s]/g, ' ');
      for (const word of clean.split(/\s+/)) {
        if (word.length > 3 && word.length < 36) words.add(word.toLowerCase());
        if (words.size >= 400) break;
      }
      if (words.size >= 400) break;
    }
    return Array.from(words);
  }, [blocks]);

  const pinnedCount = useMemo(() => blocks.filter((b) => b.is_pinned).length, [blocks]);

  const sortedBlocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = blocks.filter((b) => {
      if (pinnedOnly && !b.is_pinned) return false;
      if (activeTag && !(b.tags || []).includes(activeTag)) return false;
      if (!q) return true;
      const tagNeedle = q.replace(/^#/, '');
      return (
        (b.title || '').toLowerCase().includes(q) ||
        (b.content || '').toLowerCase().includes(q) ||
        (b.author || '').toLowerCase().includes(q) ||
        (b.tags || []).some((t) => t.includes(tagNeedle))
      );
    });
    return sortWithPinned(list, sortBy, 'title');
  }, [blocks, search, sortBy, pinnedOnly, activeTag]);

  // Thread-level Ctrl shortcuts (Ctrl+Shift+F toggle fullscreen writer, Ctrl+Shift+E export)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        if (!writerOpen) {
          setWriterFullscreen(true);
          setWriterOpen(true);
        } else {
          setWriterFullscreen((prev) => !prev);
        }
      } else if (k === 'e') {
        e.preventDefault();
        setExportState({ open: true, scope: 'thread', blocks: sortedBlocks });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [writerOpen, sortedBlocks]);

  // Scroll to block if linked from Global Search
  useEffect(() => {
    if (!loading && highlightedBlockId) {
      const el = document.getElementById(`block-card-${highlightedBlockId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [loading, highlightedBlockId]);

  const handleTogglePin = async (block) => {
    const nextPinned = !block.is_pinned;
    if (nextPinned && pinnedCount >= maxPinned) {
      showToast(`You can only pin up to ${maxPinned} blocks per thread.`, 'error');
      return;
    }

    setBlocks((prev) =>
      prev.map((b) => (b.id === block.id ? { ...b, is_pinned: nextPinned } : b))
    );
    try {
      await api.updateBlock(block.id, { is_pinned: nextPinned });
      showToast(nextPinned ? 'Block pinned.' : 'Block unpinned.', 'success');
    } catch (err) {
      setBlocks((prev) =>
        prev.map((b) => (b.id === block.id ? { ...b, is_pinned: block.is_pinned } : b))
      );
      showToast(err.message || 'Failed to update pin state.', 'error');
    }
  };

  const handleToggleTask = async (block, taskIndex, isChecked) => {
    const prevContent = block.content;
    const updatedContent = toggleMarkdownTask(prevContent, taskIndex, isChecked);
    setBlocks((prev) =>
      prev.map((b) => (b.id === block.id ? { ...b, content: updatedContent } : b))
    );
    try {
      await api.updateBlock(block.id, { content: updatedContent });
    } catch (err) {
      setBlocks((prev) =>
        prev.map((b) => (b.id === block.id ? { ...b, content: prevContent } : b))
      );
      showToast(err.message || 'Failed to update checklist item.', 'error');
    }
  };

  const handleAddElement = async (preset) => {
    setElementMenuOpen(false);
    try {
      const res = await api.createBlock({
        title: preset.label,
        author: 'ThreadBook',
        content: serializeElementBlock(preset.defaultData()),
        thread_id: Number(thId),
        is_pinned: false,
      });
      setBlocks((prev) => [...prev, res.block]);
      showToast(`Added "${preset.label}" element.`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not add element.', 'error');
    }
  };

  const handleUpdateElementBlock = async (block, nextData) => {
    const prevContent = block.content;
    const nextContent = serializeElementBlock(nextData);
    setBlocks((prev) =>
      prev.map((b) => (b.id === block.id ? { ...b, content: nextContent } : b))
    );
    try {
      await api.updateBlock(block.id, { content: nextContent });
    } catch (err) {
      setBlocks((prev) =>
        prev.map((b) => (b.id === block.id ? { ...b, content: prevContent } : b))
      );
      showToast(err.message || 'Could not save element update.', 'error');
    }
  };

  const handleCopyBlock = async (block) => {
    try {
      await navigator.clipboard.writeText(block.content || '');
      setCopiedId(block.id);
      setTimeout(() => setCopiedId((cur) => (cur === block.id ? null : cur)), 1800);
    } catch {
      showToast('Clipboard permission denied.', 'error');
    }
  };

  const openWriterAuto = () => {
    if (!writerOpen) {
      // Hidden (by user or because viewport < xl): open directly into fullscreen
      setWriterFullscreen(true);
      setWriterOpen(true);
    } else if (!isWideDesktop) {
      setWriterFullscreen(true);
    }
  };

  const handleEditBlock = (block) => {
    setEditingBlock(block);
    setDraft({
      title: block.title || '',
      author: block.author || '',
      content: block.content || '',
      tags: block.tags || [],
      dateMode: block.show_date === false ? 'none' : 'auto',
      customDate: toDateKey(block.timestamp || Date.now()),
    });
    if (!writerOpen) {
      setWriterFullscreen(true);
      setWriterOpen(true);
    } else if (!isWideDesktop) {
      setWriterFullscreen(true);
    }
  };

  const handleUpdateThreadTags = async (nextTags) => {
    if (!thread) return;
    setThread((prev) => ({ ...prev, tags: nextTags }));
    try {
      const res = await api.updateItem('thread', thId, { tags: nextTags });
      setThread(res.item);
    } catch (err) {
      loadThread();
      showToast(err.message || 'Could not update tags.', 'error');
    }
  };

  const handleSaveDraft = async () => {
    const title =
      draft.title.trim() || `Block Note - ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
    const author = draft.author.trim() || 'Anonymous';
    const content = draft.content.trim();
    if (!content) return false;

    const show_date = draft.dateMode !== 'none';
    let customTimestamp;
    if (draft.dateMode === 'custom' && draft.customDate) {
      const [y, m, d] = draft.customDate.split('-').map(Number);
      if (y && m && d) {
        const now = new Date();
        customTimestamp = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds()).getTime();
      }
    }

    setSavingBlock(true);
    try {
      if (editingBlock) {
        const res = await api.updateBlock(editingBlock.id, {
          title,
          author,
          content,
          tags: draft.tags || [],
          show_date,
          ...(customTimestamp !== undefined ? { timestamp: customTimestamp } : {}),
          is_pinned: editingBlock.is_pinned,
        });
        setBlocks((prev) =>
          prev.map((b) => (b.id === editingBlock.id ? res.block : b))
        );
        showToast('Block updated.', 'success');
      } else {
        const res = await api.createBlock({
          title,
          author,
          content,
          tags: draft.tags || [],
          show_date,
          ...(customTimestamp !== undefined ? { timestamp: customTimestamp } : {}),
          thread_id: Number(thId),
          is_pinned: false,
        });
        setBlocks((prev) => [...prev, res.block]);
        showToast('Block added to thread.', 'success');
      }
      setEditingBlock(null);
      setDraft(EMPTY_DRAFT);
      if (writerFullscreen) {
        setWriterOpen(false);
        setWriterFullscreen(false);
      }
      return true;
    } catch (err) {
      showToast(err.message || 'Could not save block.', 'error');
      return false;
    } finally {
      setSavingBlock(false);
    }
  };

  const handleDeleteBlock = async () => {
    if (!deleteBlockTarget) return;
    const deleted = deleteBlockTarget;
    setBusy(true);
    try {
      await api.deleteBlock(deleted.id);
      setBlocks((prev) => prev.filter((b) => b.id !== deleted.id));
      if (editingBlock?.id === deleted.id) {
        setEditingBlock(null);
        setDraft(EMPTY_DRAFT);
      }
      setDeleteBlockTarget(null);
      refreshTree();
      showToast(`Moved "${deleted.title || 'block'}" to Trash.`, 'info', 5500, {
        label: 'Undo',
        onClick: async () => {
          await api.restoreTrash('block', deleted.id);
          loadThread();
          refreshTree();
          showToast('Block restored.', 'success');
        },
      });
    } catch (err) {
      showToast(err.message || 'Could not delete block.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleThreadStar = async () => {
    if (!thread) return;
    const nextStarred = !thread.is_starred;
    setThread((prev) => ({ ...prev, is_starred: nextStarred }));
    try {
      const res = await api.updateItem('thread', thId, { is_starred: nextStarred });
      setThread(res.item);
      showToast(nextStarred ? 'Added to Star Book.' : 'Removed from Star Book.', 'success');
      refreshTree();
    } catch (err) {
      loadThread();
      showToast(err.message || 'Could not update star.', 'error');
    }
  };

  const handleToggleThreadPin = async () => {
    if (!thread) return;
    const nextPinned = !thread.is_pinned;
    setThread((prev) => ({ ...prev, is_pinned: nextPinned }));
    try {
      const res = await api.updateItem('thread', thId, { is_pinned: nextPinned });
      setThread(res.item);
      showToast(nextPinned ? 'Thread pinned.' : 'Thread unpinned.', 'success');
      refreshTree();
    } catch (err) {
      loadThread();
      showToast(err.message || 'Could not update pin.', 'error');
    }
  };

  const handleRenameThread = async (name) => {
    setBusy(true);
    try {
      const res = await api.updateItem('thread', thId, { name });
      setThread(res.item);
      setRenameOpen(false);
      showToast('Thread renamed.', 'success');
      refreshTree();
    } catch (err) {
      showToast(err.message || 'Could not rename thread.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const breadcrumbs = [
    notebook ? { label: notebook.name, to: `/notebook/${notebook.id}` } : null,
    section ? { label: section.name, to: `/section/${section.id}` } : null,
    { label: thread?.name || 'Thread' },
  ].filter(Boolean);

  return (
    <AppShell
      breadcrumbs={breadcrumbs}
      headerActions={
        thread && (
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
            <div className="relative">
              <button
                type="button"
                onClick={() => setElementMenuOpen((o) => !o)}
                aria-expanded={elementMenuOpen}
                aria-label="Add dynamic element"
                title="Add dynamic element"
                className="h-8 px-2.5 sm:px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-textMain text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="size-3.5 text-brandAccent" aria-hidden="true" />
                <span className="hidden md:inline">Add Element</span>
              </button>
              {elementMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setElementMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-1.5 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-borderMain bg-bgCard shadow-xl p-1.5 z-40 animate-enter">
                    <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-textCardSub">
                      Dynamic Thread Elements
                    </div>
                    {ELEMENT_KINDS.map((preset) => (
                      <button
                        key={preset.kind}
                        type="button"
                        onClick={() => handleAddElement(preset)}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-bgSubtle transition-colors"
                      >
                        <div className="text-xs font-semibold text-textMain">{preset.label}</div>
                        <div className="text-[11px] text-textCardSub leading-snug mt-0.5">
                          {preset.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              aria-label="Import .md"
              title="Import .md"
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-textMain text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <FileUp className="size-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Import .md</span>
            </button>

            <button
              type="button"
              onClick={() => setExportState({ open: true, scope: 'thread', blocks: sortedBlocks })}
              aria-label="Export Thread"
              title="Export Thread"
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-textMain text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <FileDown className="size-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Export Thread</span>
            </button>

            {writerOpen ? (
              <button
                type="button"
                onClick={() => {
                  setWriterOpen(false);
                  setWriterFullscreen(false);
                }}
                className="h-8 px-3.5 rounded-lg bg-bgCard border border-borderMain hover:border-brandAccent text-textMain text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <PenLine className="size-3.5" aria-hidden="true" />
                <span>Hide Writer</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openWriterAuto}
                className="h-8 px-3.5 rounded-lg bg-brandAccent text-brandFg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110 transition-all"
              >
                <PenLine className="size-3.5" aria-hidden="true" />
                <span>{editingBlock ? 'Resume Edit' : 'Open Writer'}</span>
              </button>
            )}
          </div>
        )
      }
    >
      {loading ? (
        <div className="p-6 max-w-4xl mx-auto w-full space-y-4">
          <div className="h-20 rounded-2xl bg-bgCard border border-borderMain animate-pulse" />
          <div className="h-40 rounded-2xl bg-bgCard border border-borderMain animate-pulse" />
        </div>
      ) : notFound || !thread ? (
        <div className="p-6 max-w-2xl mx-auto w-full">
          <div className="rounded-2xl border border-borderMain bg-bgCard p-10 text-center">
            <h1 className="text-lg font-semibold text-textMain">Thread not found</h1>
            <Link
              to="/"
              className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Back to Notebooks</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-w-0 relative">
          {/* Timeline Column */}
          <main className="flex-1 min-w-0 px-4 sm:px-6 py-6">
            <div className="max-w-4xl mx-auto">
              {/* Thread Title Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-5 border-b border-borderMain">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-bgSubtle border border-borderMain text-[10px] font-semibold uppercase tracking-wide text-brandAccent">
                      Thread
                    </span>
                    <span className="text-xs text-textCardSub tabular-nums">
                      {blocks.length} {blocks.length === 1 ? 'block' : 'blocks'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-textHeaderTitle break-words">
                      {thread.name}
                    </h1>
                    <button
                      type="button"
                      onClick={handleToggleThreadStar}
                      aria-label={thread.is_starred ? 'Unstar thread' : 'Star thread'}
                      title={thread.is_starred ? 'Remove from Star Book' : 'Add to Star Book'}
                      className={cn(
                        'p-1.5 rounded-lg transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500',
                        thread.is_starred
                          ? 'text-amber-500 bg-amber-500/10'
                          : 'text-textCardSub hover:text-amber-500 hover:bg-bgSubtle'
                      )}
                    >
                      <Star className={cn('size-4', thread.is_starred && 'fill-amber-500')} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleThreadPin}
                      aria-label={thread.is_pinned ? 'Unpin thread' : 'Pin thread'}
                      title={thread.is_pinned ? 'Unpin thread' : 'Pin thread'}
                      className={cn(
                        'p-1.5 rounded-lg transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent',
                        thread.is_pinned
                          ? 'text-brandAccent bg-bgSubtle'
                          : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle'
                      )}
                    >
                      {thread.is_pinned ? (
                        <PinOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Pin className="size-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenameOpen(true)}
                      aria-label="Rename thread"
                      title="Rename thread"
                      className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMoveTarget({
                          type: 'thread',
                          item: thread,
                          currentNotebookId: notebook?.id,
                          currentSectionId: thread.section_id ?? null,
                        })
                      }
                      aria-label="Move thread"
                      title="Move thread"
                      className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent"
                    >
                      <ArrowRightLeft className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <TagPills
                    editable
                    tags={thread.tags || []}
                    onChange={handleUpdateThreadTags}
                    placeholder="Thread tag"
                    className="mt-2.5"
                  />
                </div>
              </div>

              {/* Search, Sort & Pinned Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 mb-6">
                <div className="relative flex-1">
                  <Search
                    className="size-4 text-textCardSub absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="search-blocks" className="sr-only">
                    Search blocks in thread
                  </label>
                  <input
                    id="search-blocks"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search blocks by title, author, or content..."
                    className="w-full h-9 pl-10 pr-4 rounded-xl bg-bgCard border border-borderMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPinnedOnly((p) => !p)}
                    aria-pressed={pinnedOnly}
                    className={cn(
                      'h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                      pinnedOnly
                        ? 'bg-brandAccent text-brandFg border-brandAccent'
                        : 'bg-bgCard border-borderMain text-textMain hover:bg-bgSubtle'
                    )}
                  >
                    <Pin className="size-3.5" aria-hidden="true" />
                    <span>Pinned</span>
                  </button>

                  <label htmlFor="sort-blocks" className="sr-only">
                    Sort blocks
                  </label>
                  <select
                    id="sort-blocks"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-bgCard border border-borderMain text-xs sm:text-sm text-textMain cursor-pointer focus:outline-2 focus-visible:outline-brandAccent"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="az">A to Z</option>
                    <option value="za">Z to A</option>
                  </select>

                  {sortedBlocks.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setOutlineOpen((o) => !o)}
                        aria-expanded={outlineOpen}
                        title="Block outline"
                        className={cn(
                          'h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                          outlineOpen
                            ? 'bg-brandAccent text-brandFg border-brandAccent'
                            : 'bg-bgCard border-borderMain text-textMain hover:bg-bgSubtle'
                        )}
                      >
                        <ListOrdered className="size-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Outline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setZenMode(true)}
                        title="Distraction-free Zen reading mode"
                        className="h-9 px-3 rounded-xl border border-borderMain bg-bgCard text-textMain hover:bg-bgSubtle text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <BookOpenCheck className="size-3.5 text-brandAccent" aria-hidden="true" />
                        <span className="hidden sm:inline">Zen</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {activeTag && (
                <div className="mb-4 flex items-center gap-2 text-xs text-textCardSub">
                  <span>Filtered by tag:</span>
                  <button
                    type="button"
                    onClick={() => setActiveTag('')}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brandAccent text-brandFg font-medium"
                  >
                    <span>#{activeTag}</span>
                    <span aria-hidden="true">&times;</span>
                  </button>
                </div>
              )}

              {outlineOpen && sortedBlocks.length > 0 && (
                <div className="mb-5 p-3.5 rounded-2xl border border-borderMain bg-bgCard shadow-xs animate-enter">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-textCardSub mb-2">
                    Block Outline ({sortedBlocks.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                    {sortedBlocks.map((b, i) => (
                      <button
                        key={`outline-${b.id}`}
                        type="button"
                        onClick={() => {
                          setJumpedBlockId(b.id);
                          document
                            .getElementById(`block-card-${b.id}`)
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          setTimeout(() => setJumpedBlockId((cur) => (cur === b.id ? null : cur)), 2000);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-bgSubtle/70 hover:bg-bgSubtle border border-borderMain text-xs text-textMain truncate max-w-60 transition-colors"
                      >
                        <span className="text-textCardSub font-mono mr-1.5">{i + 1}.</span>
                        <span>{b.title || 'Untitled Block'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Timeline Feed */}
              {sortedBlocks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-borderMain bg-bgCard/70 py-14 px-6 text-center">
                  <p className="text-base font-semibold text-textHeaderTitle">
                    {search || pinnedOnly ? 'No matching blocks' : 'This thread has no blocks yet'}
                  </p>
                  <p className="text-sm text-textCardSub mt-1 mb-5">
                    {search || pinnedOnly
                      ? 'Adjust your filters to see all blocks.'
                      : 'Use the Writer Pad to add your first note, snippet, or checklist.'}
                  </p>
                  {search || pinnedOnly ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setPinnedOnly(false);
                      }}
                      className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain"
                    >
                      Reset filters
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={openWriterAuto}
                      className="h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium inline-flex items-center gap-1.5"
                    >
                      <PenLine className="size-4" aria-hidden="true" />
                      <span>Write First Block</span>
                    </button>
                  )}
                </div>
              ) : (
                <ol className="space-y-5">
                  {sortedBlocks.map((block, idx) => {
                    const isHighlighted = highlightedBlockId === block.id || jumpedBlockId === block.id;
                    const dateStr = new Date(block.timestamp).toLocaleString([], {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });

                    return (
                      <li
                        key={block.id}
                        id={`block-card-${block.id}`}
                        style={{ '--stagger': idx }}
                        className="thread-item relative pl-9 sm:pl-10 thread-spine animate-stagger"
                      >
                        {/* Timeline node dot */}
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute left-2 top-5 size-4 rounded-full border-[3px] bg-bgCard z-10 transition-transform duration-200',
                            block.is_pinned || isHighlighted
                              ? 'border-brandAccent scale-110 timeline-dot-pulse'
                              : 'border-brandAccent/70'
                          )}
                        />

                        <article
                          className={cn(
                            'bg-bgCard border rounded-2xl p-4 sm:p-5 shadow-2xs transition-all duration-200 hover:shadow-md min-w-0 max-w-full',
                            isHighlighted
                              ? 'border-brandAccent ring-2 ring-brandAccent/30'
                              : block.is_pinned
                                ? 'border-brandAccent/60'
                                : 'border-borderMain'
                          )}
                        >
                          {/* Card Header */}
                          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 mb-3 border-b border-borderMain">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                {block.is_pinned && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-bgSubtle border border-borderMain text-[10px] font-semibold uppercase tracking-wide text-brandAccent">
                                    <Pin className="size-3" aria-hidden="true" />
                                    Pinned
                                  </span>
                                )}
                                <h2 className="text-base sm:text-lg font-bold text-textMain leading-snug break-words">
                                  {block.title}
                                </h2>
                              </div>
                              <p className="text-[11px] font-medium text-textCardSub mt-1 tabular-nums">
                                {block.author || 'Anonymous'}
                                {block.show_date !== false && <> &middot; {dateStr}</>}
                              </p>
                            </div>

                            {/* Rearranged Clean Top-Right Block Actions */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleTogglePin(block)}
                                aria-label={block.is_pinned ? 'Unpin block' : 'Pin block'}
                                title={block.is_pinned ? 'Unpin block' : 'Pin block'}
                                className={cn(
                                  'p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                                  block.is_pinned
                                    ? 'text-brandAccent bg-bgSubtle'
                                    : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle'
                                )}
                              >
                                {block.is_pinned ? (
                                  <PinOff className="size-4" aria-hidden="true" />
                                ) : (
                                  <Pin className="size-4" aria-hidden="true" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditBlock(block)}
                                aria-label={`Edit ${block.title}`}
                                title="Edit block"
                                className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                              >
                                <Pencil className="size-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyBlock(block)}
                                aria-label={`Copy ${block.title}`}
                                title="Copy markdown text"
                                className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                              >
                                {copiedId === block.id ? (
                                  <Check className="size-4 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Copy className="size-4" aria-hidden="true" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setMoveTarget({
                                    type: 'block',
                                    item: block,
                                    currentNotebookId: notebook?.id,
                                    currentThreadId: Number(thId),
                                  })
                                }
                                aria-label={`Move or copy ${block.title}`}
                                title="Move or copy block"
                                className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                              >
                                <ArrowRightLeft className="size-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setExportState({ open: true, scope: 'block', blocks: [block] })
                                }
                                aria-label={`Export ${block.title}`}
                                title="Export this single block"
                                className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
                              >
                                <FileDown className="size-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteBlockTarget(block)}
                                aria-label={`Delete ${block.title}`}
                                title="Delete block"
                                className="p-1.5 rounded-lg text-textCardSub hover:text-red-600 hover:bg-red-500/10 transition-colors focus-visible:outline-2 focus-visible:outline-red-500"
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {/* Card Body */}
                          <MarkdownRenderer
                            content={block.content}
                            threadBlocks={blocks}
                            onUpdateElement={(nextData) => handleUpdateElementBlock(block, nextData)}
                            onToggleTask={(taskIndex, checked) =>
                              handleToggleTask(block, taskIndex, checked)
                            }
                            onOpenImage={(src, alt) => setLightboxImage({ src, alt })}
                          />
                          {block.tags?.length > 0 && (
                            <TagPills
                              tags={block.tags}
                              activeTag={activeTag}
                              onTagClick={(tag) =>
                                setActiveTag((cur) => (cur === tag ? '' : tag))
                              }
                              className="mt-3 pt-2.5 border-t border-borderMain/60"
                            />
                          )}
                        </article>
                      </li>
                    );
                  })}
                </ol>
              )}

              {/* Wiki-Link Backlinks */}
              {backlinks.length > 0 && (
                <section aria-label="Backlinks" className="mt-10 pt-6 border-t border-borderMain">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-textCardSub flex items-center gap-1.5 mb-3">
                    <Link2 className="size-3.5 text-brandAccent" aria-hidden="true" />
                    <span>Linked from ({backlinks.length})</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {backlinks.map((bl) => (
                      <Link
                        key={`bl-${bl.block_id}`}
                        to={`/thread/${bl.thread_id}?block=${bl.block_id}`}
                        className="tb-card block p-3 rounded-xl border border-borderMain bg-bgCard hover:border-brandAccent"
                      >
                        <div className="text-xs font-semibold text-textMain truncate">
                          {bl.block_title}
                        </div>
                        <div className="text-[11px] text-brandAccent truncate mt-0.5">
                          {bl.notebook_name ? `${bl.notebook_name} / ` : ''}{bl.thread_name}
                        </div>
                        {bl.snippet && (
                          <p className="text-[11px] text-textCardSub line-clamp-1 mt-1">
                            {bl.snippet}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </main>

          {/* Distraction-Free Zen Reading Mode */}
          {zenMode && (
            <div className="fixed inset-0 z-50 bg-bgMain overflow-y-auto px-4 sm:px-8 py-10 animate-enter">
              <div className="max-w-3xl mx-auto">
                <div className="flex items-center justify-between gap-3 pb-6 mb-8 border-b border-borderMain">
                  <div className="min-w-0">
                    <div className="text-xs text-textCardSub">{notebook?.name}</div>
                    <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-textHeaderTitle truncate">
                      {thread.name}
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZenMode(false)}
                    className="h-9 px-3.5 rounded-xl border border-borderMain bg-bgCard text-textMain hover:bg-bgSubtle text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Minimize2 className="size-3.5" aria-hidden="true" />
                    <span>Exit Zen (Esc)</span>
                  </button>
                </div>
                <div className="space-y-10">
                  {sortedBlocks.map((block) => (
                    <article key={`zen-${block.id}`} className="pb-8 border-b border-borderMain/60 last:border-b-0">
                      <h2 className="font-editorial text-xl font-bold text-textHeaderTitle mb-1">
                        {block.title}
                      </h2>
                      <div className="text-xs text-textCardSub mb-4">
                        {block.author || 'Anonymous'}
                      </div>
                      <MarkdownRenderer
                        content={block.content}
                        onToggleTask={(taskIndex, checked) =>
                          handleToggleTask(block, taskIndex, checked)
                        }
                        onOpenImage={(src, alt) => setLightboxImage({ src, alt })}
                      />
                    </article>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Writer Pad: docked on xl+ side until hidden or <xl, and opens automatically in fullscreen when opened from hidden */}
          {writerOpen && (
            <aside
              aria-label="Writer Pad"
              className={cn(
                writerFullscreen || !isWideDesktop
                  ? 'fixed inset-0 z-40 h-dvh w-full animate-enter'
                  : 'flex flex-col w-[460px] 2xl:w-[540px] shrink-0 sticky top-14 h-[calc(100dvh-3.5rem)] border-l border-borderMain z-20'
              )}
            >
              <WriterPad
                draft={draft}
                onChangeDraft={setDraft}
                editingBlock={editingBlock}
                onCancelEdit={() => {
                  setEditingBlock(null);
                  setDraft(EMPTY_DRAFT);
                }}
                onSubmit={handleSaveDraft}
                saving={savingBlock}
                dictionary={dictionary}
                onOpenImage={(src, alt) => setLightboxImage({ src, alt })}
                onClose={() => {
                  setWriterOpen(false);
                  setWriterFullscreen(false);
                }}
                isFullscreen={writerFullscreen || !isWideDesktop}
                onToggleFullscreen={() => {
                  if (!isWideDesktop) {
                    setWriterOpen(false);
                    setWriterFullscreen(false);
                  } else {
                    setWriterFullscreen((f) => !f);
                  }
                }}
              />
            </aside>
          )}
        </div>
      )}

      <ExportDialog
        open={exportState.open}
        onClose={() => setExportState((prev) => ({ ...prev, open: false }))}
        scope={exportState.scope}
        title={thread?.name || 'Thread'}
        blocks={exportState.blocks}
      />

      <ImportBlocksDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        threadId={Number(thId)}
        onImported={(added) => setBlocks((prev) => [...prev, ...added])}
      />

      <ItemFormDialog
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        onSave={handleRenameThread}
        itemType="thread"
        initialName={thread?.name || ''}
        isEditing
        busy={busy}
      />

      <ConfirmAlertDialog
        open={Boolean(deleteBlockTarget)}
        onClose={() => setDeleteBlockTarget(null)}
        onConfirm={handleDeleteBlock}
        title={`Delete "${deleteBlockTarget?.title || 'Block'}"?`}
        message="This block and any embedded references will be permanently removed."
        confirmLabel="Yes, Delete"
        busy={busy}
      />

      <ImageLightboxDialog
        src={lightboxImage.src}
        alt={lightboxImage.alt}
        onClose={() => setLightboxImage({ src: '', alt: '' })}
      />

      <MoveDialog
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        target={moveTarget}
        onMoved={(res) => {
          if (res?.type === 'block' && res.mode === 'move' && res.targetThreadId !== Number(thId)) {
            setBlocks((prev) => prev.filter((b) => b.id !== res.block.id));
          } else {
            loadThread();
          }
        }}
      />
    </AppShell>
  );
}
